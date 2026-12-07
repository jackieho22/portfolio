import { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useFrame, useThree } from '@react-three/fiber'
import { ContactShadows, Environment, Html, useGLTF } from '@react-three/drei'
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useSpring } from 'motion/react'
import * as THREE from 'three'
import { FOCUS } from '../FocusMode.jsx'
import { SURFACE_SIZE, createMilkPainter, loadSquarePhoto, paintCrema } from './latteSurface.js'
import { createLatteFluid, createPourController } from './latteFluid.js'
import MilkStream from './MilkStream.jsx'
import { CAM_DISTANCE, FOV, HOVER_TILT, MUG_URL, mugPose, prepareModel } from './mugModel.js'
import { SceneView, useGlobalCanvas } from './GlobalCanvas.jsx'

const MODEL_URL = MUG_URL
const PHOTO_URL = '/images/latte-art1.JPG' // exact case: production hosts are case-sensitive
// Just the coffee, inside the cup's rim: center (fractions of width/height) and side (fraction of width).
// Measured on latte-art1.JPG; re-measure if the photo changes.
const PHOTO_CROP = { cx: 0.5025, cy: 0.511, size: 0.615 }

// Cursor follow: the cursor's offset from the mug's on-screen center, normalized by the mug's on-screen
// half-size and clamped to -1..1, maps to these maximum angles (x = up/down, y = left/right).
const deg = THREE.MathUtils.degToRad
const FOLLOW_IDLE = { x: deg(4), y: deg(6) }
const FOLLOW_HOVER = { x: deg(6), y: deg(10) } // a bit more, on top of the hover tilt
// Damping rates for THREE.MathUtils.damp (1/s; lower = softer and slower to arrive).
const FOLLOW_DAMP = 3.5 // slow and floaty
const TILT_DAMP = 6 // hover tilt + lift
const TILT_DAMP_REDUCED = 14 // reduced motion: the tilt still eases, just quickly
const FALLBACK_BRUSH = 26 // stamp-brush radius (px on the 1024 canvas) when the fluid isn't available
const SHADOW_OPACITY = 0.4

const { damp } = THREE.MathUtils

// Kept for the whole visit, so coming back to the home page doesn't rebuild or reload anything:
// the prepared model, the drawing surface, the latte photo texture and the GPU fluid.
const preparedModels = new WeakMap()
const getModel = (scene) => {
  if (!preparedModels.has(scene)) preparedModels.set(scene, prepareModel(scene))
  return preparedModels.get(scene)
}
let surfaceCache = null
function getSurface() {
  if (surfaceCache) return surfaceCache
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SURFACE_SIZE
  paintCrema(canvas.getContext('2d'))
  const texture = new THREE.CanvasTexture(canvas)
  texture.colorSpace = THREE.SRGBColorSpace
  surfaceCache = { canvas, texture, painter: createMilkPainter(canvas) }
  return surfaceCache
}
let photoPromise = null
function getPhotoTexture() {
  photoPromise ??= loadSquarePhoto(PHOTO_URL, { crop: PHOTO_CROP }).then((canvas) => {
    const texture = new THREE.CanvasTexture(canvas)
    texture.colorSpace = THREE.SRGBColorSpace
    return texture
  })
  return photoPromise
}
const fluids = new WeakMap() // per renderer; null = no half-float render targets (stamp brush instead)
function getFluid(gl, surface) {
  if (!fluids.has(gl)) fluids.set(gl, createLatteFluid(gl, { cremaTexture: surface.texture, mobile: isSmallDevice() }))
  return fluids.get(gl)
}

class SilentBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  componentDidCatch(error) {
    console.error(error)
  }
  render() {
    return this.state.failed ? (this.props.fallback ?? null) : this.props.children
  }
}

function Notice({ children }) {
  return (
    <Html center>
      <div className="w-[min(85vw,26rem)] rounded-xl bg-white p-4 font-mono text-label text-ink ring-1 ring-terracotta">
        {children}
      </div>
    </Html>
  )
}

