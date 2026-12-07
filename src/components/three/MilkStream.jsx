import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'

const SEGMENTS = 24

// A thin, soft stream of milk falling from the top of the screen onto the press point. Reads
// `streamRef.current` ({ x, y, flow } in client px; flow already thins for fast moves), written every
// frame by the pour controller, and redraws without React. It thickens with flow, its top trails the
// pointer a little (so a moving pour bends it), and it wobbles slightly like a real pour.
// In cut mode ({ cut: true }) there's no stream, just a small pitcher-tip marker at the cursor.
export default function MilkStream({ streamRef }) {
  const body = useRef(null)
  const splash = useRef(null)
  const group = useRef(null)
  const tip = useRef(null)

  useEffect(() => {
    let frame
    let last = performance.now()
    let topX = null
    let shown = 0
    let tipShown = 0

    const tick = (now) => {
      const dt = Math.min((now - last) / 1000, 0.05)
      last = now
      const time = now / 1000
      const { x = 0, y = 0, flow = 0, cut = false } = streamRef.current ?? {}
      tipShown += ((cut ? 1 : 0) - tipShown) * (1 - Math.exp(-dt * 20))
      if (tip.current) {
        tip.current.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`)
        tip.current.style.opacity = tipShown.toFixed(3)
      }
      shown += (flow - shown) * (1 - Math.exp(-dt * 14))
      if (topX === null || shown < 0.01) topX = x
      topX += (x - topX) * (1 - Math.exp(-dt * 5))

      const wTop = 1.1 + 3.6 * shown
      const wBottom = 0.8 + 2.2 * shown
      const p0 = [topX, -12]
      const p1 = [topX, y * 0.55]
      const p2 = [x, y]
      const left = []
      const right = []
      for (let i = 0; i <= SEGMENTS; i++) {
        const t = i / SEGMENTS
        const mt = 1 - t
        // Subtle wobble: a small sideways ripple travelling down the stream, strongest mid-fall.
        const wob = Math.sin(time * 9 - t * 11) * 0.9 * Math.sin(Math.PI * t) * (0.4 + shown)
        const px = mt * mt * p0[0] + 2 * mt * t * p1[0] + t * t * p2[0] + wob
        const py = mt * mt * p0[1] + 2 * mt * t * p1[1] + t * t * p2[1]
        let tx = 2 * mt * (p1[0] - p0[0]) + 2 * t * (p2[0] - p1[0])
        let ty = 2 * mt * (p1[1] - p0[1]) + 2 * t * (p2[1] - p1[1])
        const len = Math.hypot(tx, ty) || 1
        tx /= len
        ty /= len
        const w = ((wTop + (wBottom - wTop) * t) / 2) * (1 + 0.06 * Math.sin(time * 13 + t * 17))
        left.push(`${(px - ty * w).toFixed(1)},${(py + tx * w).toFixed(1)}`)
        right.push(`${(px + ty * w).toFixed(1)},${(py - tx * w).toFixed(1)}`)
      }
      body.current?.setAttribute('d', `M${left.join('L')}L${right.reverse().join('L')}Z`)
      const r = 3 + 6 * shown
      splash.current?.setAttribute('cx', x)
      splash.current?.setAttribute('cy', y)
      splash.current?.setAttribute('rx', r)
      splash.current?.setAttribute('ry', r * 0.92)
      if (group.current) group.current.style.opacity = Math.min(1, shown * 6).toFixed(3)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [streamRef])

  return createPortal(
    <svg aria-hidden="true" className="pointer-events-none fixed inset-0 z-30 h-full w-full overflow-visible">
      <defs>
        <radialGradient id="milk-splash">
          <stop offset="0" stopColor="#FFFDF8" stopOpacity="0.9" />
          <stop offset="0.6" stopColor="#FBF6EC" stopOpacity="0.45" />
          <stop offset="1" stopColor="#FBF6EC" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="milk-body" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#EFE6D6" />
          <stop offset="0.45" stopColor="#FFFEFA" />
          <stop offset="1" stopColor="#E9DFCD" />
        </linearGradient>
      </defs>
      <g ref={group} style={{ opacity: 0 }}>
        <path
          ref={body}
          fill="url(#milk-body)"
          stroke="rgba(110, 78, 48, 0.2)"
          strokeWidth="0.6"
          style={{ filter: 'drop-shadow(0 0 2px rgba(60, 35, 15, 0.16))' }}
        />
        <ellipse ref={splash} fill="url(#milk-splash)" />
      </g>
      {/* Cut mode: the tip of the pitcher's spout, a fine needle ending at the cursor. */}
      <g ref={tip} style={{ opacity: 0 }}>
        <path d="M -2.2 -18 L 2.2 -18 L 0.5 -1.5 L -0.5 -1.5 Z" fill="#C9CED2" stroke="rgba(15, 24, 32, 0.55)" strokeWidth="0.8" />
        <circle r="1.6" fill="rgba(15, 24, 32, 0.6)" />
      </g>
    </svg>,
    document.body,
  )
}
