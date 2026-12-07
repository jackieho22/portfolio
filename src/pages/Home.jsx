import { useEffect, useRef } from 'react'
import { useLocation } from 'react-router'
import { useInView, useReducedMotion } from 'motion/react'
import Lenis from 'lenis'
import Snap from 'lenis/snap'
import 'lenis/dist/lenis.css'
import { ClearOut, FOCUS, FOCUS_RETURN_MS, useFocusMode } from '../components/FocusMode.jsx'
import { useNavSelection } from '../components/NavSelection.jsx'
import PageTransition from '../components/PageTransition.jsx'
import ProjectCard from '../components/ProjectCard.jsx'
import { projects } from '../data/projects.js'
import LatteMug from '../components/three/LatteMug.jsx'

// Scroll + snap feel. Tweak here.
export const SNAP = {
  lerp: 0.08, // Lenis smoothing for normal scrolling (lower = calmer)
  debounce: 200, // wait after scrolling stops before snapping (ms)
  duration: 1.15, // snap animation length (s)
  overshoot: 1.3, // easeOutBack strength: ~6% past the target, then settles back
}
const easeOutBack = (t) => {
  const s = SNAP.overshoot
  const u = t - 1
  return 1 + (s + 1) * u ** 3 + s * u ** 2
}


const contactLinks = [
  { label: 'email', href: '#' },
  { label: 'linkedin', href: '#' },
  { label: 'resume', href: '#' },
]

// Lenis snap ignores touch scrolling, so for touch: once the finger is up and momentum has stopped,
// snap to the nearest point in the direction the user scrolled (same rule as the wheel's 'lock' mode).
function snapAfterTouch(snap) {
  let startY = 0
  let touching = false
  let pending = false
  let timer

  const settle = () => {
    if (touching || !pending) return
    pending = false
    const y = window.scrollY
    const dir = Math.sign(y - startY)
    if (!dir) return
    const points = snap.computeSnaps().map(({ value }, i) => ({ value, i }))
    if (dir > 0 && y > Math.max(...points.map((p) => p.value))) return // past the last card: leave the footer reachable
    const ahead = points.filter(({ value }) => (dir > 0 ? value > startY + 1 : value < startY - 1))
    if (!ahead.length) return
    const nearest = ahead.reduce((a, b) => (Math.abs(b.value - y) < Math.abs(a.value - y) ? b : a))
    snap.goTo(nearest.i)
  }
  const wait = () => {
    clearTimeout(timer)
    timer = setTimeout(settle, SNAP.debounce)
  }
  const onStart = () => {
    touching = true
    pending = false
    startY = window.scrollY
    clearTimeout(timer)
  }
  const onEnd = () => {
    touching = false
    pending = true
    wait()
  }
  const onScroll = () => pending && wait()

  window.addEventListener('touchstart', onStart, { passive: true })
  window.addEventListener('touchend', onEnd, { passive: true })
  window.addEventListener('touchcancel', onEnd, { passive: true })
  window.addEventListener('scroll', onScroll, { passive: true })
  return () => {
    clearTimeout(timer)
    window.removeEventListener('touchstart', onStart)
    window.removeEventListener('touchend', onEnd)
    window.removeEventListener('touchcancel', onEnd)
    window.removeEventListener('scroll', onScroll)
  }
}

