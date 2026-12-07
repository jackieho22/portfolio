import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { useReducedMotion } from 'motion/react'
import Lenis from 'lenis'
import 'lenis/dist/lenis.css'
import { SNAP } from '../../pages/Home.jsx'
import ProjectCard from '../ProjectCard.jsx'

// Which section is being read: the one crossing this line (fraction of the viewport height from the top).
const ACTIVE_LINE = 0.5
const JUMP = { duration: 1.1, easing: (t) => 1 - (1 - t) ** 4 } // table-of-contents glide (easeOutQuart)

const ActiveSection = createContext(null)
const useActiveSection = () => useContext(ActiveSection)

// One table-of-contents section. Sections sit back to back (padding, not margin), so the active line is
// always inside exactly one of them once the reader reaches the first.
export function Section({ id, title, children, className = '' }) {
  const active = useActiveSection() === id
  return (
    <section id={id} data-toc-section aria-labelledby={`${id}-title`} className={`py-[clamp(3rem,6.5vw,6.5rem)] ${className}`}>
      <h2
        id={`${id}-title`}
        tabIndex={-1}
        className={`mb-6 font-mono text-[1.125rem] leading-snug lowercase outline-none transition-colors duration-300 ease-out motion-reduce:transition-none ${
          active ? 'text-(--cs-active)' : 'text-muted'
        }`}
      >
        {title}
      </h2>
      {children}
    </section>
  )
}

function BackButton({ to, className = '' }) {
  return (
    <Link
      to={to.pathname}
      state={to.state}
      aria-label="Back to projects"
      className={`inline-flex h-[2.0625rem] shrink-0 items-center justify-center rounded-full bg-(--cs-accent) px-5 font-display text-base text-white transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--cs-accent) ${className}`}
    >
      back <span aria-hidden="true">&nbsp;←</span>
    </Link>
  )
}

function TocLinks({ toc, active, onJump, listRef, itemRef, className, itemClassName }) {
  return (
    <ul ref={listRef} className={className}>
      {toc.map(({ id, label }) => (
        <li key={id} className="shrink-0">
          <a
            ref={itemRef ? (el) => (itemRef.current[id] = el) : undefined}
            href={`#${id}`}
            aria-current={active === id ? 'location' : undefined}
            onClick={(e) => onJump(e, id)}
            className={`block whitespace-nowrap font-mono text-sm tracking-[0.04em] transition-colors duration-300 ease-out hover:text-(--cs-active) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--cs-accent) motion-reduce:transition-none ${
              active === id ? 'text-(--cs-active)' : 'text-muted'
            } ${itemClassName}`}
          >
            {label}
          </a>
        </li>
      ))}
    </ul>
  )
}

/**
 * Case study page shell.
 *   toc:  [{ id, label }] in page order; each id matches a <Section id>.
 *   back: where "back" goes, { pathname, state }.
 *   accent: { button, active } colours — the back button (and other accents: step numbers, counters, play
 *     buttons) and the active section's header / contents item.
 *   next: the project shown under "you should look at these..." in the footer.
 * Desktop (lg+): a sticky rail in the left margin (back + contents), vertically centred.
 * Below lg: a slim sticky bar under the top nav with back + a horizontally scrolling contents list.
 */
export const ACCENTS = {
  fitcheck: { button: '#5E7055', active: '#2F8526' },
  moonwake: { button: '#3E5C70', active: '#3E5C70' },
}

