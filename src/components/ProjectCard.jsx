import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { motion, useReducedMotion } from 'motion/react'
import { useIntroDone } from '../intro/intro.js'
import { prefetchRoute } from '../routes.js'

// Hover feel. Screens: calm, near-critically damped (ζ ≈ 0.9, no visible overshoot). Pills: bouncy.
const SCREEN_SCALE = 1.13
const SCREEN_SPRING = { type: 'spring', stiffness: 170, damping: 24, mass: 1 }
const PILL_SPRING = { type: 'spring', stiffness: 260, damping: 14, mass: 1 }
const PILL_STAGGER = 0.04
const FADE = { duration: 0.3, ease: 'easeOut' }

// Light speckles: thresholded fractal noise, tinted with the grain colour.
const grain = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(3))
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.72' numOctaves='2' seed='7' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 9 0 0 0 -5.1'/></filter><rect width='100%' height='100%' filter='url(%23n)'/></svg>`
  return `url("data:image/svg+xml,${svg.replace(/</g, '%3C').replace(/>/g, '%3E').replace(/"/g, "'")}")`
}

// Card units: 1u = 1 Figma px at the card's 860px design width (the wrapper is a size container).
const u = (n) => `calc(${n} * 100cqw / var(--card-w))`

function usePrefersHover() {
  const [canHover, setCanHover] = useState(() => window.matchMedia('(hover: hover) and (pointer: fine)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(hover: hover) and (pointer: fine)')
    const update = () => setCanHover(mq.matches)
    mq.addEventListener('change', update)
    return () => mq.removeEventListener('change', update)
  }, [])
  return canHover
}

// Where the recording sits over the screenshot, and the screen's height in card units.
//   phone: the screenshot includes a bezel, so the video covers just the screen area inside it.
//   web:   the screenshot is the screen; the video covers all of it and the frame is clipped round.
function screenLayout(screen) {
  if (screen.kind === 'phone') {
    const b = screen.bezel
    const imgW = b.screenW / b.width
    const imgH = b.screenH / b.height
    return {
      h: (screen.w * imgH) / imgW,
      frame: {},
      video: {
        left: `${b.left * 100}%`,
        top: `${b.top * 100}%`,
        width: `${b.width * 100}%`,
        height: `${b.height * 100}%`,
        borderRadius: `${(b.radius / b.screenW) * 100}% / ${(b.radius / b.screenH) * 100}%`,
      },
    }
  }
  return {
    h: screen.h,
    frame: { borderRadius: u(screen.radius), overflow: 'hidden', boxShadow: screen.shadow },
    video: { inset: 0, width: '100%', height: '100%' },
  }
}

// Variants ('hero', 'compact') override parts of a project's card: top-level fields replace the base
// ones (title, description, type, alt), size is merged, and screens / pills are patched by key / label.
function withVariant(project, variant) {
  const v = project.variants?.[variant]
  if (!v) return project
  return {
    ...project,
    ...v,
    size: { ...project.size, ...v.size },
    screens: project.screens.map((s) => ({ ...s, ...v.screens?.[s.key] })),
    pills: project.pills.map((p) => ({ ...p, ...v.pills?.[p.label], spread: { ...p.spread, ...v.pills?.[p.label]?.spread } })),
  }
}

function Screen({ screen, active, playing, preload, reduced }) {
  const video = useRef(null)
  const [showVideo, setShowVideo] = useState(false)
  const layout = screenLayout(screen)

  useEffect(() => {
    const v = video.current
    if (!v) return
    if (playing) {
      v.currentTime = 0
      const p = v.play()
      p?.catch(() => {}) // autoplay can be refused (e.g. low-power mode); the screenshot just stays
    } else {
      v.pause()
      setShowVideo(false)
    }
  }, [playing])

  return (
    <motion.div
      className="absolute origin-bottom"
      style={{
        left: u(screen.x),
        top: u(screen.y),
        width: u(screen.w),
        height: u(layout.h),
        zIndex: 2,
        ...layout.frame,
        // Hero phones overhang the card top and bottom, so they get a soft drop shadow.
        filter: screen.dropShadow ? `drop-shadow(0 ${u(4)} ${u(4)} rgba(0, 0, 0, 0.25))` : undefined,
      }}
      animate={{ scale: active && !reduced ? SCREEN_SCALE : 1 }}
      transition={SCREEN_SPRING}
    >
      <img src={screen.image} alt="" draggable={false} className="block h-full w-full select-none object-cover" />
      <motion.video
        ref={video}
        aria-hidden="true"
        tabIndex={-1}
        muted
        playsInline
        loop
        disablePictureInPicture
        preload={preload}
        onPlaying={() => playing && setShowVideo(true)}
        onError={(e) => {
          // <source> fallback only covers files that fail to load. If the WebM loads but can't be
          // decoded (some hardware decoders reject certain encodes), switch to the MP4 ourselves.
          const v = e.currentTarget
          if (!v.currentSrc.endsWith('.webm')) return
          v.src = screen.video.mp4
          v.load()
          if (playing) v.play().catch(() => {})
        }}
        className="absolute object-cover"
        style={layout.video}
        initial={false}
        animate={{ opacity: showVideo ? 1 : 0 }}
        transition={FADE}
      >
        <source src={screen.video.webm} type="video/webm" />
        <source src={screen.video.mp4} type="video/mp4" />
      </motion.video>
    </motion.div>
  )
}