// Advances Lenis inside the 3D frame, before the mug is placed, so the mug and the page scroll in the
// same frame (otherwise the mug would trail the text by a frame while scrolling).
function ScrollTick({ scrollRef }) {
  useFrame(() => scrollRef?.current?.raf(performance.now()), -1)
  return null
}

// Places the mug every frame from the transition progress (see mugPose): lined up with the headline
// placeholder at 0, top-down drawing view at 1. The shadow fades out as the mug lifts away.
function MugRig({ model, progress, slotRef, children, shadowRef, screenRect }) {
  const outer = useRef()
  const tilt = useRef()
  const offset = useRef()
  const { rest } = model
  const corner = useMemo(() => new THREE.Vector3(), [])

  useFrame((state) => {
    const el = slotRef.current
    if (!el || !outer.current) return
    const p = progress.get()
    const pose = mugPose(rest, p, el.getBoundingClientRect(), state.size.width, state.size.height, window.innerHeight)
    outer.current.position.copy(pose.position)
    outer.current.scale.setScalar(pose.scale)
    outer.current.rotation.copy(pose.rotation)
    tilt.current.rotation.x = pose.tilt

    // The mug's resting box on screen (client px — the canvas is fixed at the viewport's top-left),
    // for the cursor follow. Measured before hover/follow motion, so it doesn't chase itself.
    outer.current.updateMatrixWorld(true)
    const { boxCenter: c, boxSize: s } = rest
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (let i = 0; i < 8; i++) {
      corner
        .set(c.x + (i & 1 ? 0.5 : -0.5) * s.x, c.y + (i & 2 ? 0.5 : -0.5) * s.y, c.z + (i & 4 ? 0.5 : -0.5) * s.z)
        .applyMatrix4(offset.current.matrixWorld)
        .project(state.camera)
      const x = ((corner.x + 1) / 2) * state.size.width
      const y = ((1 - corner.y) / 2) * state.size.height
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y)
    }
    screenRect.current = { cx: (minX + maxX) / 2, cy: (minY + maxY) / 2, hw: (maxX - minX) / 2, hh: (maxY - minY) / 2 }

    const shadowMaterial = shadowRef.current?.getObjectByProperty('isMesh', true)?.material
    if (shadowMaterial) shadowMaterial.opacity = SHADOW_OPACITY * Math.max(0, 1 - p * 2.5)
  })

  return (
    <group ref={outer}>
      <group ref={tilt}>
        <group ref={offset} position={[-rest.discCenter.x, -rest.discCenter.y, -rest.discCenter.z]}>
          {children}
        </group>
      </group>
    </group>
  )
}

