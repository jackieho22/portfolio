import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import Barcode from './Barcode.jsx'
import { RECEIPT } from '../../data/receipts.js'

// Sizes are in container units of the paper (cqw), from the 554px-wide Figma receipt, so a receipt scales
// as a whole. Text never drops below 12px, so on phones it reflows instead of shrinking away. On desktop the
// spacing rhythm (--gap) is a little looser, so a receipt is as tall as in Figma (1275 at 554 wide).
const SPRING = { type: 'spring', stiffness: 200, damping: 24 }
const INSTANT = { duration: 0 }

const Divider = () => (
  // 1px black dashes, ~10 on / 10 off as in Figma.
  <div aria-hidden="true" className="h-px w-full bg-[linear-gradient(to_right,#000_50%,transparent_0)] bg-[length:max(14px,3.57cqw)_1px] bg-repeat-x" />
)

const Row = ({ name, price }) => (
  <div className="flex items-baseline justify-between gap-x-[1.5em]">
    <span>{name}</span>
    <span className="text-right">{price}</span>
  </div>
)

// Outlined, slightly rounded triangle (Figma's polygon), pointing right; flipped for "previous".
function Arrow({ flip }) {
  return (
    <svg viewBox="-1 -1 23 32" aria-hidden="true" className={`h-auto w-[max(13px,3.8cqw)] overflow-visible ${flip ? '-scale-x-100' : ''}`}>
      <g transform="translate(21 0) rotate(90)">
        <path
          d="M2 20.93H27.95C29.61 20.93 30.55 19.03 29.54 17.71L16.56 .78C15.76 -.26 14.19 -.26 13.39 .78L.42 17.71C-.59 19.03 .35 20.93 2 20.93Z"
          fill="none"
          stroke="#707070"
          strokeWidth="1"
          vectorEffect="non-scaling-stroke"
          strokeLinejoin="round"
        />
      </g>
    </svg>
  )
}

function Slide({ slide }) {
  if (slide.type === 'image') return <img src={slide.src} alt={slide.alt ?? ''} draggable={false} className="size-full object-cover" />
  if (slide.type === 'video')
    return <video src={slide.src} aria-label={slide.alt} muted loop playsInline autoPlay preload="metadata" className="size-full object-cover" />
  return (
    <div role="img" aria-label={slide.alt ?? `Photo placeholder, ${slide.label}`} className="grid size-full place-items-center bg-[#707070]">
      <span className="text-[max(10px,2.17cqw)] text-white/80">{slide.label}</span>
    </div>
  )
}

// The media carousel: arrows (real buttons, 44px+ targets), swipe on touch, ←/→ when focused. Loops.
function Carousel({ slides, index, setIndex, name }) {
  const reduced = useReducedMotion()
  const swipe = useRef(null)
  const many = slides.length > 1
  const step = (d) => setIndex((i) => (i + d + slides.length) % slides.length)

  const onKeyDown = (e) => {
    if (!many) return
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault()
      step(e.key === 'ArrowLeft' ? -1 : 1)
    }
  }
  const onPointerDown = (e) => {
    if (e.pointerType === 'mouse') return
    swipe.current = { x: e.clientX, y: e.clientY }
  }
  const onPointerUp = (e) => {
    const s = swipe.current
    swipe.current = null
    if (!s || !many) return
    const dx = e.clientX - s.x
    if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(e.clientY - s.y) * 1.2) step(dx < 0 ? 1 : -1)
  }

  const button =
    'absolute top-1/2 grid size-[max(44px,8.3cqw)] -translate-y-1/2 cursor-pointer place-items-center opacity-40 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink rounded-md'

  return (
    <div
      role="group"
      aria-roledescription="carousel"
      aria-label={`${name} photos`}
      tabIndex={many ? 0 : undefined}
      onKeyDown={onKeyDown}
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => (swipe.current = null)}
      className="relative touch-pan-y rounded-sm outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-ink"
    >
      <div className="relative mx-auto aspect-[382/280] w-[80.6%] overflow-hidden">
        <AnimatePresence initial={false}>
          <motion.div
            key={index}
            className="absolute inset-0"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={reduced ? INSTANT : { duration: 0.25, ease: 'easeOut' }}
          >
            <Slide slide={slides[index]} />
          </motion.div>
        </AnimatePresence>
      </div>
      {many && (
        <>
          <button type="button" aria-label="Previous photo" onClick={() => step(-1)} className={`${button} left-0 justify-items-start`}>
            <Arrow flip />
          </button>
          <button type="button" aria-label="Next photo" onClick={() => step(1)} className={`${button} right-0 justify-items-end`}>
            <Arrow />
          </button>
          <p aria-live="polite" className="sr-only">
            {`${name} photo ${index + 1} of ${slides.length}`}
          </p>
        </>
      )}
    </div>
  )
}

