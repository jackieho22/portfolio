import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { ClearOut } from './FocusMode.jsx'
import PastryNav from './PastryNav.jsx'
import { replayIntro } from '../intro/intro.js'

export default function Nav() {
  const header = useRef(null)

  // Publish the header's height so pages can fill the rest of the viewport (see Home's first screen).
  useEffect(() => {
    const el = header.current
    const observer = new ResizeObserver(() => {
      document.documentElement.style.setProperty('--header-h', `${el.offsetHeight}px`)
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <header ref={header} className="font-display text-lead text-ink">
      <div className="page-container grid grid-cols-[1fr_auto_1fr] items-start gap-4 pt-[max(1rem,2.1vw)]">
        {/* Holds the name's place; the name itself is fixed (below) so it stays on screen while scrolling. */}
        <span aria-hidden="true" className="invisible justify-self-start">
          jackie ho
        </span>
        {/* Holds the pastry nav's place; the nav itself is fixed so it stays on screen while scrolling. */}
        <div aria-hidden="true" className="h-(--nav-box-h) w-(--nav-w)" />
        <ClearOut as="p" className="text-right" x="50vw" order={1}>
          ui/ux designer
          <br />
          <em>san jose, ca</em>
        </ClearOut>
      </div>
      {/* Fixed at the header's top-left, so it stays put wherever you scroll. ClearOut sits inside the
          fixed box (a transformed ancestor would break position: fixed). */}
      <div className="fixed left-[max(1rem,4.86vw)] top-[max(1rem,2.1vw)] z-40">
        <ClearOut x="-50vw" order={0}>
          {/* Each click is a new navigation (new location key), so Home glides back to the top even
              when it's already the current page. */}
          <Link
            to="/"
            state={{ toTop: true }}
            className="text-ink"
            aria-label="jackie ho, back to the top of the home page"
            // The intro plays again, then the home page is revealed from the top. (Not for new-tab clicks.)
            onClick={(e) => !(e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) && replayIntro()}
          >
            jackie ho
          </Link>
        </ClearOut>
      </div>
      <PastryNav />
    </header>
  )
}