// Hover tilt and cursor follow, each in its own group so they combine instead of overwriting:
//   hoverGroup  - hover tilt toward the viewer (+ the small lift that keeps the base off the floor)
//   followGroup - small rotation toward the cursor
//   model       - no rotation code
// Both only while idle; when the drawing transition starts (or while drawing) they ease back to 0,
// so the aerial view stays steady and there's no jump from wherever they were.
function MugMotion({ model, interactive, tilt, reducedMotion, pointer, screenRect, photoTexture, drawTexture, showDrawing }) {
  const hoverGroup = useRef()
  const followGroup = useRef()
  const { rest, disc } = model

  useEffect(() => {
    disc.material.map = showDrawing || !photoTexture ? drawTexture : photoTexture
    disc.material.needsUpdate = true
  }, [disc, showDrawing, photoTexture, drawTexture])

  // Tell the intro (public/intro.js) the mug is ready to be seen: its shaders compiled and the latte photo
  // uploaded to the GPU up front, then a couple of frames drawn. That one-off work then happens under the
  // still crema instead of in the middle of the swirl.
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const camera = useThree((s) => s.camera)
  useEffect(() => {
    if (!photoTexture || window.__mugReady) return
    let cancelled = false
    let id = 0
    gl.initTexture(photoTexture)
    const compiled = gl.compileAsync ? gl.compileAsync(scene, camera) : Promise.resolve(gl.compile(scene, camera))
    compiled
      .catch(() => {})
      .then(() => {
        if (cancelled) return
        id = requestAnimationFrame(() => {
          id = requestAnimationFrame(() => {
            window.__mugReady = true
            window.dispatchEvent(new Event('mug-ready'))
          })
        })
      })
    return () => {
      cancelled = true
      cancelAnimationFrame(id)
    }
  }, [photoTexture, gl, scene, camera])

  useFrame((_, rawDelta) => {
    const delta = Math.min(rawDelta, 0.1)
    const hovered = interactive && tilt

    // Hover tilt: toward the viewer when hovered, 0 otherwise.
    const h = hoverGroup.current
    const kTilt = reducedMotion ? TILT_DAMP_REDUCED : TILT_DAMP
    h.rotation.x = damp(h.rotation.x, hovered ? HOVER_TILT : 0, kTilt, delta)
    h.position.y = damp(h.position.y, hovered ? rest.lift : 0, kTilt, delta)

    // Cursor follow: off for reduced motion, during the transition / drawing, and when the cursor has
    // left the window (eases back to straight-on).
    let fx = 0
    let fy = 0
    const p = pointer.current
    const r = screenRect.current
    if (interactive && !reducedMotion && p.inside && r && r.hw > 0 && r.hh > 0) {
      const clamp = (v) => Math.max(-1, Math.min(1, v))
      const nx = clamp((p.clientX - r.cx) / r.hw) // -1 (left) .. 1 (right)
      const ny = clamp((p.clientY - r.cy) / r.hh) // -1 (above) .. 1 (below)
      const amp = hovered ? FOLLOW_HOVER : FOLLOW_IDLE
      fx = ny * amp.x // cursor below: tip the top toward it; above: lean back
      fy = nx * amp.y // turn toward the cursor's side
    }
    const f = followGroup.current
    f.rotation.x = damp(f.rotation.x, fx, FOLLOW_DAMP, delta)
    f.rotation.y = damp(f.rotation.y, fy, FOLLOW_DAMP, delta)
  })

  return (
    <group ref={hoverGroup}>
      <group ref={followGroup}>
        <primitive object={model.root} />
      </group>
    </group>
  )
}

// Invisible box a bit larger than the mug (and its lifted pose), so hover doesn't flicker at the edges.
// It sits outside the hover-tilt group so it never shifts under the cursor.
function HitArea({ rest, onHoverChange, onActivate }) {
  const { boxCenter, boxSize, lift } = rest
  return (
    <mesh
      position={[boxCenter.x, boxCenter.y + lift / 2, boxCenter.z]}
      onPointerOver={(e) => {
        if (e.nativeEvent.pointerType === 'touch') return
        e.stopPropagation()
        onHoverChange(true)
      }}
      onPointerOut={() => onHoverChange(false)}
      onClick={(e) => {
        e.stopPropagation()
        onActivate()
      }}
    >
      <boxGeometry args={[boxSize.x * 1.15, (boxSize.y + lift) * 1.2, boxSize.z * 1.3]} />
      <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
    </mesh>
  )
}