function Pill({ pill, index, active, reduced, colors, unit }) {
  const style = {
    background: colors.pill,
    color: colors.pillText,
    minWidth: u(89),
    height: u(34),
    width: 'max-content', // grow with the label if the font floor kicks in (tiny cards)
    paddingInline: u(5),
    borderRadius: u(12),
    // Small enough that the longest label ("concept design") fits inside the 89px pill. On tiny cards the
    // 7px floor wins and the pill widens a little (minWidth) instead of the text spilling out.
    fontSize: `max(7px, ${u(9)})`,
  }
  const body = (
    <span
      className="flex -translate-x-1/2 -translate-y-1/2 items-center justify-center whitespace-nowrap font-mono leading-none"
      style={style}
    >
      <span className="opacity-85">{pill.label}</span>
    </span>
  )
  const spread = { x: pill.spread.x * unit, y: pill.spread.y * unit, rotate: pill.rotate + pill.spread.rotate }
  const idle = { x: 0, y: 0, rotate: pill.rotate }
  const at = { left: u(pill.x), top: u(pill.y), zIndex: 1 }

  // Reduced motion: no travel, just crossfade an idle copy into a spread copy.
  if (reduced) {
    return (
      <>
        {[idle, spread].map((pose, i) => (
          <motion.div
            key={i}
            aria-hidden={i === 1 ? 'true' : undefined}
            className="absolute size-0"
            style={{ ...at, ...pose }}
            initial={false}
            animate={{ opacity: (i === 1) === active ? 1 : 0 }}
            transition={FADE}
          >
            {body}
          </motion.div>
        ))}
      </>
    )
  }

  return (
    <motion.div
      className="absolute size-0"
      style={at}
      initial={false}
      animate={active ? spread : idle}
      transition={{ ...PILL_SPRING, delay: index * PILL_STAGGER }}
    >
      {body}
    </motion.div>
  )
}

