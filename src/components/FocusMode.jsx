import { createContext, useContext, useState } from 'react'
import { motion, useReducedMotion } from 'motion/react'

// "Pour your art" focus mode: while drawing, every other element clears off the table.
// All the timings for the transition live here so they can be tuned together.
export const FOCUS = {
  clearDuration: 0.8, // each element sliding out / back in (s)
  ease: [0.65, 0, 0.35, 1], // easeInOutCubic
  stagger: 0.05, // between elements (s); reversed on the way back
  lastOrder: 8, // highest `order` used below (footer)
  mugDuration: 1.2, // the mug tilting/moving/growing into the drawing view and back (s), same `ease`
  toolbarFadeIn: 0.35, // toolbar + hint fade in after the mug has arrived (s)
  toolbarFadeOut: 0.25, // toolbar fades out before everything reverses (s)
  reducedFade: 0.25, // prefers-reduced-motion crossfade (s)
}
// When the page has fully settled back after leaving drawing mode (ms): the later of the mug's return
// and the last element's delayed slide.
export const FOCUS_RETURN_MS =
  Math.max(FOCUS.mugDuration, FOCUS.lastOrder * FOCUS.stagger + FOCUS.clearDuration) * 1000

const FocusModeContext = createContext({ drawing: false, setDrawing: () => {} })

export function FocusModeProvider({ children }) {
  const [drawing, setDrawing] = useState(false)
  return <FocusModeContext.Provider value={{ drawing, setDrawing }}>{children}</FocusModeContext.Provider>
}

export const useFocusMode = () => useContext(FocusModeContext)

// Wraps a piece of the page that leaves during focus mode. `x`/`y` say where it goes (e.g. '-70vw'
// toward the left edge); omit both to just fade. `order` sets its place in the stagger (0 leaves first,
// returns last). Hidden content is also aria-hidden and inert.
export function ClearOut({ as = 'div', x = 0, y = 0, order, className, children }) {
  const { drawing } = useFocusMode()
  const reducedMotion = useReducedMotion()
  const Tag = motion[as]
  const delay = (drawing ? order : FOCUS.lastOrder - order) * FOCUS.stagger

  return (
    <Tag
      className={className}
      initial={false}
      animate={
        drawing
          ? { x: reducedMotion ? 0 : x, y: reducedMotion ? 0 : y, opacity: 0 }
          : { x: 0, y: 0, opacity: 1 }
      }
      transition={
        reducedMotion ? { duration: FOCUS.reducedFade } : { duration: FOCUS.clearDuration, ease: FOCUS.ease, delay }
      }
      aria-hidden={drawing || undefined}
      inert={drawing || undefined}
    >
      {children}
    </Tag>
  )
}