// The canvas ignores pointer events (the page sits on top), so drawing listens on the window and
// raycasts against the coffee disc itself. The toolbar's own controls are left alone.
//   fluid: press and hold pours (see latteFluid.js); the sim steps every frame while drawing.
//   no fluid (no half-float render targets): the original stamp brush on the 2D canvas.
function SurfacePainter({ enabled, disc, surface, fluid, dirtyRef, streamRef, onStroke }) {
  const gl = useThree((s) => s.gl)
  const camera = useThree((s) => s.camera)
  const { painter, texture } = surface
  const pour = useMemo(() => createPourController(), [])

  // Pouring: press, hold, move. Hold Shift (or use two fingers) to cut instead: no milk, the tip is dragged
  // through the surface. Switching works mid-gesture.
  useEffect(() => {
    if (!enabled) return
    const el = gl.domElement
    const raycaster = new THREE.Raycaster()
    const ndc = new THREE.Vector2()
    let primary = null // pointer id doing the pour
    const touches = new Map() // touch pointer id → [x, y]
    let shift = false
    const twoFingers = () => touches.size >= 2
    const updateCut = () => pour.setCut(shift || twoFingers())

    const hitUV = (e) => {
      const rect = el.getBoundingClientRect()
      ndc.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(ndc, camera)
      const uv = raycaster.intersectObject(disc, false)[0]?.uv
      return uv ? [uv.x, uv.y] : null
    }
    // Which way is "down the screen" on the coffee (unit UV vector), and screen px per UV there.
    const frameAt = (e) => {
      const below = hitUV({ clientX: e.clientX, clientY: e.clientY + 24 })
      const above = hitUV({ clientX: e.clientX, clientY: e.clientY - 24 })
      const here = hitUV(e)
      const [p, q] = below && here ? [here, below] : above && here ? [above, here] : [null, null]
      if (!p) return {}
      const d = [q[0] - p[0], q[1] - p[1]]
      const len = Math.hypot(d[0], d[1]) || 1
      return { down: [d[0] / len, d[1] / len], pxPerUv: 24 / len }
    }
    // Where the pour (or cut) is: the pointer, or the midpoint of two fingers.
    const point = (e) => {
      if (!twoFingers()) return { clientX: e.clientX, clientY: e.clientY }
      const [p, q] = [...touches.values()]
      return { clientX: (p[0] + q[0]) / 2, clientY: (p[1] + q[1]) / 2 }
    }
    // CanvasTexture is flipY, so canvas y = 1 - v.
    const toCanvas = (uv) => [uv[0] * SURFACE_SIZE, (1 - uv[1]) * SURFACE_SIZE]

    const onDown = (e) => {
      if (e.target.closest?.('[data-scroll-ok]')) return // toolbar / note
      if (e.pointerType === 'touch') touches.set(e.pointerId, [e.clientX, e.clientY])
      if (primary !== null) {
        updateCut() // a second finger while pouring = cut
        return
      }
      if (e.pointerType === 'mouse' && e.button !== 0) return
      primary = e.pointerId
      shift = e.shiftKey
      const uv = hitUV(e)
      if (fluid) {
        pour.press(uv, [e.clientX, e.clientY], { ...frameAt(e), cut: shift })
      } else if (uv) {
        painter.begin(...toCanvas(uv), e.timeStamp, FALLBACK_BRUSH)
        dirtyRef.current = true
      }
      if (uv) onStroke?.()
    }
    const onMove = (e) => {
      if (e.pointerType === 'touch' && touches.has(e.pointerId)) touches.set(e.pointerId, [e.clientX, e.clientY])
      if (primary === null || (e.pointerId !== primary && !(twoFingers() && touches.has(e.pointerId)))) return
      if (fluid) {
        if (e.shiftKey !== shift) {
          shift = e.shiftKey
          updateCut()
        }
        const at = point(e)
        pour.move(hitUV(at), [at.clientX, at.clientY])
        return
      }
      if (e.pointerId !== primary) return
      const events = e.getCoalescedEvents?.() ?? []
      for (const ev of events.length ? events : [e]) {
        const uv = hitUV(ev)
        if (!uv) {
          painter.end() // left the coffee: don't bridge the gap when re-entering
          continue
        }
        painter.move(...toCanvas(uv), ev.timeStamp, FALLBACK_BRUSH)
      }
      dirtyRef.current = true
    }
    const onUp = (e) => {
      touches.delete(e.pointerId)
      if (e.pointerId !== primary) {
        updateCut()
        return
      }
      // The pouring finger lifted while another stays down: carry on with that one.
      const rest = [...touches.keys()]
      if (rest.length && fluid) {
        primary = rest[0]
        updateCut()
        return
      }
      primary = null
      if (fluid) pour.release()
      else painter.end()
    }
    const onKey = (e) => {
      if (e.key !== 'Shift') return
      shift = e.type === 'keydown'
      updateCut()
    }

    window.addEventListener('pointerdown', onDown)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    window.addEventListener('keydown', onKey)
    window.addEventListener('keyup', onKey)
    return () => {
      painter.end()
      pour.release()
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('keyup', onKey)
    }
  }, [enabled, gl, camera, disc, painter, fluid, pour, dirtyRef, onStroke])

  useFrame((_, delta) => {
    if (fluid) {
      // Paused outside drawing mode (it still draws its first frame, so the cup isn't blank).
      if (!enabled && !fluid.needsDisplay) return
      const { pour: p, stream } = pour.update(delta)
      streamRef.current = enabled ? stream : null
      fluid.step(delta, enabled ? p : null)
      return
    }
    if (enabled && painter.hold(performance.now(), FALLBACK_BRUSH)) dirtyRef.current = true
    if (dirtyRef.current) {
      texture.needsUpdate = true
      dirtyRef.current = false
    }
  })

  return null
}

