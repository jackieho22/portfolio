// One WebGL canvas for the whole app. It's mounted once, fixed behind the page, and never goes away, so
// the GL context, loaded models, textures and compiled shaders all survive page changes.
//
// Pages put 3D on screen with <SceneView track={elementRef}>…</SceneView>: the children render into this
// canvas, inside the area of `elementRef` (scissored), with their own scene and camera. A view only draws
// while it's on screen, and the canvas only renders frames while some view needs them (frameloop
// "demand" otherwise), so the GPU is idle during page changes and on pages without 3D.

import { createContext, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal as createDomPortal } from 'react-dom'
import { Canvas, createPortal, useFrame, useThree } from '@react-three/fiber'
import { motion, useMotionValue } from 'motion/react'
import tunnel from 'tunnel-rat'
import * as THREE from 'three'

const views = tunnel()
const GlobalCanvasContext = createContext(null)

/** { opacity } — a motion value for the whole canvas (the mug's reduced-motion crossfade uses it). */
export const useGlobalCanvas = () => useContext(GlobalCanvasContext)

/** While `active`, the canvas renders every frame (it renders on demand otherwise). */
export function useRenderWhile(active) {
  const ctx = useContext(GlobalCanvasContext)
  useEffect(() => {
    if (!active || !ctx) return
    return ctx.hold()
  }, [active, ctx])
}

export function GlobalCanvasProvider({ children }) {
  const opacity = useMotionValue(1)
  const [holds, setHolds] = useState(0)
  const hold = useCallback(() => {
    setHolds((n) => n + 1)
    return () => setHolds((n) => n - 1)
  }, [])
  const value = useMemo(() => ({ opacity, hold, holds }), [opacity, hold, holds])

  return (
    <GlobalCanvasContext.Provider value={value}>
      {createDomPortal(
        // Fixed, full-viewport, behind the page (negative z-index). h-lvh: the largest viewport height, so
        // mobile toolbars showing/hiding don't resize it.
        <motion.div aria-hidden="true" className="pointer-events-none fixed left-0 top-0 -z-10 h-lvh w-full" style={{ opacity }}>
          <Canvas
            flat
            dpr={[1, 1.75]}
            frameloop={holds > 0 ? 'always' : 'demand'}
            eventSource={document.body}
            eventPrefix="client"
            gl={{ alpha: true, antialias: true, localClippingEnabled: true, powerPreference: 'high-performance' }}
          >
            <FrameStart />
            <views.Out />
          </Canvas>
        </motion.div>,
        document.body,
      )}
      {children}
    </GlobalCanvasContext.Provider>
  )
}

/**
 * 3D content drawn over a DOM element. Use it anywhere in the page tree.
 *   track:    ref of the element whose area the scene fills
 *   visible:  draw at all (e.g. only while near the screen); it also stops when the element is off screen
 *   camera:   { fov, near, far, position }
 *   onReady:  called once the content (after any loading) has drawn its first frames
 *   index:    draw order (higher draws later; 2+)
 */
export function SceneView({ track, visible = true, camera, onReady, index = 2, children }) {
  useRenderWhile(visible)
  return (
    <views.In>
      <ViewRoot track={track} visible={visible} cameraProps={camera} onReady={onReady} index={index}>
        {children}
      </ViewRoot>
    </views.In>
  )
}

function ViewRoot({ track, visible, cameraProps, onReady, index, children }) {
  const [scene] = useState(() => new THREE.Scene())
  const [camera] = useState(() => {
    const { fov = 30, near = 0.1, far = 100, position = [0, 0, 5] } = cameraProps ?? {}
    const cam = new THREE.PerspectiveCamera(fov, 1, near, far)
    cam.position.set(...position)
    return cam
  })
  const [size, setSize] = useState(null)

  // The view's size is the element's size, kept current (the scenes frame their cameras from it).
  useLayoutEffect(() => {
    const el = track.current
    if (!el) return
    const measure = () => {
      const r = el.getBoundingClientRect()
      if (!r.width || !r.height) return
      camera.aspect = r.width / r.height
      camera.updateProjectionMatrix()
      setSize((s) => (s && s.width === r.width && s.height === r.height ? s : { width: r.width, height: r.height, top: 0, left: 0 }))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [track, camera])

  if (!size) return null
  return createPortal(
    <>
      <ViewRender track={track} visible={visible} index={index} />
      <Suspense fallback={null}>
        {children}
        {onReady && <FirstFrames onReady={onReady} />}
      </Suspense>
    </>,
    scene,
    { camera, size },
  )
}

// Every rendered frame starts from a clear canvas; the views then draw into their areas. When nothing needs
// frames any more, one last frame is rendered so nothing stale stays on screen (the canvas is fixed, so a
// left-over frame would hang there while the page scrolls or changes).
function FrameStart() {
  const { holds } = useGlobalCanvas()
  const invalidate = useThree((s) => s.invalidate)
  useEffect(() => invalidate(), [holds, invalidate])
  useFrame(({ gl }) => {
    gl.setRenderTarget(null)
    gl.setScissorTest(false)
    gl.clear(true, true, true)
  }, 1)
  return null
}

// Draws the view's scene into its element's area of the shared canvas.
function ViewRender({ track, visible, index }) {
  useFrame((state) => {
    const el = track.current
    if (!visible || !el) return
    const r = el.getBoundingClientRect()
    const canvas = state.gl.domElement
    const cw = canvas.clientWidth
    const ch = canvas.clientHeight
    if (r.bottom < 0 || r.top > ch || r.right < 0 || r.left > cw || !r.width || !r.height) return
    const { gl, camera } = state
    const aspect = r.width / r.height
    if (Math.abs(camera.aspect - aspect) > 1e-4) {
      camera.aspect = aspect
      camera.updateProjectionMatrix()
    }
    const autoClear = gl.autoClear
    gl.autoClear = false
    const bottom = ch - r.bottom
    gl.setViewport(r.left, bottom, r.width, r.height)
    gl.setScissor(r.left, bottom, r.width, r.height)
    gl.setScissorTest(true)
    gl.render(state.scene, camera)
    gl.setScissorTest(false)
    gl.setViewport(0, 0, cw, ch)
    gl.autoClear = autoClear
  }, index)
  return null
}

// Calls onReady after the (loaded) content has been drawn twice.
function FirstFrames({ onReady }) {
  const frames = useRef(0)
  const done = useRef(false)
  useFrame(() => {
    if (done.current) return
    if (++frames.current >= 2) {
      done.current = true
      onReady()
    }
  })
  return null
}

/** Mounts (inside the shared canvas) something with no on-screen area, e.g. the shader warm-up. */
export function InCanvas({ children }) {
  return <views.In>{children}</views.In>
}

/** The shared renderer, for warm-up work (inside the canvas). */
export const useSharedGL = () => useThree((s) => s.gl)
