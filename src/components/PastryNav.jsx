import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { prefetchRoute } from '../routes.js'
import { motion, useReducedMotion } from 'motion/react'
import { ClearOut } from './FocusMode.jsx'
import { useNavSelection } from './NavSelection.jsx'

// Each pastry sits in a box --nav-item-h tall and as wide as the plate (439×390 → 1.126×).
// top/height are the pastry's vertical placement inside that box, from the Figma frame.
const items = [
  { key: 'work', label: 'work', ariaLabel: 'Work', to: { pathname: '/', hash: '#work' }, src: '/images/nav/croissant.png', top: 0, height: 100 },
  { key: 'play', label: 'play', ariaLabel: 'Play', to: '/play', src: '/images/nav/sando.png', top: 4.872, height: 90.256 },
  { key: 'me', label: 'me!', ariaLabel: 'About me', to: '/about', src: '/images/nav/danish.png', top: 0, height: 87.179 },
]

const PLATE_OPACITY = 0.59 // as in Figma
const slide = { type: 'spring', stiffness: 170, damping: 22, mass: 1.1 }
const instant = { duration: 0 }

function useSelectedKey() {
  const { pathname } = useLocation()
  const { workInView } = useNavSelection()
  if (pathname.startsWith('/play')) return 'play'
  if (pathname.startsWith('/about')) return 'me'
  if (pathname.startsWith('/projects') || pathname.startsWith('/work')) return 'work'
  return pathname === '/' && workInView ? 'work' : null
}

// Fixed, centered at the top. Publishes its size (--nav-w, --nav-box-h) so the header can reserve the space.
export default function PastryNav() {
  const reducedMotion = useReducedMotion()
  const selected = useSelectedKey()
  const visible = selected !== null

  const nav = useRef(null)
  const pill = useRef(null)
  const boxes = useRef({})
  const [slots, setSlots] = useState(null)

  // Where each pastry's box sits inside the pill; the single plate slides between these.
  useLayoutEffect(() => {
    const measure = () => {
      const p = pill.current.getBoundingClientRect()
      const next = {}
      for (const { key } of items) {
        const r = boxes.current[key].getBoundingClientRect()
        next[key] = { x: r.left - p.left, y: r.top - p.top, w: r.width, h: r.height }
      }
      setSlots(next)
      const root = document.documentElement.style
      root.setProperty('--nav-w', `${nav.current.offsetWidth}px`)
      root.setProperty('--nav-box-h', `${nav.current.offsetHeight}px`)
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(pill.current)
    return () => observer.disconnect()
  }, [])

  // Keep the plate where it was while hidden, and don't slide it in from there when it reappears.
  const lastKey = useRef('work')
  const wasVisible = useRef(visible)
  const slot = slots?.[visible ? selected : lastKey.current]
  const slideX = wasVisible.current && !reducedMotion
  useEffect(() => {
    if (visible) lastKey.current = selected
    wasVisible.current = visible
  })

  return (
    <nav ref={nav} aria-label="Main" className="fixed left-1/2 top-[max(1rem,2.1vw)] z-40 -translate-x-1/2">
      <ClearOut y="-200%" order={2}>
        <ul
          ref={pill}
          className="relative flex items-start gap-[clamp(0.25rem,0.6vw,0.625rem)] rounded-full bg-white px-[clamp(0.75rem,1.1vw,1.25rem)] pb-[clamp(0.25rem,0.35vw,0.4rem)] pt-[clamp(0.3rem,0.45vw,0.5rem)] shadow-[0_4px_9.3px_rgba(0,0,0,0.25)]"
        >
          {slot && (
            <motion.img
              src="/images/nav/plate.png"
              alt=""
              draggable={false}
              className="pointer-events-none absolute left-0 max-w-none select-none"
              style={{ top: slot.y, width: slot.w, height: slot.h }}
              initial={false}
              animate={{ x: slot.x, opacity: visible ? PLATE_OPACITY : 0, scale: visible ? 1 : 0.85 }}
              transition={{
                x: slideX ? slide : instant,
                opacity: reducedMotion ? instant : { duration: 0.25 },
                scale: reducedMotion ? instant : { type: 'spring', stiffness: 380, damping: 20 },
              }}
            />
          )}
          {items.map((item) => {
            const isSelected = item.key === selected
            return (
              <li key={item.key} className="relative">
                <Link
                  to={item.to}
                  aria-label={item.ariaLabel}
                  aria-current={isSelected ? (item.key === 'work' ? 'location' : 'page') : undefined}
                  // Start loading the page (and the Play page's 3D) as soon as it's pointed at.
                  onPointerEnter={() => prefetchRoute(item.to)}
                  onFocus={() => prefetchRoute(item.to)}
                  onTouchStart={() => prefetchRoute(item.to)}
                  className="group flex flex-col items-center rounded-xl outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-terracotta"
                >
                  <span
                    ref={(el) => (boxes.current[item.key] = el)}
                    className="relative block h-(--nav-item-h) w-[calc(var(--nav-item-h)*1.126)]"
                  >
                    <img
                      src={item.src}
                      alt=""
                      draggable={false}
                      className="pointer-events-none absolute left-1/2 w-auto max-w-none -translate-x-1/2 select-none transition-[scale,translate] duration-200 ease-out group-hover:-translate-y-[4%] group-hover:scale-105 group-focus-visible:scale-105 motion-reduce:transition-none"
                      style={{ top: `${item.top}%`, height: `${item.height}%` }}
                    />
                  </span>
                  <span
                    className={`mt-0.5 font-mono text-[clamp(0.6875rem,0.62rem+0.1vw,0.75rem)] lowercase leading-tight ${
                      isSelected ? 'text-ink' : 'text-slate'
                    }`}
                  >
                    {item.label}
                  </span>
                </Link>
              </li>
            )
          })}
        </ul>
      </ClearOut>
    </nav>
  )
}
