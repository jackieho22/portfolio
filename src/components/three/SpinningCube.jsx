import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'

// Temporary sanity check for the 3D setup. Remove once LatteMug is real.
export default function SpinningCube() {
  const mesh = useRef()

  useFrame((_, delta) => {
    mesh.current.rotation.x += delta * 0.5
    mesh.current.rotation.y += delta * 0.8
  })

  return (
    <mesh ref={mesh}>
      <boxGeometry args={[1.5, 1.5, 1.5]} />
      <meshStandardMaterial color="#C16B43" />
    </mesh>
  )
}
