// Page code, loaded on demand. prefetchRoute() starts loading a page's code (and, for the Play page, its 3D)
// as soon as someone hovers or focuses a link to it, so it's usually ready before the click.
import { PREFETCH_PLAY } from './components/three/WarmUp.jsx'

export const pages = {
  play: () => import('./pages/Play.jsx'),
  about: () => import('./pages/About.jsx'),
  caseStudy: () => import('./pages/CaseStudy.jsx'),
}

const done = new Set()
export function prefetchRoute(to) {
  const path = typeof to === 'string' ? to : to?.pathname
  const key = path === '/play' ? 'play' : path === '/about' ? 'about' : path?.startsWith('/work/') ? 'caseStudy' : null
  if (!key || done.has(key)) return
  done.add(key)
  pages[key]().catch(() => done.delete(key))
  if (key === 'play') window.dispatchEvent(new Event(PREFETCH_PLAY))
}