export default function Home() {
  const location = useLocation()
  const reducedMotion = useReducedMotion()
  const { setWorkInView } = useNavSelection()
  const { drawing, setDrawing } = useFocusMode()
  const cards = useRef(null)
  const lenis = useRef(null)
  const cardsInView = useInView(cards, { amount: 0.25 })

  // Smooth scrolling + soft snapping to the hero and each card. Reduced motion: native scrolling, no snap.
  useEffect(() => {
    if (reducedMotion) return
    // Driven by hand rather than autoRaf: the mug's 3D frame also advances it (before placing the mug),
    // and this loop keeps scrolling alive if the 3D scene isn't running. A second call in the same frame
    // just advances by the tiny time in between.
    const instance = new Lenis({ lerp: SNAP.lerp, autoRaf: false })
    let frame = requestAnimationFrame(function tick() {
      instance.raf(performance.now())
      frame = requestAnimationFrame(tick)
    })
    const snap = new Snap(instance, {
      type: 'lock', // next/previous point in the scroll direction, so a small scroll still moves one card
      // Lenis skips points farther than this (default 50% of the screen); sections are a full screen
      // apart, so without this the wheel never reaches the next card.
      distanceThreshold: Number.POSITIVE_INFINITY,
      duration: SNAP.duration,
      easing: easeOutBack,
      debounce: SNAP.debounce,
    })
    snap.add(0) // hero
    // Card sections are exactly one screen tall, so aligning their top to the viewport top centers the card.
    // ('start' rather than 'center' so a section taller than a short screen never tucks under the nav.)
    for (const el of document.querySelectorAll('[data-snap]')) snap.addElement(el, { align: 'start', ignoreTransform: true })
    const stopTouchSnap = snapAfterTouch(snap)
    lenis.current = instance
    return () => {
      cancelAnimationFrame(frame)
      stopTouchSnap()
      snap.destroy()
      instance.destroy()
      lenis.current = null
    }
  }, [reducedMotion])

  // "work" in the nav is selected while the project cards are on screen.
  useEffect(() => {
    setWorkInView(cardsInView)
  }, [cardsInView, setWorkInView])
  useEffect(() => () => setWorkInView(false), [setWorkInView])

  // The nav's "work" link is /#work: glide to the first card with the same snap feel.
  useEffect(() => {
    if (location.hash !== '#work') return
    const first = document.querySelector('[data-snap]')
    if (lenis.current) lenis.current.scrollTo(first, { duration: SNAP.duration, easing: easeOutBack })
    else first?.scrollIntoView({ block: 'start' })
  }, [location.key, location.hash])

  // The name in the header links here with { toTop }: glide back to the first screen (same snap feel).
  useEffect(() => {
    if (!location.state?.toTop) return
    // Under the replayed intro (from "jackie ho"): jump, so the page is already at the top when revealed.
    if (document.documentElement.classList.contains('intro')) {
      if (lenis.current) lenis.current.scrollTo(0, { immediate: true, force: true })
      else window.scrollTo(0, 0)
    } else if (lenis.current) lenis.current.scrollTo(0, { duration: SNAP.duration, easing: easeOutBack })
    else window.scrollTo({ top: 0 })
  }, [location.key, location.state])

  // A case study's "back" links here with { toCard: slug }: open straight at that project's card.
  useEffect(() => {
    const slug = location.state?.toCard
    const card = slug && document.querySelector(`[data-card="${slug}"]`)
    if (!card) return
    if (lenis.current) lenis.current.scrollTo(card, { immediate: true, force: true })
    else window.scrollTo({ top: card.getBoundingClientRect().top + window.scrollY })
  }, [location.key, location.state])

  // Drawing mode: lock scrolling right away; unlock once the page has slid back in.
  useEffect(() => {
    const html = document.documentElement
    if (drawing) {
      lenis.current?.stop()
      html.style.overflow = 'hidden'
      const block = (e) => {
        if (!e.target.closest?.('[data-scroll-ok]')) e.preventDefault()
      }
      window.addEventListener('wheel', block, { passive: false })
      window.addEventListener('touchmove', block, { passive: false })
      return () => {
        window.removeEventListener('wheel', block)
        window.removeEventListener('touchmove', block)
      }
    }
    const timer = setTimeout(() => {
      html.style.overflow = ''
      lenis.current?.start()
    }, reducedMotion ? FOCUS.reducedFade * 1000 : FOCUS_RETURN_MS)
    return () => clearTimeout(timer)
  }, [drawing, reducedMotion])
  useEffect(
    () => () => {
      setDrawing(false)
      document.documentElement.style.overflow = ''
    },
    [setDrawing],
  )

  return (
    <PageTransition className="font-display">
      <h1 className="sr-only">have a sip.</h1>

      {/* Hero: with the header it is exactly one screen. Headline centered, intro + links at the bottom. */}
      <div className="page-container flex min-h-[calc(100svh-var(--header-h))] flex-col pb-[max(1rem,2.1vw)]">
        {/* "have" [mug] "a sip." in one row from lg; stacked below. min-w-0 lets the grid tracks
            ignore the canvas's own pixel width while it catches up after a resize. */}
        <section className="flex flex-1 items-center justify-center py-[clamp(2rem,6svh,6rem)]">
          <div className="grid w-full items-center gap-y-2 *:min-w-0 sm:gap-y-4 lg:grid-cols-[1fr_calc(var(--hero-unit)*29.17)_1fr] lg:gap-x-[calc(var(--hero-unit)*1.39)]">
            <ClearOut className="text-center lg:text-right" x="-70vw" order={3}>
              <div className="inline-block text-left" aria-hidden="true">
                <p className="text-intro">welcome in,</p>
                <p className="text-display leading-[1.45]">have</p>
              </div>
            </ClearOut>
            {/* Smaller on phones but still the hero's widest element; wider-than-tall frame when
                stacked so the lying-down mug doesn't leave empty bands above and below. */}
            <div className="mx-auto w-[min(85%,19rem)] sm:w-[clamp(19rem,55vw,32rem)] lg:w-full">
              <LatteMug className="aspect-[3/2] w-full lg:aspect-square" onDrawingChange={setDrawing} scrollRef={lenis} />
            </div>
            <ClearOut x="70vw" order={4}>
              <p className="text-center text-display leading-[1.45] lg:text-left" aria-hidden="true">
                a <em>sip.</em>
              </p>
            </ClearOut>
          </div>
        </section>

        <section className="flex flex-col gap-6 text-lead lg:flex-row lg:items-end lg:justify-between lg:gap-10">
          <ClearOut as="p" className="max-w-[36rem] text-justify lg:max-w-[max(24rem,29.17vw)]" x="-40vw" y="40vh" order={5}>
            i spent the past year re-exploring the art that existed in my life. along the way, i found new hobbies, new
            discoveries, and new connections. most of all, i found my love to design{' '}
            <span className="text-terracotta">experiences worth savoring.</span>
          </ClearOut>
          <ClearOut as="ul" className="flex flex-wrap gap-x-[max(1.75rem,1.94vw)] gap-y-2" x="40vw" y="40vh" order={6}>
            {contactLinks.map(({ label, href }) => (
              <li key={label}>
                <a href={href} className="text-ink transition-colors hover:text-terracotta">
                  {label}
                </a>
              </li>
            ))}
          </ClearOut>
        </section>
      </div>

      {/* Each card gets its own full-screen section, so a snapped card is the only thing on screen.
          The top margin keeps the hero's bottom row out of view during the snap's small overshoot,
          and the padding keeps the card clear of the fixed nav. */}
      <ClearOut order={7}>
        <section id="work" ref={cards} aria-label="Projects" className="mt-[12svh]">
          {projects.map((project) => (
            <div
              key={project.slug}
              data-snap
              data-card={project.slug}
              className="page-container flex min-h-svh items-center py-[calc(max(1rem,2.1vw)+var(--nav-box-h)+1.5rem)]"
            >
              <div className="mx-auto w-full max-w-[max(53.75rem,66.15%)]">
                <ProjectCard project={project} />
              </div>
            </div>
          ))}
        </section>
      </ClearOut>
    </PageTransition>
  )
}
