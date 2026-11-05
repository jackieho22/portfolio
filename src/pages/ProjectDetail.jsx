import { useParams } from 'react-router'
import PageTransition from '../components/PageTransition.jsx'

export default function ProjectDetail() {
  const { slug } = useParams()

  return (
    <PageTransition>
      <p className="text-label uppercase text-slate mb-4">Project · {slug}</p>
      <h1 className="text-display">Project Detail</h1>
      <p className="mt-6 max-w-xl">Case study content will go here.</p>
    </PageTransition>
  )
}
