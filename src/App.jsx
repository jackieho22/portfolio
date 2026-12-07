import { Routes, Route, useLocation } from 'react-router'
import { AnimatePresence } from 'motion/react'
import Nav from './components/Nav.jsx'
import Footer from './components/Footer.jsx'
import { FocusModeProvider } from './components/FocusMode.jsx'
import { NavSelectionProvider } from './components/NavSelection.jsx'
import Home from './pages/Home.jsx'
import Play from './pages/Play.jsx'
import About from './pages/About.jsx'
import ProjectDetail from './pages/ProjectDetail.jsx'
import CaseStudy from './pages/CaseStudy.jsx'

export default function App() {
  const location = useLocation()

  // overflow-x: clip keeps content sliding off the sides (drawing mode) from adding a horizontal
  // scrollbar. clip, unlike hidden, doesn't create a scroll container.
  return (
    <NavSelectionProvider>
      <FocusModeProvider>
        <div className="min-h-screen flex flex-col overflow-x-clip">
          <Nav />
          <main className="flex-1">
            <AnimatePresence mode="wait">
              <Routes location={location} key={location.pathname}>
                <Route path="/" element={<Home />} />
                <Route path="/play" element={<Play />} />
                <Route path="/about" element={<About />} />
                <Route path="/projects/:slug" element={<ProjectDetail />} />
                <Route path="/work/:slug" element={<CaseStudy />} />
              </Routes>
            </AnimatePresence>
          </main>
          <Footer />
        </div>
      </FocusModeProvider>
    </NavSelectionProvider>
  )
}
