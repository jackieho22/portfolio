import { Component, Suspense, useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { Environment, useGLTF } from '@react-three/drei'
import * as THREE from 'three'
import { COFFEE } from './coffeeColors.js'
import { MUG_URL, prepareModel } from '../three/mugModel.js'
import { SceneView } from '../three/GlobalCanvas.jsx'

const MODEL_URL = MUG_URL
const TILT = 20 * (Math.PI / 180) // toward the viewer, so the inside of the cup shows
const FOV = 30

class SilentBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    return this.state.failed ? null : this.props.children
  }
}

// The home page mug, tilted toward the viewer, with a coffee disc that rises from the bottom as it fills
// and widens to follow the cup's taper (from the pour prototype). Built once and kept (the warm-up builds
// and compiles it ahead of the Play page; going back reuses it).
const built = new WeakMap()
export function buildPlayMug(scene) {
  if (built.has(scene)) return built.get(scene)
  {
    const prepared = prepareModel(scene)
    if (prepared.error) throw new Error(`mug.glb is missing ${prepared.error.missing.join(' and ')}`)
    const { root, disc } = prepared

    // Plain pour-over surface: reddish brown in the middle, a little lighter toward the rim, a faint darker
    // ring where it meets the cup, and a soft glossy reflection. No crema.
    const S = 512
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = S
    const g = canvas.getContext('2d')
    const grad = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2)
    grad.addColorStop(0, COFFEE.body)
    grad.addColorStop(0.62, COFFEE.body)
    grad.addColorStop(0.9, COFFEE.rim)
    grad.addColorStop(0.965, COFFEE.rim)
    grad.addColorStop(1, COFFEE.deep)
    g.fillStyle = grad
    g.fillRect(0, 0, S, S)
    // Gloss: a soft reflection of the light painted in (a lit, glossy material mirrors the bright studio
    // environment at this viewing angle and washes the coffee out to white).
    const gloss = g.createRadialGradient(S * 0.36, S * 0.3, 0, S * 0.36, S * 0.3, S * 0.3)
    gloss.addColorStop(0, 'rgba(255, 240, 221, 0.38)')
    gloss.addColorStop(0.5, 'rgba(255, 240, 221, 0.12)')
    gloss.addColorStop(1, 'rgba(255, 240, 221, 0)')
    g.fillStyle = gloss
    g.fillRect(0, 0, S, S)
    const surface = new THREE.CanvasTexture(canvas)
    surface.colorSpace = THREE.SRGBColorSpace
    disc.material = new THREE.MeshBasicMaterial({ map: surface, side: THREE.DoubleSide })

    // Measure in the root's own space (the disc is a direct child of root).
    root.updateMatrixWorld(true)
    const toRoot = new THREE.Matrix4().copy(root.matrixWorld).invert()
    let body = null
    root.traverse((o) => {
      if (o.isMesh && o !== disc && (!body || o.geometry.attributes.position.count > body.geometry.attributes.position.count)) body = o
    })
    const discBox = new THREE.Box3().setFromObject(disc, true).applyMatrix4(toRoot)
    const rimCenter = discBox.getCenter(new THREE.Vector3())
    const m = new THREE.Matrix4().multiplyMatrices(toRoot, body.matrixWorld)
    const pos = body.geometry.attributes.position
    const v = new THREE.Vector3()
    let minY = Infinity
    let maxY = -Infinity
    for (let i = 0; i < pos.count; i += 3) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m)
      minY = Math.min(minY, v.y)
      maxY = Math.max(maxY, v.y)
    }
    // Cup radius near the bottom vs near the rim, away from the handle (which points along +X).
    let rBot = 0
    let rTop = 0
    for (let i = 0; i < pos.count; i += 2) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m)
      const dx = v.x - rimCenter.x
      const r = Math.hypot(dx, v.z - rimCenter.z)
      if (Math.abs(dx) > r * 0.35) continue
      const t = (v.y - minY) / (maxY - minY)
      if (t > 0.06 && t < 0.2) rBot = Math.max(rBot, r)
      if (t > 0.7 && t < 0.85) rTop = Math.max(rTop, r)
    }
    const ratio = Math.min(1, Math.max(0.4, rTop ? rBot / rTop : 0.7)) * 0.92
    const topY = rimCenter.y
    const bottomY = minY + (topY - minY) * 0.12
    const origY = disc.position.y
    const discBase = disc.scale.clone()

    const setFill = (L) => {
      disc.visible = L > 0.015
      disc.position.y = origY + (bottomY + (topY - bottomY) * L - topY)
      const s = ratio + (1 - ratio) * L
      disc.scale.set(discBase.x * s, discBase.y, discBase.z * s)
    }
    setFill(0)

    const tilt = new THREE.Group()
    tilt.rotation.x = TILT
    tilt.add(root)
    const mug = {
      tilt,
      root,
      disc,
      setFill,
      rimCenter,
      rimRadius: (discBox.max.x - discBox.min.x) / 2,
    }
    built.set(scene, mug)
    return mug
  }
}
function useMug() {
  const { scene } = useGLTF(MODEL_URL)
  return buildPlayMug(scene)
}