/**
 * One receipt. `rotate` is its resting tilt. Hover / keyboard focus / `tapped` (touch) bring it to the front,
 * straighten it and lift it a little; it drops back into its stacking place only once it has settled.
 */
export default function Receipt({ receipt, rotate, tapped, onTap }) {
  const reduced = useReducedMotion()
  const [hovered, setHovered] = useState(false)
  const [focused, setFocused] = useState(false)
  const [index, setIndex] = useState(0)
  const active = hovered || focused || tapped
  const [raised, setRaised] = useState(false)
  const activeRef = useRef(active)
  activeRef.current = active
  useEffect(() => {
    if (active) setRaised(true)
  }, [active])

  const notes = receipt.slides[index]?.notes ?? receipt.notes

  return (
    <motion.article
      data-receipt={receipt.id}
      aria-label={`Receipt: ${receipt.name}`}
      className="relative origin-center"
      style={{ zIndex: raised ? 20 : receipt.z }}
      initial={false}
      animate={{ rotate: active ? 0 : rotate, scale: active && !reduced ? 1.04 : 1 }}
      transition={reduced ? INSTANT : SPRING}
      onAnimationComplete={() => {
        if (!activeRef.current) setRaised(false)
      }}
      onPointerEnter={(e) => e.pointerType === 'mouse' && setHovered(true)}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setHovered(false)}
      onPointerUp={(e) => e.pointerType !== 'mouse' && onTap?.()}
      onFocus={(e) => e.target.matches(':focus-visible') && setFocused(true)}
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocused(false)}
    >
      {/* Shadows: resting, and a deeper one that fades in while active. */}
      <div aria-hidden="true" className="absolute inset-0 shadow-[0_4px_8px_3px_rgba(0,0,0,0.07)]" />
      <motion.div
        aria-hidden="true"
        className="absolute inset-0 shadow-[0_12px_28px_rgba(0,0,0,0.12)]"
        initial={false}
        animate={{ opacity: active ? 1 : 0 }}
        transition={reduced ? INSTANT : { duration: 0.3 }}
      />

      <div className="@container relative bg-[#F8F7F1]">
        <div className="flex flex-col px-[7.22cqw] pt-[6.7cqw] pb-[8cqw] font-receipt lg:pb-[19.13cqw] text-[max(12px,2.89cqw)] leading-[1.5625] font-semibold text-black [--gap:1.25em] lg:[--gap:1.43em]">
          {/* Logo slot: an image once RECEIPT.logo is set. */}
          <div className="grid min-h-[3.5em] place-items-center lg:min-h-[5.19em]">
            {RECEIPT.logo ? (
              <img src={RECEIPT.logo} alt="Jackie Ho" className="h-[max(36px,10cqw)] w-auto" />
            ) : (
              <p className="font-display text-[max(22px,6.5cqw)] leading-none font-normal">{RECEIPT.logoText}</p>
            )}
          </div>
          <div className="mt-(--gap) text-center">
            <p>{RECEIPT.title}</p>
            <p className="text-muted">{RECEIPT.date}</p>
          </div>

          <div className="mt-[calc(var(--gap)*2)]">
            <Divider />
          </div>
          <div className="py-(--gap)">
            {receipt.items.map(([name, price]) => (
              <Row key={name} name={name} price={price} />
            ))}
          </div>
          <Divider />
          <div className="py-(--gap)">
            <Row name="total" price={receipt.total} />
          </div>
          <Divider />

          <div className="py-[calc(var(--gap)*2)]">
            <Carousel slides={receipt.slides} index={index} setIndex={setIndex} name={receipt.name} />
          </div>

          <Divider />
          <div className="py-(--gap)">
            <p>NOTES**</p>
            <div aria-live="polite" className="mt-[1.5625em]">
              {notes.map((line) => (
                <p key={line}>{line}</p>
              ))}
            </div>
          </div>
          <Divider />

          <p className="mt-[calc(var(--gap)*2)] text-center">{RECEIPT.tagline}</p>
          <Barcode value={RECEIPT.number} className="mx-auto mt-(--gap) aspect-[354/118] w-[74.7%]" />
          <p className="mt-[0.25em] text-center text-muted">{RECEIPT.number}</p>
        </div>
      </div>
    </motion.article>
  )
}