const isSmallDevice = () =>
  window.matchMedia('(pointer: coarse)').matches || Math.min(window.screen.width, window.screen.height) < 700

function MugScene({ slotRef, progress, interactive, painting, showDrawing, tilt, reducedMotion, pointer, photoTexture, surface, fluidRef, streamRef, dirtyRef, onHoverChange, onActivate, onStroke }) {
  const { scene } = useGLTF(MODEL_URL)
  const model = getModel(scene)
  const gl = useThree((s) => s.gl)
  // GPU latte fluid; null when half-float render targets aren't supported (stamp brush instead).
  const fluid = getFluid(gl, surface)
  useEffect(() => {
    fluidRef.current = fluid
    return () => {
      fluidRef.current = null
    }
  }, [fluid, fluidRef])
  const shadow = useRef()
  const screenRect = useRef(null) // mug's resting box on screen, written by MugRig each frame

  useEffect(() => {
    if (model.error) {
      console.error(`mug.glb is missing ${model.error.missing.join(' and ')}. Objects found:`, model.error.names)
    } else if (model.handleAngle === null) {
      console.warn('Could not detect the mug handle; leaving the mug unrotated.')
    }
  }, [model])

  if (model.error) {
    return (
      <Notice>
        <p>Couldn&apos;t find {model.error.missing.join(' and ')} in mug.glb. Objects found:</p>
        <ul className="mt-2 list-disc pl-5">
          {model.error.names.map((name) => <li key={name}>{name}</li>)}
        </ul>
      </Notice>
    )
  }

  const { rest } = model
  return (
    <>
      <MugRig model={model} progress={progress} slotRef={slotRef} shadowRef={shadow} screenRect={screenRect}>
        <MugMotion
          model={model}
          interactive={interactive}
          tilt={tilt}
          reducedMotion={reducedMotion}
          pointer={pointer}
          screenRect={screenRect}
          photoTexture={photoTexture}
          drawTexture={fluid ? fluid.texture : surface.texture}
          showDrawing={showDrawing}
        />
        <ContactShadows
          ref={shadow}
          position={[0, rest.bottomY - 0.002, 0]}
          scale={rest.width * 1.8}
          blur={2.6}
          far={rest.height * 1.5}
          opacity={SHADOW_OPACITY}
          resolution={512}
          color="#0F1820"
        />
        {interactive && <HitArea rest={rest} onHoverChange={onHoverChange} onActivate={onActivate} />}
      </MugRig>
      <SurfacePainter
        enabled={painting}
        disc={model.disc}
        surface={surface}
        fluid={fluid}
        dirtyRef={dirtyRef}
        streamRef={streamRef}
        onStroke={onStroke}
      />
    </>
  )
}

function Tooltip({ x, y }) {
  return (
    <motion.div
      style={{ x, y }}
      initial={{ opacity: 0, scale: 0.85 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.85 }}
      transition={{ duration: 0.18, ease: 'easeOut' }}
      className="pointer-events-none fixed left-0 top-0 z-50 flex origin-top-left items-center gap-2 rounded-full bg-white px-3 py-1.5 text-label lowercase text-ink shadow-[0_6px_20px_rgba(15,24,32,0.14)] ring-1 ring-ink/10"
      aria-hidden="true"
    >
      <span className="size-1.5 rounded-full bg-terracotta" />
      pour your art
    </motion.div>
  )
}

