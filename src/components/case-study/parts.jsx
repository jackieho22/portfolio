import { useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'
import ProjectCard from '../ProjectCard.jsx'

// Shared building blocks for the case study pages. Accent colours come from CaseStudyLayout
// (--cs-accent / --cs-active), so the same parts work for every project.

export const Em = ({ children }) => <em className="italic">{children}</em>
// Left-column statements are two-tone: the emphasised phrase in black, the rest in grey.
export const Key = ({ children }) => <em className="italic text-black">{children}</em>
export const Paras = ({ children, className = '' }) => <div className={`space-y-[1.35em] ${className}`}>{children}</div>

// Hero: the project's card (no pills or panel, videos playing), its chips, and the title with the logo.
export function CaseStudyHeader({ project, chips, title = project.title }) {
  return (
    <header className="pt-[clamp(2.5rem,5vw,4rem)]">
      <ProjectCard project={project} variant="hero" />
      <ul aria-label="Tools and type" className="mt-[clamp(1.25rem,2.5vw,2.25rem)] flex flex-wrap gap-3 sm:gap-5">
        {chips.map((c) => (
          <li
            key={c}
            className="inline-flex h-[2.125rem] min-w-[5.5625rem] items-center justify-center rounded-xl bg-(--cs-accent) px-3 font-display text-sm text-white"
          >
            {c}
          </li>
        ))}
      </ul>
      <h1 className="mt-6 flex items-start gap-3 text-balance text-title text-black">
        <img src={project.logo.src} alt="" className="mt-[0.12em] h-[0.95em] w-auto shrink-0" />
        <span>{title}</span>
      </h1>
    </header>
  )
}

// timeline / role / tools card.
export function Stats({ items, background }) {
  return (
    <dl
      className="mt-10 grid grid-cols-3 gap-x-4 rounded-xl px-[clamp(0.875rem,2vw,1.3rem)] py-4 shadow-soft"
      style={{ background }}
    >
      {items.map(({ label, value }) => (
        <div key={label}>
          <dt className="font-mono text-xs text-(--cs-accent)">{label}</dt>
          <dd className="mt-2 font-display text-base leading-tight text-black">{value}</dd>
        </div>
      ))}
    </dl>
  )
}

// Two text columns that stack (left first) below 640px.
export function Columns({ left, right, className = '' }) {
  return (
    <div className={`grid gap-x-5 gap-y-5 text-case sm:grid-cols-2 ${className}`}>
      <div>{left}</div>
      <div>{right}</div>
    </div>
  )
}

// "01." + italic title on one baseline; the body is indented to line up with the title.
// `after` is laid out at full column width below the body (wide images, sticky notes).
export function Step({ n, title, children, after }) {
  return (
    <div className="mt-[clamp(2.75rem,5.5vw,5rem)] first:mt-0">
      <h3 className="grid grid-cols-[2.5rem_1fr] items-baseline text-case text-black">
        <span className="font-mono text-[1.125rem]">
          <span className="text-(--cs-accent)">{n}</span>.
        </span>
        <span className="font-display italic">{title}</span>
      </h3>
      {children && <div className="mt-3 pl-10 text-case text-black">{children}</div>}
      {after}
    </div>
  )
}

/**
 * Final product: flows in a zigzag (text and media side by side, alternating; text above media on phones).
 *   flows: [{ title, body: [paragraphs], media }]
 *   wideMedia: landscape media (desktop recordings) get more of the row than phones do.
 */
export function Flows({ flows, wideMedia = false }) {
  return (
    <div className="space-y-[clamp(4.5rem,9vw,8rem)]">
      {flows.map((flow, i) => {
        const mediaLeft = i % 2 === 1
        const cols = wideMedia
          ? mediaLeft
            ? 'sm:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]'
            : 'sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]'
          : mediaLeft
            ? 'sm:grid-cols-[auto_minmax(0,1fr)]'
            : 'sm:grid-cols-[minmax(0,1fr)_auto]'
        return (
          <article
            key={flow.title}
            aria-labelledby={`flow-${i}`}
            className={`grid items-center gap-x-[clamp(1.5rem,5vw,4.5rem)] gap-y-6 ${cols}`}
          >
            <div>
              <p className="text-case text-(--cs-accent)">
                {i + 1}/{flows.length}
              </p>
              <h3 id={`flow-${i}`} className="mt-1 text-flow-title italic text-black">
                {flow.title}
              </h3>
              <Paras className="mt-4 text-flow text-black">
                {flow.body.map((p) => (
                  <p key={p}>{p}</p>
                ))}
              </Paras>
            </div>
            <div className={mediaLeft ? 'sm:order-first' : ''}>{flow.media}</div>
          </article>
        )
      })}
    </div>
  )
}

const NOTE_SPRING = { type: 'spring', stiffness: 110, damping: 15, mass: 1.2 } // soft and slow

export function StickyNote({ title, tilt, children }) {
  const reduced = useReducedMotion()
  return (
    <motion.li
      className="flex min-h-[12.9375rem] w-40 flex-col gap-3 bg-fern-mist px-3 pb-4 pt-3 font-mono text-sm leading-[1.25] text-fern shadow-[-3px_3px_6px_rgba(0,0,0,0.2)]"
      initial={false}
      animate={{ rotate: tilt, scale: 1 }}
      whileHover={reduced ? undefined : { rotate: tilt * 0.25, scale: 1.04 }}
      transition={NOTE_SPRING}
    >
      {/* Fragment Mono has one weight; a hairline stroke makes the title read a little bolder. */}
      <p className="text-center [-webkit-text-stroke:0.35px_currentColor]">{title}</p>
      <p>{children}</p>
    </motion.li>
  )
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[45%] translate-x-[8%]" aria-hidden="true">
      <path d="M7 4.5v15l12.5-7.5z" fill="currentColor" />
    </svg>
  )
}
function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-[50%]" aria-hidden="true">
      <path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" fill="currentColor" />
    </svg>
  )
}

