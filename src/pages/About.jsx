import { useEffect, useRef } from 'react'
import { animate, motion, useReducedMotion } from 'motion/react'
import PageTransition from '../components/PageTransition.jsx'
import { CONNECTIONS } from '../data/about.js'
// The entrance waits for the site's intro (useIntroDone), so it isn't played underneath the crema.
import { useIntroDone } from '../intro/intro.js'

const PHOTO = '/images/about/cafe-stroll.png'

// ── The photo + curved "about me!" share one coordinate box, so they scale together. ──────────────────
// Box = the photo (497 × 978 in the Figma frame) plus HEAD room above it for the text: 497 × (HEAD + 978).
// Box coords = Figma frame coords − (109, 181 − HEAD).
const HEAD = 130
const BOX_W = 497
const BOX_H = HEAD + 978

// The ellipse the text's baseline sits on, in box coords. Figma's is ~361 × 386 rotated ~77°; these values
// were fitted so each letter lands where it is in the Figma frame (within ~7px).
const ELLIPSE = { cx: 334.4, cy: 294.4, rx: 206.1, ry: 220.4, rot: 66.6 }
// The text runs clockwise along it, from the left of the head over the top. Angles: parametric, degrees.
const ARC = { from: 104, to: 360 }
const REST = 34 // startOffset at rest (px along the path): "a" sits here; the path before it is the fade-in zone
const TRACKING = -5.95 // letter-spacing (Figma's is tighter than the font's default)

function ellipsePath({ cx, cy, rx, ry, rot }, from, to, steps = 90) {
  const r = (rot * Math.PI) / 180
  const pts = []
  for (let i = 0; i <= steps; i++) {
    const t = ((from + ((to - from) * i) / steps) * Math.PI) / 180
    const x = rx * Math.cos(t)
    const y = ry * Math.sin(t)
    pts.push([cx + x * Math.cos(r) - y * Math.sin(r), cy + x * Math.sin(r) + y * Math.cos(r)])
  }
  return { d: 'M' + pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join(' L'), start: pts[0] }
}
const PATH = ellipsePath(ELLIPSE, ARC.from, ARC.to)

const EASE = [0.22, 1, 0.36, 1]

/** "about me!" on its curve. On each visit it glides along the ellipse into place. */
function CurvedTitle({ go }) {
  const reduced = useReducedMotion()
  const textPath = useRef(null)
  const text = useRef(null)

  useEffect(() => {
    const tp = textPath.current
    const el = text.current
    if (!go) return // hidden (opacity 0) until the intro has finished
    if (reduced) {
      tp.setAttribute('startOffset', REST)
      el.style.opacity = 1
      el.removeAttribute('mask')
      return
    }
    el.setAttribute('mask', 'url(#about-mask)')
    // Start with the whole phrase before the path's start (glyphs off a path aren't drawn), then slide it on.
    const len = el.getComputedTextLength()
    const from = REST - len - 20
    tp.setAttribute('startOffset', from)
    el.style.opacity = 0
    const move = animate(from, REST, {
      duration: 1.3,
      delay: 0.2,
      ease: EASE,
      onUpdate: (v) => tp.setAttribute('startOffset', v),
      onComplete: () => el.removeAttribute('mask'), // the fade zone is only for the way in
    })
    const fade = animate(0, 1, { duration: 0.45, delay: 0.2, ease: 'easeOut', onUpdate: (v) => (el.style.opacity = v) })
    return () => {
      move.stop()
      fade.stop()
    }
  }, [reduced, go])

  return (
    <h1 className="absolute inset-0 m-0">
      <svg role="img" aria-labelledby="about-title" viewBox={`0 0 ${BOX_W} ${BOX_H}`} className="absolute inset-0 size-full overflow-visible">
        <title id="about-title">about me!</title>
        <defs>
          <path id="about-arc" d={PATH.d} fill="none" />
          {/* Letters fade in as they come onto the arc, rather than popping in at its start. */}
          <radialGradient id="about-fade" gradientUnits="userSpaceOnUse" cx={PATH.start[0]} cy={PATH.start[1]} r={REST}>
            <stop offset="0.25" stopColor="#000" />
            <stop offset="1" stopColor="#fff" />
          </radialGradient>
          <mask id="about-mask" maskUnits="userSpaceOnUse" x={-BOX_W} y={-BOX_H} width={BOX_W * 3} height={BOX_H * 3}>
            <rect x={-BOX_W} y={-BOX_H} width={BOX_W * 3} height={BOX_H * 3} fill="url(#about-fade)" />
          </mask>
        </defs>
        <text ref={text} className="font-display" fontSize="96" letterSpacing={TRACKING} fill="#000" style={{ opacity: reduced ? 1 : 0 }}>
          <textPath ref={textPath} href="#about-arc" startOffset={REST}>
            about me!
          </textPath>
        </text>
      </svg>
    </h1>
  )
}

// ── Kiosk-style "add a connection?" buttons (like a café checkout's "add a tip?" screen). ─────────────────
const KIOSK =
  'grid place-items-center bg-[#1482BC] text-center font-kiosk font-semibold text-white select-none ' +
  'transition-[background-color,color,scale] duration-150 [transition-timing-function:ease] ' +
  'hover:bg-[#E9E9E9] hover:text-black ' +
  'active:scale-[0.97] active:bg-[#E9E9E9] active:text-black active:duration-100 ' +
  'focus-visible:bg-[#E9E9E9] focus-visible:text-black focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-black ' +
  'motion-reduce:active:scale-100'

