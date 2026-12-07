import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useReducedMotion } from 'motion/react'
import PageTransition from '../components/PageTransition.jsx'
import { createPour } from '../components/play/pourSim.js'
import Receipt from '../components/play/Receipt.jsx'
import { RECEIPTS } from '../data/receipts.js'

// The 3D scenes draw into the app's shared canvas (see GlobalCanvas.jsx), only while they're on screen.
import CarafeScene from '../components/play/CarafeScene.jsx'
import MugScene from '../components/play/MugScene.jsx'

// Covers a 3D spot until its model has drawn, then fades (~300ms), so models fade in instead of popping.
const FadeCover = ({ shown }) => (
  <span
    aria-hidden="true"
    className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-300 motion-reduce:transition-none ${shown ? 'opacity-0' : 'opacity-100'}`}
  />
)

// Tilt scale by screen size: Figma's tilts on desktop, gentler on tablet (~±3°) and phones (~±2°).
function useTiltScale() {
  const get = () => (window.matchMedia('(min-width: 1024px)').matches ? 1 : window.matchMedia('(min-width: 640px)').matches ? 0 : -1)
  const [size, setSize] = useState(get)
  useEffect(() => {
    const qs = [window.matchMedia('(min-width: 1024px)'), window.matchMedia('(min-width: 640px)')]
    const on = () => setSize(get())
    qs.forEach((q) => q.addEventListener('change', on))
    return () => qs.forEach((q) => q.removeEventListener('change', on))
  }, [])
  return (deg) => (size === 1 ? deg : Math.sign(deg) * (size === 0 ? 3 : 2))
}

// The four receipts, zigzagging down the right column and overlapping. Touch: a tap lifts one receipt;
// tapping outside (or another receipt) puts it back.
function Receipts() {
  const tilt = useTiltScale()
  const [tapped, setTapped] = useState(null)
  useEffect(() => {
    if (!tapped) return
    const off = (e) => !e.target.closest?.('[data-receipt]') && setTapped(null)
    document.addEventListener('pointerdown', off)
    return () => document.removeEventListener('pointerdown', off)
  }, [tapped])
  return (
    // Phones/tablets: a column, each receipt tucking under the one above (--rw: width; --ov: overlap, of the
    // width). Phones keep a small inset so a tilted corner never reaches the pour lane.
    // Desktop: the Figma frame's zigzag (all in one grid cell, offset by `at`, in Figma px via --u), scaled by
    // --rs around the stack's center (x = 358 in the column), so the receipts are smaller but overlap the same.
    <div className="grid [--ov:0.06] [--rw:94%] sm:[--ov:0.18] sm:[--rw:72%] [--rs:0.8]">
      {RECEIPTS.map((r, i) => (
        <div
          key={r.id}
          className={`relative w-(--rw) ml-[calc((100%-var(--rw))*var(--f))] [--f:0.5] sm:[--f:var(--f-sm)] lg:[grid-area:1/1] lg:mt-[calc(var(--y)*var(--rs)*var(--u))] lg:ml-[calc((358+(var(--x)-358)*var(--rs))*var(--u))] lg:w-[calc(554*var(--rs)*var(--u))] ${
            i ? 'mt-[calc(var(--rw)*var(--ov)*-1)]' : ''
          }`}
          style={{ '--f-sm': 0.25 + r.align * 0.5, '--x': r.at.x, '--y': r.at.y }}
        >
          <Receipt receipt={r} rotate={tilt(r.rotate)} tapped={tapped === r.id} onTap={() => setTapped(r.id)} />
        </div>
      ))}
    </div>
  )
}

export default function Play() {
  const reduced = useReducedMotion() ?? false
  const carafeApi = useRef(null)
  const mugApi = useRef(null)
  const carafeWrap = useRef(null)
  const content = useRef(null)
  const counter = useRef(null)
  const mugEl = useRef(null)
  const puddle = useRef(null)
  const shadow = useRef(null)
  const tableMark = useRef(null)
  const tableLine = useRef(null)
  const back = useRef(null)
  const [carafeShown, setCarafeShown] = useState(false)
  const [mugShown, setMugShown] = useState(false)
  const stream = useRef(null)
  const pour = useRef(null)
  const [carafeVisible, setCarafeVisible] = useState(true)
  const [mugNear, setMugNear] = useState(false)
  const [mugVisible, setMugVisible] = useState(false)
  const [phase, setPhase] = useState('pre') // pre | falling | missed | filling | done
  const [hint, setHint] = useState(false)
  const [yayPos, setYayPos] = useState(null)

  // Lazy 3D: the mug scene mounts when the counter is near, and each scene renders only while visible.
  useEffect(() => {
    const ioCarafe = new IntersectionObserver(([e]) => setCarafeVisible(e.isIntersecting))
    ioCarafe.observe(carafeWrap.current)
    const ioNear = new IntersectionObserver(([e]) => e.isIntersecting && setMugNear(true), { rootMargin: '150% 0px' })
    ioNear.observe(counter.current)
    const ioMug = new IntersectionObserver(([e]) => setMugVisible(e.isIntersecting))
    ioMug.observe(counter.current)
    return () => {
      ioCarafe.disconnect()
      ioNear.disconnect()
      ioMug.disconnect()
    }
  }, [])

  useEffect(() => {
    const sim = createPour({
      els: { stream: stream.current, counter: counter.current, content: content.current, mug: mugEl.current, puddle: puddle.current, shadow: shadow.current, table: tableMark.current, carafe: carafeWrap.current, line: tableLine.current, back: back.current },
      getCarafe: () => carafeApi.current,
      getMug: () => mugApi.current,
      reduced,
      on: {
        state: setPhase,
        landed: () => {},
        dragHintChange: setHint,
        done: () => {
          // "yay" goes beside the mug (now under the stream on the left), or above it when there's no room.
          const k = counter.current.getBoundingClientRect()
          const m = mugEl.current.getBoundingClientRect()
          const right = m.right - k.left + 8
          setYayPos(k.width - right >= 190 ? { left: right } : { left: Math.max(0, m.left - k.left + m.width * 0.15), top: m.top - k.top - 8 })
        },
      },
    })
    pour.current = sim
    sim.start()
    return () => sim.stop()
  }, [reduced])

  const onMugReady = useCallback(() => pour.current?.layout(), [])

  const landed = phase === 'missed' || phase === 'filling' || phase === 'done'
  const done = phase === 'done'
  const draggable = landed

  return (
    <PageTransition className="font-display">
      <h1 className="sr-only">Play: things I love</h1>
      {/* Desktop (1024+): everything below the header is the 1440 Figma frame scaled by --u (1 frame px),
          growing up to MAX = 1920 wide, then centered with wider margins. Below 1024: the fluid layout.
          Frame y = 131 + y here (the header above isn't part of this). */}
      <div data-frame className="@container mx-auto w-full max-w-[1920px]">
      <div className="[--u:calc(100cqw/1440)]">
      <div className="page-container grid grid-cols-[minmax(0,25%)_minmax(0,1fr)] gap-x-[clamp(0.75rem,3vw,3.5rem)] pt-[clamp(1rem,3vw,2.5rem)] lg:grid-cols-[calc(624*var(--u))_minmax(0,1fr)] lg:gap-x-0 lg:pt-0 lg:pr-[calc(70*var(--u))] lg:pl-0">
        {/* Left lane: the carafe, and the stream's path for the whole page. */}
        <aside aria-label="A glass carafe of coffee that pours as you scroll">
          <div ref={carafeWrap} className="relative aspect-[310/300] w-full max-w-[19.375rem] lg:mt-[calc(101*var(--u))] lg:ml-[calc(180*var(--u))] lg:w-[calc(310*var(--u))] lg:max-w-none">
            <CarafeScene apiRef={carafeApi} wrapRef={carafeWrap} visible={carafeVisible} onShown={() => setCarafeShown(true)} />
            <FadeCover shown={carafeShown} />
          </div>
        </aside>

        {/* Right column: the content. */}
        <div ref={content} className="min-w-0 pb-[clamp(4rem,8vw,7rem)] lg:pb-[calc(62*var(--u))]">
          <header className="pt-[clamp(0.5rem,4vw,3rem)] lg:pt-[calc(102*var(--u))]">
            <p className="text-[clamp(2rem,3.35vw,3.5rem)] leading-[1.1] text-ink lg:text-[calc(48*var(--u))] lg:leading-[1.25]">let me pour you a drink...</p>
            <p className="mt-2 text-[clamp(1.375rem,2.22vw,2.25rem)] leading-tight text-ink lg:mt-[calc(24*var(--u))] lg:text-[calc(32*var(--u))] lg:leading-[1.25]">
              and also hand you your receipts.
            </p>
          </header>

          <div className="mt-[clamp(2.5rem,5vw,4.5rem)] lg:mt-0">
            <Receipts />
          </div>
        </div>
      </div>

      {/* The counter: a table line, the spill on the left, the mug on the right. */}
      <section
        ref={counter}
        aria-label="A table with a mug"
        className="page-container relative h-[calc(var(--table)+9rem)] touch-pan-y [--table:400px] lg:h-[calc(var(--table)+144*var(--u))] lg:px-[calc(70*var(--u))] lg:[--table:calc(400*var(--u))]"
      >
        <div ref={tableMark} aria-hidden="true" className="absolute top-(--table)" />
        {/* The table's back edge (just above the mug's shadow), the puddle and the shadow: these elements only
            give the sizes and positions; the pour draws them on a canvas behind the 3D mug (see pourSim.js). */}
        <div ref={tableLine} aria-hidden="true" className="invisible absolute left-1/2 w-screen -translate-x-1/2 top-[calc(var(--table)-11px)] border-t-[1.5px] border-[#4A4A4A] lg:top-[calc(var(--table)-11*var(--u))]" />
        <div
          ref={puddle}
          aria-hidden="true"
          className="invisible absolute top-[calc(var(--table)-14px)] h-[30px] w-[clamp(7rem,13vw,11rem)] lg:top-[calc(var(--table)-14*var(--u))] lg:h-[calc(30*var(--u))] lg:w-[calc(176*var(--u))]"
        />
        <div
          ref={shadow}
          aria-hidden="true"
          className="invisible pointer-events-none absolute top-[calc(var(--table)-8px)] h-[32px] w-[clamp(12rem,20vw,18.5rem)] lg:top-[calc(var(--table)-8*var(--u))] lg:h-[calc(32*var(--u))] lg:w-[calc(288*var(--u))]"
        />
        <div
          ref={mugEl}
          tabIndex={draggable ? 0 : -1}
          aria-label="Mug. Drag it, or use the left and right arrow keys, to catch the coffee."
          className="group absolute left-0 top-0 z-[2] aspect-[6/5] w-[min(29rem,78vw)] select-none lg:w-[calc(464*var(--u))] outline-none data-[can-drag=true]:cursor-grab data-[dragging=true]:cursor-grabbing focus-visible:rounded-xl focus-visible:ring-2 focus-visible:ring-terracotta"
          style={{ touchAction: 'pan-y' }}
        >
          {mugNear && <MugScene apiRef={mugApi} trackRef={mugEl} visible={mugVisible} onReady={onMugReady} onShown={() => setMugShown(true)} />}
          <FadeCover shown={mugShown} />
          <span
            aria-hidden="true"
            className={`pointer-events-none absolute -bottom-8 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-label lowercase text-slate transition-opacity duration-500 motion-reduce:transition-none ${
              hint ? 'opacity-100' : 'opacity-0'
            }`}
          >
            ← drag the mug
          </span>
        </div>

        <div aria-live="polite">
          <p
            className={`absolute left-[max(1rem,4.86vw)] top-[calc(var(--table)+1.25rem)] max-w-[min(14rem,60%)] font-data text-[clamp(1.5rem,2.22vw,2rem)] leading-tight lg:left-[calc(185*var(--u))] lg:top-[calc(var(--table)+20*var(--u))] lg:max-w-[calc(224*var(--u))] lg:text-[calc(32*var(--u))] text-muted transition-opacity duration-700 motion-reduce:transition-none ${
              landed && !done ? 'opacity-100' : 'opacity-0'
            }`}
          >
            {landed && !done ? 'i’m so sorry for spilling your drink...' : ''}
          </p>
          <p
            className={`absolute top-[calc(var(--table)-7rem)] max-w-[14rem] lg:top-[calc(var(--table)-112*var(--u))] font-data text-[clamp(1.5rem,2.22vw,2rem)] leading-tight text-ink lg:max-w-[calc(224*var(--u))] lg:text-[calc(32*var(--u))] transition-opacity duration-700 motion-reduce:transition-none ${
              done ? 'opacity-100' : 'opacity-0'
            }`}
            style={{ left: yayPos?.left ?? 0, top: yayPos?.top }}
          >
            {done ? 'yay! enjoy your coffee!' : ''}
          </p>
        </div>
      </section>
      </div>
      </div>

      {/* The stream: fixed to the viewport, drawn in page coordinates by the pour. (On <body>, so the page's
          entry animation, a transform, can't break position: fixed.) */}
      {createPortal(<canvas ref={stream} aria-hidden="true" className="pointer-events-none fixed inset-0 z-20 h-full w-full" />, document.body)}
      {/* Behind the shared 3D canvas (-z-10): the table line, the mug's shadow and the puddle. */}
      {createPortal(<canvas ref={back} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-20 h-full w-full" />, document.body)}
    </PageTransition>
  )
}
