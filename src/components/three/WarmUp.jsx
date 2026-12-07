// Gets the Play page's 3D ready ahead of time, in the shared canvas: loads the carafe and mug models, builds
// them (the Play page reuses these exact objects) and compiles their shaders / uploads their textures off
// screen. It waits until the intro is over and the browser is idle, so it never competes with the first
// screen, or starts straight away when someone heads for the Play page (hovering its nav item).

import { Suspense, useEffect, useState } from 'react'
import { useGLTF } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import * as THREE from 'three'
import { useIntroDone } from '../../intro/intro.js'
import { CARAFE_URL, buildCarafe, studioEnvironment } from '../play/CarafeScene.jsx'
import { buildPlayMug } from '../play/MugScene.jsx'
import { MUG_URL } from './mugModel.js'
import { InCanvas } from './GlobalCanvas.jsx'

export const PREFETCH_PLAY = 'prefetch:play'

export default function WarmUp() {
  const introDone = useIntroDone()
  const [go, setGo] = useState(false)
  useEffect(() => {
    const start = () => setGo(true)
    window.addEventListener(PREFETCH_PLAY, start, { once: true })
    let idle = 0
    if (introDone) {
      // after the first screen has settled
      const ric = window.requestIdleCallback ?? ((cb) => setTimeout(cb, 1200))
      idle = ric(start, { timeout: 4000 })
    }
    return () => {
      window.removeEventListener(PREFETCH_PLAY, start)
      ;(window.cancelIdleCallback ?? clearTimeout)(idle)
    }
  }, [introDone])
  if (!go) return null
  return (
    <InCanvas>
      <Suspense fallback={null}>
        <WarmPlay />
      </Suspense>
    </InCanvas>
  )
}

function WarmPlay() {
  const gl = useThree((s) => s.gl)
  const carafe = useGLTF(CARAFE_URL).scene
  const mug = useGLTF(MUG_URL).scene
  useEffect(() => {
    // Same lights and environment type as the Play page's views, so the compiled programs match.
    const scene = new THREE.Scene()
    scene.environment = studioEnvironment(gl)
    scene.add(new THREE.AmbientLight(0xffffff, 0.25), new THREE.DirectionalLight(0xffffff, 1.1))
    const camera = new THREE.PerspectiveCamera(30, 1, 0.05, 100)
    camera.position.set(0, 0, 8)
    const objects = [buildCarafe(carafe).pivot, buildPlayMug(mug).tilt]
    const parents = objects.map((o) => o.parent)
    for (const o of objects) if (!o.parent) scene.add(o)
    scene.traverse((o) => {
      for (const m of [o.material].flat()) for (const key of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (m?.[key]) gl.initTexture(m[key])
    })
    let cancelled = false
    const compiled = gl.compileAsync ? gl.compileAsync(scene, camera) : Promise.resolve(gl.compile(scene, camera))
    compiled
      .catch(() => {})
      .then(() => {
        if (cancelled) return
        // Hand the objects back (the Play page adds them to its own scenes).
        objects.forEach((o, i) => o.parent === scene && (parents[i] ? parents[i].add(o) : scene.remove(o)))
      })
    return () => {
      cancelled = true
    }
  }, [gl, carafe, mug])
  return null
}