// Fixed at the bottom of the screen in drawing mode, with a one-time hint above it.
// Touch screens get the two-finger wording in the note.
const isTouchScreen = () => window.matchMedia('(hover: none) and (pointer: coarse)').matches

function Toolbar({ toolbarRef, onFreshCup, onSeePour }) {
  const [touch] = useState(isTouchScreen)
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 12, transition: { duration: FOCUS.toolbarFadeOut } }}
      transition={{ duration: FOCUS.toolbarFadeIn, ease: 'easeOut' }}
      className="pointer-events-none fixed inset-x-0 bottom-[max(1rem,3svh)] z-40 flex flex-col items-center gap-3 px-4"
      data-scroll-ok
    >
      {/* How to pour: stays up the whole time in drawing mode (on a soft white pill so it reads on anything). */}
      <p className="max-w-full rounded-full bg-white/85 px-3 py-1 text-center font-mono text-xs lowercase text-slate">
        {/* Each phrase stays whole; a narrow screen wraps between them. */}
        <span className="whitespace-nowrap">hold to pour</span> · <span className="whitespace-nowrap">wiggle for leaves</span> ·{' '}
        <span className="whitespace-nowrap">{touch ? 'two fingers to cut' : 'hold shift to cut'}</span>
      </p>
      <div
        ref={toolbarRef}
        role="toolbar"
        aria-label="Pour controls"
        tabIndex={-1}
        className="pointer-events-auto flex max-w-full flex-wrap items-center justify-center gap-x-3 gap-y-2 rounded-2xl bg-white/95 px-4 py-2.5 font-mono text-label uppercase text-ink shadow-[0_6px_24px_rgba(15,24,32,0.12)] outline-none ring-1 ring-ink/10 focus-visible:ring-2 focus-visible:ring-terracotta sm:flex-nowrap sm:rounded-full"
      >
        <button
          type="button"
          onClick={onFreshCup}
          className="rounded-full px-3 py-1.5 uppercase ring-1 ring-ink/20 transition-colors hover:bg-ink/5"
        >
          Fresh cup
        </button>
        <button type="button" onClick={onSeePour} className="btn rounded-full px-3 py-1.5">
          See my pour
        </button>
      </div>
    </motion.div>
  )
}

