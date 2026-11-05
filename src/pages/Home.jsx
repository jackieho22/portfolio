import { Link } from 'react-router'
import { Canvas } from '@react-three/fiber'
import { OrbitControls } from '@react-three/drei'
import PageTransition from '../components/PageTransition.jsx'
import SpinningCube from '../components/three/SpinningCube.jsx'

export default function Home() {
  return (
    <PageTransition>
      <p className="text-label uppercase text-slate mb-4">Coffee-shop portfolio</p>
      <h1 className="text-display">Home</h1>
      <p className="mt-6 max-w-xl">
        Placeholder body copy in Fragment Mono. The cube below confirms React Three Fiber is working.
      </p>
      <Link to="/play" className="btn mt-8">See the play page</Link>

      <div className="mt-12 h-80 md:h-[28rem] bg-navy">
        <Canvas camera={{ position: [0, 0, 4] }}>
          <ambientLight intensity={0.6} />
          <directionalLight position={[3, 3, 3]} intensity={1.2} />
          <SpinningCube />
          <OrbitControls enableZoom={false} />
        </Canvas>
      </div>
    </PageTransition>
  )
}
