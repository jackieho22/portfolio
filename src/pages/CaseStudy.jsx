import { Link, useParams } from 'react-router'
import PageTransition from '../components/PageTransition.jsx'
import { getProject } from '../data/projects.js'
import FitCheckCaseStudy from './case-studies/FitCheckCaseStudy.jsx'
import MoonwakeCaseStudy from './case-studies/MoonwakeCaseStudy.jsx'

const PAGES = { fitcheck: FitCheckCaseStudy, moonwake: MoonwakeCaseStudy }

// Case study pages: /work/:slug. Projects without a written case study get a placeholder.
export default function CaseStudy() {
  const { slug } = useParams()
  const project = getProject(slug)

  const Page = PAGES[slug]
  if (project && Page) return <Page project={project} />

  if (!project) {
    return (
      <PageTransition>
        <h1 className="text-h1">Nothing brewing here yet.</h1>
        <Link to="/#work" className="mt-6 inline-block">
          ← back to work
        </Link>
      </PageTransition>
    )
  }

  return (
    <PageTransition className="page-container pb-20 pt-[calc(var(--nav-box-h)+3rem)]">
      <p className="text-label uppercase text-slate">Case study</p>
      <h1 className="mt-4 flex items-center gap-4 text-display">
        <img src={project.logo.src} alt="" className="h-[0.7em] w-auto" />
        {project.title}
      </h1>
      <p className="mt-6 max-w-3xl font-display text-title">{project.description}</p>
      <p className="mt-10 text-slate">The full case study is on its way.</p>
      <Link to="/#work" className="mt-6 inline-block">
        ← back to work
      </Link>
    </PageTransition>
  )
}
