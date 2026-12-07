// The app's side of the intro. The intro itself is public/intro.js, a plain script that index.html runs
// before the app bundle (so the swirl starts right away); it exposes window.__introApi.
import { useEffect, useState } from 'react'

/** Runs `cb` once the intro has finished revealing the page (right away if there's no intro). */
export function onIntroDone(cb) {
  if (!document.documentElement.classList.contains('intro')) {
    cb()
    return () => {}
  }
  window.addEventListener('intro-done', cb, { once: true })
  return () => window.removeEventListener('intro-done', cb)
}

/** True once the intro has finished (or straight away if there's none). */
export function useIntroDone() {
  const [done, setDone] = useState(() => !document.documentElement.classList.contains('intro'))
  useEffect(() => onIntroDone(() => setDone(true)), [])
  return done
}

/** Plays the intro again (for the header's "jackie ho" link); call it before navigating to the home page. */
export function replayIntro() {
  return window.__introApi?.replay() ?? false
}