export default function CaseStudyLayout({ toc, back, accent = ACCENTS.fitcheck, next, children }) {
  const reduced = useReducedMotion()
  const [active, setActive] = useState(toc[0].id)
  const lenis = useRef(null)
  const bar = useRef(null)
  const barList = useRef(null)
  const barItems = useRef({})
  const lock = useRef(null) // section id while a table-of-contents jump is gliding

  // Start at the top (arriving from a scrolled home page), then smooth scrolling like the home page.
  useLayoutEffect(() => {
    window.scrollTo(0, 0) // braces: newer browsers return a Promise here, which React would treat as a cleanup
  }, [])
  useEffect(() => {
    if (reduced) return
    const instance = new Lenis({ lerp: SNAP.lerp, autoRaf: true })
    lenis.current = instance
    return () => {
      instance.destroy()
      lenis.current = null
    }
  }, [reduced])

  // Active section = the one crossing the line at ACTIVE_LINE. Lenis scrolls the real page, so this
  // works the same with or without it.
  useEffect(() => {
    const m = `${-ACTIVE_LINE * 100}% 0px ${-(1 - ACTIVE_LINE) * 100}% 0px`
    const io = new IntersectionObserver(
      (entries) => {
        if (lock.current) return
        const hit = entries.find((e) => e.isIntersecting)
        if (hit) return setActive(hit.target.id)
        // Back above the first section (the hero): the first one is "up next".
        const first = entries.find((e) => e.target === sections[0])
        if (first && first.boundingClientRect.top > window.innerHeight * ACTIVE_LINE) setActive(first.target.id)
      },
      { rootMargin: m },
    )
    const sections = [...document.querySelectorAll('[data-toc-section]')]
    for (const el of sections) io.observe(el)
    // A jump straight to the top (Home key, scrollbar drag) can skip the observer; catch it here.
    const onScroll = () => {
      if (!lock.current && sections[0].getBoundingClientRect().top > window.innerHeight * ACTIVE_LINE) setActive(sections[0].id)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    // A jump the reader interrupts (wheel, touch, keys) hands control back to the observer.
    const release = () => (lock.current = null)
    const opts = { passive: true }
    window.addEventListener('wheel', release, opts)
    window.addEventListener('touchstart', release, opts)
    window.addEventListener('keydown', release)
    return () => {
      io.disconnect()
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('wheel', release)
      window.removeEventListener('touchstart', release)
      window.removeEventListener('keydown', release)
    }
  }, [])

  // Keep the active item visible in the narrow bar's horizontal list.
  useEffect(() => {
    const list = barList.current
    const item = barItems.current[active]
    if (!list || !item || !list.offsetParent) return
    list.scrollTo({
      left: item.offsetLeft - (list.clientWidth - item.offsetWidth) / 2,
      behavior: reduced ? 'auto' : 'smooth',
    })
  }, [active, reduced])

  const jump = useCallback(
    (e, id) => {
      const el = document.getElementById(id)
      if (!el) return
      e.preventDefault()
      // Land the section's header just under the fixed nav (and the sticky bar, when it's showing).
      const nav = document.querySelector('nav[aria-label="Main"]')?.getBoundingClientRect().bottom ?? 0
      const barH = bar.current?.offsetParent ? bar.current.offsetHeight : 0
      const offset = nav + barH + 8
      setActive(id)
      lock.current = id
      const done = () => {
        if (lock.current === id) lock.current = null
        el.querySelector('h2')?.focus({ preventScroll: true })
      }
      if (lenis.current) {
        lenis.current.scrollTo(el, { offset: -offset, ...JUMP, onComplete: done })
      } else {
        window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - offset, behavior: reduced ? 'auto' : 'smooth' })
        setTimeout(done, reduced ? 50 : 900)
      }
      history.replaceState(history.state, '', `#${id}`)
    },
    [reduced],
  )

  return (
    <ActiveSection.Provider value={active}>
      <div className="relative" style={{ '--cs-accent': accent.button, '--cs-active': accent.active }}>
        {/* Below lg: slim sticky bar under the top nav. */}
        <div
          ref={bar}
          className="sticky top-[calc(max(1rem,2.1vw)+var(--nav-box-h)+0.5rem)] z-30 mt-2 bg-white/90 backdrop-blur-md lg:hidden"
        >
          <nav aria-label="Case study sections" className="page-container flex items-center gap-4 py-2">
            <BackButton to={back} />
            <div className="relative min-w-0 flex-1">
              <TocLinks
                toc={toc}
                active={active}
                onJump={jump}
                listRef={barList}
                itemRef={barItems}
                className="flex snap-x gap-5 overflow-x-auto overscroll-x-contain py-2 pr-6 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
                itemClassName="snap-center py-1"
              />
              {/* fade the cut-off edge so it reads as scrollable */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white" />
            </div>
          </nav>
        </div>

        <div className="page-container grid lg:grid-cols-[minmax(9rem,1fr)_minmax(0,var(--cs-col))_minmax(9rem,1fr)]">
          {/* lg+: rail in the left margin, sticky and vertically centred for the whole page. */}
          <aside className="hidden lg:block">
            <nav aria-label="Case study sections" className="sticky top-0 flex h-svh flex-col items-start justify-center gap-5">
              <BackButton to={back} />
              <TocLinks toc={toc} active={active} onJump={jump} className="flex flex-col" itemClassName="py-[0.2rem]" />
            </nav>
          </aside>
          <div className="mx-auto w-full min-w-0 max-w-(--cs-col) lg:col-start-2">
            {children}
            <footer className="pb-[clamp(3rem,7vw,6rem)] pt-[clamp(2.5rem,6vw,5rem)]">
              <p className="text-center font-display text-[1.125rem] italic text-faint">thank you for scrolling :D</p>
              <hr className="mt-6 border-faint" />
              {next && (
                <>
                  <p className="mt-8 font-mono text-sm text-muted">you should look at these...</p>
                  <div className="mt-5 w-full max-w-[max(19.75rem,22vw)]">
                    <ProjectCard project={next} variant="compact" />
                  </div>
                </>
              )}
            </footer>
          </div>
        </div>
      </div>
    </ActiveSection.Provider>
  )
}