// `className` sizes the mug's placeholder in the page (e.g. width + aspect ratio). The 3D scene itself
// lives in one fixed, full-viewport canvas behind the page that never changes size; the mug is placed
// over the placeholder each frame and animated to the drawing view in 3D.
// `scrollRef` (optional) holds the page's Lenis instance so it can be advanced in step with the scene.
export default function LatteMug({ className = 'aspect-square w-full', onDrawingChange, scrollRef }) {
  const reducedMotion = useReducedMotion() ?? false
  const [mode, setMode] = useState('idle') // 'idle' | 'drawing' (drawing includes both transitions)
  const [showDrawing, setShowDrawing] = useState(false) // coffee shows the drawing (vs the photo)
  const [toolbarVisible, setToolbarVisible] = useState(false)
  const [hovered, setHovered] = useState(false)
  const [focusTilt, setFocusTilt] = useState(false)
  const [photoTexture, setPhotoTexture] = useState(null)

  const dirtyRef = useRef(false)
  const fluidRef = useRef(null) // the GPU fluid, once the scene has made it (null = stamp brush)
  const streamRef = useRef(null) // { x, y, flow } for the milk stream overlay
  const pointer = useRef({ clientX: 0, clientY: 0, inside: false }) // no follow until the cursor moves
  const slot = useRef(null)
  const toolbar = useRef(null)
  const run = useRef(0) // bumps on every enter/leave so a stale sequence can't finish late
  const progress = useMotionValue(0) // 0 = headline, 1 = drawing view
  const canvasOpacity = useGlobalCanvas().opacity // the shared canvas; only used for the reduced-motion crossfade
  useEffect(() => () => canvasOpacity.set(1), [canvasOpacity])
  const stage = useRef(null) // fixed, full-viewport: the area the mug's 3D view covers
  // Draw only while the mug can be seen: its headline spot is near the screen, or it's in drawing mode.
  const [slotNear, setSlotNear] = useState(true)
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setSlotNear(e.isIntersecting), { rootMargin: '25% 0px' })
    io.observe(slot.current)
    return () => io.disconnect()
  }, [])
  const [shown, setShown] = useState(false) // the mug has drawn its first frames (it fades in)

  const surface = getSurface()

  const tipX = useMotionValue(0)
  const tipY = useMotionValue(0)
  const tipXSpring = useSpring(tipX, { stiffness: 260, damping: 26, mass: 0.6 })
  const tipYSpring = useSpring(tipY, { stiffness: 260, damping: 26, mass: 0.6 })

  useEffect(() => {
    const onMove = (e) => {
      if (e.pointerType === 'touch') return
      // Raw client position; the 3D frame turns it into an offset from the mug (whose on-screen box it
      // measures every frame, so it stays right while scrolling).
      pointer.current = { clientX: e.clientX, clientY: e.clientY, inside: true }
      tipX.set(e.clientX + 16)
      tipY.set(e.clientY + 18)
    }
    // Cursor left the window (or the window lost focus): ease back to straight-on.
    const onOut = (e) => {
      if (!e.relatedTarget) pointer.current = { ...pointer.current, inside: false }
    }
    const onBlur = () => (pointer.current = { ...pointer.current, inside: false })
    window.addEventListener('pointermove', onMove)
    document.addEventListener('pointerout', onOut)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerout', onOut)
      window.removeEventListener('blur', onBlur)
    }
  }, [tipX, tipY])

  useEffect(() => {
    let cancelled = false
    getPhotoTexture()
      .then((texture) => !cancelled && setPhotoTexture(texture))
      .catch(() => console.warn(`Latte photo not found at ${PHOTO_URL}; showing the blank coffee surface instead.`))
    return () => {
      cancelled = true
    }
  }, [])

  // Runs the mug between headline (0) and drawing view (1). Reduced motion: a quick crossfade instead.
  const moveMug = (to) =>
    reducedMotion
      ? animate(canvasOpacity, 0, { duration: FOCUS.reducedFade / 2 }).then(() => {
          progress.set(to)
          return animate(canvasOpacity, 1, { duration: FOCUS.reducedFade / 2 })
        })
      : animate(progress, to, { duration: FOCUS.mugDuration, ease: FOCUS.ease })

  const startDrawing = useCallback(() => {
    if (mode !== 'idle') return
    const id = ++run.current
    setHovered(false)
    setMode('drawing')
    setShowDrawing(true)
    onDrawingChange?.(true) // page content starts sliding out in the same moment
    moveMug(1).then(() => run.current === id && setToolbarVisible(true))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, reducedMotion, onDrawingChange])

  const stopDrawing = useCallback(() => {
    if (mode !== 'drawing') return
    const id = ++run.current
    setToolbarVisible(false)
    // Toolbar fades first; then the mug and the page content head back together.
    setTimeout(() => {
      if (run.current !== id) return
      setShowDrawing(false)
      onDrawingChange?.(false)
      moveMug(0).then(() => {
        if (run.current !== id) return
        setMode('idle')
        slot.current?.focus({ preventScroll: true })
      })
    }, (reducedMotion ? 0 : FOCUS.toolbarFadeOut) * 1000)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, reducedMotion, onDrawingChange])

  useEffect(() => {
    if (mode !== 'drawing') return
    const onKey = (e) => e.key === 'Escape' && stopDrawing()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [mode, stopDrawing])

  // Keyboard focus moves to the toolbar once it appears.
  useEffect(() => {
    if (toolbarVisible) toolbar.current?.focus({ preventScroll: true })
  }, [toolbarVisible])

  // The canvas doesn't take pointer events, so the cursor is set on the page.
  const painting = mode === 'drawing' && toolbarVisible
  useEffect(() => {
    const body = document.body.style
    body.cursor = painting ? 'crosshair' : hovered ? 'pointer' : ''
    body.touchAction = painting ? 'none' : ''
    return () => {
      body.cursor = ''
      body.touchAction = ''
    }
  }, [painting, hovered])


  const freshCup = () => {
    if (fluidRef.current) {
      fluidRef.current.reset()
      return
    }
    surface.painter.end()
    paintCrema(surface.canvas.getContext('2d'))
    dirtyRef.current = true
  }

  const drawing = mode === 'drawing'
  const tilt = !drawing && (hovered || focusTilt)

  return (
    <>
      {/* Placeholder in the headline: the mug is drawn over it. Also the keyboard target. */}
      <div
        ref={slot}
        role="button"
        tabIndex={0}
        aria-label={drawing ? 'Coffee surface. Press and hold to pour milk; press Escape to finish.' : 'Latte mug. Press Enter to pour your own latte art.'}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !drawing) startDrawing()
        }}
        onFocus={(e) => setFocusTilt(!drawing && e.currentTarget.matches(':focus-visible'))}
        onBlur={() => setFocusTilt(false)}
        className={`relative rounded-3xl outline-none focus-visible:ring-2 focus-visible:ring-terracotta ${className}`}
      >
        {/* Covers the mug's spot until it has drawn, then fades away (~300ms), so it fades in rather than pops. */}
        <span
          aria-hidden="true"
          className={`pointer-events-none absolute inset-0 bg-white transition-opacity duration-300 motion-reduce:transition-none ${shown ? 'opacity-0' : 'opacity-100'}`}
        />
      </div>

      {createPortal(
        // The area the mug's view fills in the shared canvas: fixed, full-viewport, never resized by the
        // transition (the mug flies to the middle of the screen in drawing mode). h-lvh: the largest viewport
        // height, so mobile toolbars showing/hiding don't resize it either.
        <div ref={stage} aria-hidden="true" className="pointer-events-none fixed left-0 top-0 -z-10 h-lvh w-full" />,
        document.body,
      )}
      <SceneView
        track={stage}
        visible={slotNear || drawing}
        onReady={() => setShown(true)}
        camera={{ fov: FOV, near: 0.1, far: 100, position: [0, 0, CAM_DISTANCE] }}
      >
            <ScrollTick scrollRef={scrollRef} />
            <ambientLight intensity={0.25} />
            <directionalLight position={[2.5, 4, 3]} intensity={1.1} />
            <SilentBoundary>
              <Suspense fallback={null}>
                <Environment preset="studio" environmentIntensity={0.8} />
              </Suspense>
            </SilentBoundary>
            <SilentBoundary fallback={<Notice>Couldn&apos;t load {MODEL_URL}. Check the browser console for details.</Notice>}>
              <Suspense fallback={null}>
                <MugScene
                  slotRef={slot}
                  progress={progress}
                  interactive={!drawing}
                  painting={painting}
                  showDrawing={showDrawing}
                  tilt={tilt}
                  reducedMotion={reducedMotion}
                  pointer={pointer}
                  photoTexture={photoTexture}
                  surface={surface}
                  fluidRef={fluidRef}
                  streamRef={streamRef}
                  dirtyRef={dirtyRef}
                  onHoverChange={setHovered}
                  onActivate={startDrawing}
                />
              </Suspense>
            </SilentBoundary>
      </SceneView>

      <p className="sr-only" aria-live="polite">
        {drawing ? 'Drawing mode. Press and hold on the coffee to pour milk, and move to shape it. Hold Shift, or use two fingers, to cut through the design. Press Escape to return.' : ''}
      </p>

      {/* The falling milk (hidden for reduced motion; the pour itself still works). */}
      {painting && !reducedMotion && <MilkStream streamRef={streamRef} />}

      <AnimatePresence>
        {toolbarVisible && (
          <Toolbar
            toolbarRef={toolbar}
            onFreshCup={freshCup}
            onSeePour={stopDrawing}
          />
        )}
      </AnimatePresence>

      {createPortal(
        <AnimatePresence>
          {hovered && !drawing && (
            <Tooltip x={reducedMotion ? tipX : tipXSpring} y={reducedMotion ? tipY : tipYSpring} />
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  )
}

useGLTF.preload(MODEL_URL)
