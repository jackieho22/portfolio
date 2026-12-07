import { lazy, Suspense } from 'react'
import { Routes, Route, useLocation } from 'react-router'
import { AnimatePresence } from 'motion/react'
import Nav from './components/Nav.jsx'
import Footer from './components/Footer.jsx'
import { FocusModeProvider } from './components/FocusMode.jsx'
import { NavSelectionProvider } from './components/NavSelection.jsx'
import { GlobalCanvasProvider } from './components/three/GlobalCanvas.jsx'
import WarmUp from './components/three/WarmUp.jsx'
import Home from './pages/Home.jsx'
import ProjectDetail from './pages/ProjectDetail.jsx'
import { pages } from './routes.js'

// The other pages load on demand (prefetched when a link to them is hovered; see routes.js).
const Play = lazy(pages.play)
const About = lazy(pages.about)
const CaseStudy = lazy(pages.caseStudy)

export default function App() {
  const location = useLocation()

  // overflow-x: clip keeps content sliding off the sides (drawing mode) from adding a horizontal
  // scrollbar. clip, unlike hidden, doesn't create a scroll container.
  return (
    <NavSelectionProvider>
      <FocusModeProvider>
        {/* One WebGL canvas for the whole site, behind the page; pages draw their 3D into it. */}
        <GlobalCanvasProvider>
        <WarmUp />
        <div className="min-h-screen flex flex-col overflow-x-clip">
          <Nav />
          <main className="flex-1">
            <AnimatePresence mode="wait">
              <Suspense key={location.pathname} fallback={null}>
              <Routes location={location}>
                <Route path="/" element={<Home />} />
                <Route path="/play" element={<Play />} />
                <Route path="/about" element={<About />} />
                <Route path="/projects/:slug" element={<ProjectDetail />} />
                <Route path="/work/:slug" element={<CaseStudy />} />
              </Routes>
              </Suspense>
            </AnimatePresence>
          </main>
          <Footer />
        </div>
        </GlobalCanvasProvider>
      </FocusModeProvider>
    </NavSelectionProvider>
  )
}