function KioskButton({ item, className }) {
  const cls = `${KIOSK} ${className}`
  if (!item.href) {
    // No destination yet (set it in src/data/about.js): a real button that does nothing for now.
    return (
      <button type="button" className={cls}>
        {item.label}
      </button>
    )
  }
  const external = /^https?:/.test(item.href)
  return (
    <a href={item.href} className={cls} {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}>
      {item.label}
    </a>
  )
}

// Entrance for everything but the title: a slight fade-up, after the title starts moving.
const rise = (delay, reduced, go) =>
  reduced
    ? {}
    : { initial: { opacity: 0, y: 12 }, animate: go ? { opacity: 1, y: 0 } : { opacity: 0, y: 12 }, transition: { duration: 0.6, delay, ease: 'easeOut' } }

export default function About() {
  const reduced = useReducedMotion()
  const go = useIntroDone()
  const buttons = [...CONNECTIONS.tiles, ...CONNECTIONS.bars]
  const at = (id) => 0.55 + buttons.findIndex((b) => b.id === id) * 0.06

  return (
    <PageTransition className="font-display">
      {/* Desktop (1024+): the 1440 Figma frame scaled by --u (1 frame px), up to 1920 wide, then centered
          (same rule as the Play page). Frame y = 98 + y here. Below 1024: photo + title, bio, buttons. */}
      <div className="@container mx-auto w-full max-w-[1920px]">
        <div className="[--u:calc(100cqw/1440)]">
          <section className="page-container relative flex flex-col items-center pb-16 lg:block lg:h-[calc(1001*var(--u))] lg:p-0 lg:[clip-path:inset(-50vh_-50vw_0_-50vw)]">
            {/* Photo + curved title. Phones/tablets crop it below the coffee; desktop lets the page edge crop it. */}
            <div className="w-[min(100%,26rem)] overflow-hidden [aspect-ratio:497/790] lg:absolute lg:top-[calc(-47*var(--u))] lg:left-[calc(109*var(--u))] lg:w-[calc(497*var(--u))] lg:overflow-visible lg:[aspect-ratio:auto]">
              <div className="relative w-full" style={{ aspectRatio: `${BOX_W} / ${BOX_H}` }}>
                <img
                  src={PHOTO}
                  alt="Jackie smiling under café lights, holding a latte"
                  draggable={false}
                  className="absolute inset-x-0 bottom-0 w-full select-none"
                  style={{ height: `${(978 / BOX_H) * 100}%` }}
                />
                <CurvedTitle go={go} />
              </div>
            </div>

            {/* Bio, then the connection buttons. */}
            <div className="mt-8 w-full max-w-[33.125rem] lg:absolute lg:top-[calc(83*var(--u))] lg:left-[calc(730*var(--u))] lg:mt-0 lg:w-[calc(530*var(--u))] lg:max-w-none">
              <motion.div {...rise(0.35, reduced, go)} className="text-[clamp(1.25rem,4.6vw,1.75rem)] leading-[1.286] text-black lg:text-[calc(28*var(--u))]">
                <p>
                  I'm a ui/ux designer fascinated by the ways technology brings people together. A Kentucky native, former SoCal resident, and
                  now Bay Area explorer, I'm figuring out where I want to go, what I want to do, and who I want to become. Along the way, the
                  stories and perspectives of the people I've met have shaped the way I design. I'm here to create experiences that make those
                  connections a little easier.
                </p>
                <p className="mt-[1.286em]">
                  I recently graduated from UCLA with a B.S. in Mathematics of Computation. I’m also probably drinking my next cup of coffee...
                </p>
              </motion.div>

              <motion.h2
                {...rise(0.5, reduced, go)}
                className="mt-12 text-center font-kiosk text-xl leading-6 font-semibold text-black lg:mt-[calc(52*var(--u))] lg:text-[calc(20*var(--u))] lg:leading-[calc(24*var(--u))]"
              >
                add a connection?
              </motion.h2>

              <div className="@container mt-6 flex flex-col gap-[25px] lg:mt-[calc(35*var(--u))] lg:gap-[calc(25*var(--u))]">
                {/* Three tiles in a row when each can be ~96px+ wide; stacked otherwise. */}
                <div className="grid grid-cols-1 gap-[inherit] @min-[338px]:grid-cols-3">
                  {CONNECTIONS.tiles.map((t) => (
                    <motion.div key={t.id} {...rise(at(t.id), reduced, go)} className="grid">
                      <KioskButton
                        item={t}
                        className="min-h-12 text-[clamp(1.125rem,4.8cqw,1.375rem)] @min-[338px]:aspect-[160/127] lg:text-[calc(21*var(--u))]"
                      />
                    </motion.div>
                  ))}
                </div>
                {CONNECTIONS.bars.map((b) => (
                  <motion.div key={b.id} {...rise(at(b.id), reduced, go)} className="grid">
                    <KioskButton item={b} className="min-h-12 text-[1.0625rem] lg:h-[calc(47*var(--u))] lg:min-h-0 lg:text-[calc(17*var(--u))]" />
                  </motion.div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </PageTransition>
  )
}