// Frames around a recording.
const FRAMES = {
  phone: {
    outer:
      'relative mx-auto aspect-[390/844] w-[min(13.5rem,60vw)] shrink-0 overflow-hidden rounded-[2.1rem] border-[6px] border-ink bg-ink shadow-soft sm:w-[clamp(11rem,15vw,20rem)]',
    video: 'block h-full w-full rounded-[1.75rem] object-cover',
  },
  // A simple browser window: rounded, a thin top bar with three dots, soft shadow.
  browser: {
    outer: 'relative w-full overflow-hidden rounded-[0.625rem] bg-white shadow-soft ring-1 ring-ink/10',
    video: 'block w-full object-cover',
  },
  plain: {
    outer: 'relative w-full overflow-hidden rounded-xl bg-white shadow-soft',
    video: 'block w-full object-cover',
  },
}

/**
 * A screen recording. Loads when it's near the viewport; plays (muted, looping) while it's on screen and
 * pauses when it leaves. Reduced motion: no autoplay, the poster shows with a play button. A pause button
 * is always available, and a reader's own play/pause choice sticks.
 *   frame: 'phone' | 'browser' | 'plain';  aspect: CSS aspect ratio of the recording (browser / plain)
 *   playbackRate: re-applied whenever the video (re)loads or loops
 */
