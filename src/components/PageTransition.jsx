import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router'
import { motion } from 'motion/react'

export default function PageTransition({ children, className = 'page-container py-12 md:py-20' }) {
  const { hash } = useLocation()
  // Every page opens at the top (links, the pastry nav, back/forward), unless the URL targets a #section.
  // Runs as the new page mounts, after the old page (and its Lenis/snap) has unmounted. A page's own
  // effects (e.g. Home opening at a project card) run after this, so they still win.
  useLayoutEffect(() => {
    if (!hash) window.scrollTo(0, 0) // braces: newer browsers return a Promise, which React would treat as a cleanup
  }, [])
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -16 }}
      transition={{ duration: 0.35, ease: 'easeOut' }}
      className={className}
    >
      {children}
    </motion.div>
  )
}