// variant: 'full' (home page), 'hero' (case study header: no link, pills or panel; the recordings play
// while it's on screen) or 'compact' (a smaller card, e.g. under "you should look at these...").
export default function ProjectCard({ project: base, variant = 'full' }) {
  const project = useMemo(() => withVariant(base, variant), [base, variant])
  const { title, description, link, logo, colors, size, screens, pills, panel } = project
  const type = { title: 13, description: 32, ...project.type }
  const hero = variant === 'hero'
  const reduced = useReducedMotion()
  const canHover = usePrefersHover()
  const wrap = useRef(null)
  const [unit, setUnit] = useState(1) // px per card unit, for motion's pixel offsets
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [centered, setCentered] = useState(false)
  const [near, setNear] = useState(false)
  const introDone = useIntroDone() // videos wait until the intro has played (keeps it smooth)
  const [inView, setInView] = useState(false)

  useEffect(() => {
    const el = wrap.current
    const ro = new ResizeObserver(([e]) => setUnit(e.contentRect.width / size.width))
    ro.observe(el)
    // Start downloading the recordings fully once the card is about a screen away.
    const nearIO = new IntersectionObserver(([e]) => e.isIntersecting && setNear(true), { rootMargin: '100% 0px' })
    nearIO.observe(el)
    // Touch: "centered" = the card crosses the middle fifth of the screen (a snapped card always does).
    const centerIO = new IntersectionObserver(([e]) => setCentered(e.isIntersecting), { rootMargin: '-40% 0px -40% 0px' })
    centerIO.observe(el)
    // Hero: plays while any of it is on screen.
    const viewIO = new IntersectionObserver(([e]) => setInView(e.isIntersecting))
    viewIO.observe(el)
    return () => {
      ro.disconnect()
      nearIO.disconnect()
      centerIO.disconnect()
      viewIO.disconnect()
    }
  }, [size.width])

  const active = hero ? false : canHover ? hovered || focused : centered
  const playing = (hero ? inView : active) && !reduced

  const overflowBottom = size.overflowBottom ?? 0
  const totalH = size.height + size.overflowTop + overflowBottom
  const Body = hero ? 'div' : Link
  const bodyProps = hero
    ? { role: 'img', 'aria-label': project.alt }
    : {
        to: link,
        'aria-label': `${title}: ${description}`,
        onPointerEnter: (e) => {
          prefetchRoute(link) // the case study's code starts loading before the click
          if (e.pointerType !== 'touch') setHovered(true)
        },
        onTouchStart: () => prefetchRoute(link),
        onPointerLeave: () => setHovered(false),
        onFocus: (e) => {
          prefetchRoute(link)
          setFocused(e.currentTarget.matches(':focus-visible'))
        },
        onBlur: () => setFocused(false),
      }
  return (
    <div
      ref={wrap}
      className="relative mx-auto w-full"
      style={{
        '--card-w': size.width,
        containerType: 'inline-size',
        aspectRatio: `${size.width} / ${totalH}`,
        // Home page: keep the card + the screens' hover growth inside a short screen, under the fixed nav.
        maxWidth:
          variant === 'full'
            ? `calc((100svh - 2 * (max(1rem, 2.1vw) + var(--nav-box-h) + 1.5rem)) * ${size.width} / ${Math.round(totalH * SCREEN_SCALE)})`
            : undefined,
      }}
    >
      <Body
        {...bodyProps}
        className={`group absolute inset-x-0 block outline-none ${hero ? '' : 'cursor-pointer'}`}
        style={{
          top: `${(size.overflowTop / totalH) * 100}%`,
          height: `${(size.height / totalH) * 100}%`,
          borderRadius: u(12),
          color: colors.text,
        }}
      >
        {/* 1. Background: gradient, then a soft grain layer */}
        <div
          aria-hidden="true"
          className="absolute inset-0"
          style={{
            borderRadius: 'inherit',
            background: `linear-gradient(to bottom, ${colors.gradientFrom}, ${colors.gradientTo} ${colors.gradientStop})`,
          }}
        >
          <div
            className="absolute inset-0"
            style={{ borderRadius: 'inherit', backgroundImage: grain(colors.grain), backgroundSize: '180px 180px', opacity: colors.grainOpacity }}
          />
        </div>

        {/* 2. Pills (behind the screens) */}
        {!hero && (
          <div aria-hidden="true">
            {pills.map((pill, i) => (
              <Pill key={pill.label} pill={pill} index={i} active={active} reduced={reduced} colors={colors} unit={unit} />
            ))}
          </div>
        )}

        {/* 3. Screens */}
        {screens.map((screen) => (
          <Screen key={screen.key} screen={screen} active={active} playing={playing} preload={introDone && near ? 'auto' : 'none'} reduced={reduced} />
        ))}

        {/* 4. Glass description panel */}
        {!hero && (
        <div
          className="absolute inset-x-0 bottom-0 z-10 flex flex-col font-display"
          style={{
            minHeight: u(size.panelHeight),
            padding: `max(8px, ${u(13)}) max(12px, ${u(20)})`,
            gap: `max(6px, ${u(16)})`,
            borderRadius: 'inherit',
            background: panel.background,
            backdropFilter: `blur(${u(panel.blur)})`,
            WebkitBackdropFilter: `blur(${u(panel.blur)})`,
          }}
        >
          <p className="flex items-center font-mono leading-tight" style={{ gap: u(8), fontSize: `max(10px, ${u(type.title)})` }}>
            <img
              src={logo.src}
              alt=""
              className="block h-auto shrink-0"
              style={{ height: `max(14px, ${u(23)})`, aspectRatio: `${logo.width} / ${logo.height}` }}
            />
            <span className="opacity-80">{title}</span>
          </p>
          <p className="leading-[1.3]" style={{ fontSize: `clamp(0.875rem, ${u(type.description)}, 4rem)` }}>
            {description}
          </p>
        </div>
        )}

        {/* Keyboard focus ring, drawn over everything */}
        {!hero && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -inset-1 z-20 rounded-[inherit] ring-2 ring-terracotta opacity-0 group-focus-visible:opacity-100"
          />
        )}
      </Body>
    </div>
  )
}
