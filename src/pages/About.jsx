import PageTransition from '../components/PageTransition.jsx'

export default function About() {
  return (
    <PageTransition>
      <p className="text-label uppercase text-slate mb-4">Who I am</p>
      <h1 className="text-display">About</h1>
      <p className="mt-6 max-w-xl">A short bio will go here.</p>
    </PageTransition>
  )
}