export function CaseVideo({ video, poster, label, frame = 'phone', aspect, playbackRate = 1 }) {
  const reduced = useReducedMotion()
  const wrap = useRef(null)
  const ref = useRef(null)
  const [near, setNear] = useState(false)
  const [inView, setInView] = useState(false)
  const [playing, setPlaying] = useState(false)
  const [choice, setChoice] = useState(null) // 'play' | 'pause' once the reader presses the button
  const [blocked, setBlocked] = useState(false) // the browser refused to autoplay
  const f = FRAMES[frame]

  useEffect(() => {
    const el = wrap.current
    const nearIO = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '75% 0px' })
    const viewIO = new IntersectionObserver(([e]) => setInView(e.isIntersecting), { threshold: 0.35 })
    nearIO.observe(el)
    viewIO.observe(el)
    return () => {
      nearIO.disconnect()
      viewIO.disconnect()
    }
  }, [])

  // Start downloading once near (preload="none" until then).
  useEffect(() => {
    if (near) ref.current?.load()
  }, [near])

  const wantPlay = near && inView && (choice ? choice === 'play' : !reduced)
  useEffect(() => {
    const v = ref.current
    if (!v) return
    if (wantPlay) {
      v.playbackRate = playbackRate
      v.play().catch(() => setBlocked(true))
    } else v.pause()
  }, [wantPlay, playbackRate])

  const applyRate = (e) => {
    if (e.currentTarget.playbackRate !== playbackRate) e.currentTarget.playbackRate = playbackRate
  }
  const toggle = () => {
    if (playing) return setChoice('pause')
    setChoice('play')
    setBlocked(false)
    if (ref.current) ref.current.playbackRate = playbackRate
    ref.current?.play().catch(() => {}) // inside the click, so it's allowed even where autoplay isn't
  }
  const showPlay = blocked || (!wantPlay && (reduced || choice === 'pause'))

  return (
    <div ref={wrap} className={f.outer}>
      {frame === 'browser' && (
        <div aria-hidden="true" className="flex h-[clamp(1.1rem,1.6vw,1.6rem)] items-center gap-[0.3em] border-b border-ink/10 bg-[#EEF1F3] px-[0.7em] text-[clamp(0.5rem,0.7vw,0.75rem)]">
          <span className="size-[0.7em] rounded-full bg-[#F0726A]" />
          <span className="size-[0.7em] rounded-full bg-[#F5BE4F]" />
          <span className="size-[0.7em] rounded-full bg-[#5FC453]" />
        </div>
      )}
      <video
        ref={ref}
        aria-label={label}
        muted
        loop
        playsInline
        disablePictureInPicture
        preload={near ? 'auto' : 'none'}
        poster={poster}
        onLoadedData={applyRate}
        onPlay={applyRate}
        onSeeked={applyRate} // a loop seeks back to the start
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={(e) => {
          // A WebM that loads but won't decode: fall back to the MP4 (see ProjectCard).
          const v = e.currentTarget
          if (!v.currentSrc.endsWith('.webm')) return
          v.src = video.mp4
          v.load()
          if (wantPlay) v.play().catch(() => {})
        }}
        className={f.video}
        style={aspect ? { aspectRatio: aspect } : undefined}
      >
        <source src={video.webm} type="video/webm" />
        <source src={video.mp4} type="video/mp4" />
      </video>

      {playing ? (
        <button
          type="button"
          onClick={toggle}
          aria-label={`Pause: ${label}`}
          className="absolute bottom-3 right-3 grid size-8 place-items-center rounded-full bg-ink/55 text-white opacity-70 backdrop-blur-sm transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--cs-accent)"
        >
          <PauseIcon />
        </button>
      ) : (
        <button
          type="button"
          onClick={toggle}
          aria-label={`Play: ${label}`}
          // Only shown when it won't start by itself (reduced motion, paused by the reader, or refused autoplay).
          className={`absolute left-1/2 top-1/2 grid size-14 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-(--cs-accent) text-white shadow-soft transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--cs-accent) ${
            showPlay ? 'opacity-100' : 'pointer-events-none opacity-0'
          }`}
          tabIndex={showPlay ? 0 : -1}
        >
          <PlayIcon />
        </button>
      )}
    </div>
  )
}

// The phone-framed recording used by FitCheck's final product.
export const FlowVideo = (props) => <CaseVideo {...props} frame="phone" />
