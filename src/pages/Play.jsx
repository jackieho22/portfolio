import PageTransition from '../components/PageTransition.jsx'

export default function Play() {
  return (
    <PageTransition>
      <p className="text-label uppercase text-slate mb-4">Interactive</p>
      <h1 className="text-display">Play</h1>
      <p className="mt-6 max-w-xl">The pour experience will live here.</p>
    </PageTransition>
  )
}
