import { Routes, Route, useLocation } from 'react-router'
import { AnimatePresence } from 'motion/react'
import Nav from './components/Nav.jsx'
import Footer from './components/Footer.jsx'
import Home from './pages/Home.jsx'
import Play from './pages/Play.jsx'
import About from './pages/About.jsx'
import ProjectDetail from './pages/ProjectDetail.jsx'

export default function App() {
  const location = useLocation()

  return (
    <div className="min-h-screen flex flex-col">
      <Nav />
      <main className="flex-1">
        <AnimatePresence mode="wait">
          <Routes location={location} key={location.pathname}>
            <Route path="/" element={<Home />} />
            <Route path="/play" element={<Play />} />
            <Route path="/about" element={<About />} />
            <Route path="/projects/:slug" element={<ProjectDetail />} />
          </Routes>
        </AnimatePresence>
      </main>
      <Footer />
    </div>
  )
}