function Mug({ apiRef, onReady }) {
  const mug = useMug()
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)

  // Frame the tilted mug.
  useEffect(() => {
    mug.tilt.updateMatrixWorld(true)
    const box = new THREE.Box3().setFromObject(mug.tilt, true)
    const c = box.getCenter(new THREE.Vector3())
    const sz = box.getSize(new THREE.Vector3())
    const aspect = size.width / size.height
    const half = (Math.max(sz.y, sz.x / aspect) / 2) * 1.08
    const dist = half / Math.tan((FOV / 2) * (Math.PI / 180)) + sz.z / 2
    camera.position.set(c.x, c.y, c.z + dist)
    camera.lookAt(c)
    camera.updateMatrixWorld(true)
    camera.updateProjectionMatrix()
  }, [mug, camera, size.width, size.height])

  // The page reads where the cup's opening, coffee surface and base are (canvas px) and sets the fill.
  useEffect(() => {
    const v = new THREE.Vector3()
    const toPx = (p) => {
      v.copy(p).project(camera)
      return { x: ((v.x + 1) / 2) * size.width, y: ((1 - v.y) / 2) * size.height }
    }
    const world = (local) => mug.root.localToWorld(local.clone())
    // The mug's lowest point on screen (what sits on the table), from its vertices: tilting it changes
    // which point is lowest, so measure rather than guess.
    mug.tilt.updateMatrixWorld(true)
    let baseY = -Infinity
    mug.root.traverse((o) => {
      if (!o.isMesh || o === mug.disc) return
      const pos = o.geometry.attributes.position
      const step = Math.max(1, Math.floor(pos.count / 4000))
      for (let i = 0; i < pos.count; i += step) baseY = Math.max(baseY, toPx(o.localToWorld(v.fromBufferAttribute(pos, i))).y)
    })
    apiRef.current = {
      setFill: mug.setFill,
      measure() {
        mug.tilt.updateMatrixWorld(true)
        const open = toPx(world(mug.rimCenter))
        const edge = toPx(world(mug.rimCenter.clone().add(new THREE.Vector3(mug.rimRadius, 0, 0))))
        const surface = toPx(mug.disc.getWorldPosition(new THREE.Vector3()))
        return { openX: open.x, openY: open.y, rimPx: Math.abs(edge.x - open.x), baseY, surfaceY: surface.y }
      },
    }
    onReady?.()
    return () => {
      apiRef.current = null
    }
  }, [apiRef, mug, camera, size.width, size.height, onReady])

  return <primitive object={mug.tilt} />
}

/** The mug, drawn into the shared canvas over `trackRef`, same lighting as the home page.
 *  `visible` = draw frames. `onReady`: its measurements are available. `onShown`: first frames on screen. */
export default function MugScene({ apiRef, trackRef, visible, onReady, onShown }) {
  return (
    <SceneView track={trackRef} visible={visible} onReady={onShown} camera={{ fov: FOV, near: 0.05, far: 100 }}>
      <ambientLight intensity={0.25} />
      <directionalLight position={[2.5, 4, 3]} intensity={1.1} />
      <SilentBoundary>
        <Suspense fallback={null}>
          <Environment preset="studio" environmentIntensity={0.8} />
        </Suspense>
      </SilentBoundary>
      <Mug apiRef={apiRef} onReady={onReady} />
    </SceneView>
  )
}
