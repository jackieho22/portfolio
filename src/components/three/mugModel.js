// Pure three.js prep for mug.glb: find the parts, fix orientation, generate disc UVs, normalize size.
import * as THREE from 'three'

// Made by scripts/optimize-models.mjs from mug.glb (texture 1024 WebP, meshopt-compressed); mug.glb is kept.
export const MUG_URL = '/models/mug.opt.glb'
export const TARGET_SIZE = 2.4 // largest model dimension after normalizing, in world units
export const HOVER_TILT = THREE.MathUtils.degToRad(25)

// Scene camera: one fixed camera for the whole screen; the mug moves, the camera never does.
export const FOV = 32
export const CAM_DISTANCE = 10
const TAN_HALF_FOV = Math.tan(THREE.MathUtils.degToRad(FOV) / 2)
// In the headline the mug is seen from slightly above (like a camera raised 6°); top-down is 90°.
const IDLE_TILT = THREE.MathUtils.degToRad(6)
const TOP_TILT = Math.PI / 2
// Drawing view: room kept clear at the bottom for the toolbar + hint, and a top margin (px).
const TOOLBAR_RESERVE = 124
const TOP_MARGIN = 24
const X_AXIS = new THREE.Vector3(1, 0, 0)

// How far a camera with this FOV would sit to frame the mug in a box of this aspect ratio, leaving
// room for the hover lift and the soft shadow. This is the framing the headline mug has always used.
function idleDistance(aspect, rest, target) {
  const hHalf = Math.atan(TAN_HALF_FOV * aspect)
  const needH = Math.max((rest.height + rest.lift) * 1.45, 2 * (target.y - rest.bottomY + rest.height * 0.5))
  const needW = rest.width * 1.3
  return Math.max(needH / 2 / TAN_HALF_FOV, needW / 2 / Math.tan(hHalf))
}

// Drawing view, in screen px: the coffee's diameter and where its center sits. It fills most of the space
// above the toolbar (and ~84% of a phone's width), leaving the rim visible.
function topFit(width, height) {
  const reserve = Math.min(TOOLBAR_RESERVE, height * 0.25)
  const margin = Math.min(TOP_MARGIN, height * 0.04)
  const discPx = Math.min(width * (width < 640 ? 0.84 : 0.8), (height - reserve - margin) * 0.86)
  return { discPx, centerY: (height - reserve + margin) / 2 }
}

// Where the mug goes for a given transition progress (0 = lined up with the headline placeholder,
// 1 = top-down drawing view). Tilt, position and scale all come from that one value. The pose is for a
// pivot at the center of the cup's opening (the scene offsets the model by -discCenter under it), so the
// mug tilts and grows without swinging sideways.
//   slot: the placeholder's client rect; canvasW/H: canvas size (px); visibleH: window.innerHeight.
export function mugPose(rest, progress, slot, canvasW, canvasH, visibleH) {
  const p = progress
  const worldPerPx = (2 * CAM_DISTANCE * TAN_HALF_FOV) / canvasH
  const toWorld = (x, y) => new THREE.Vector3((x - canvasW / 2) * worldPerPx, -(y - canvasH / 2) * worldPerPx, 0)

  // Headline: same size as the old per-box framing, turned to face the camera along its line of sight.
  const target = new THREE.Vector3(rest.boxCenter.x, rest.lift * 0.4, 0) // what that framing centered on
  const d = idleDistance(slot.width / slot.height, rest, target)
  const s0 = (worldPerPx * slot.height) / (2 * d * TAN_HALF_FOV)
  const slotCenter = toWorld(slot.left + slot.width / 2, slot.top + slot.height / 2)
  const yaw = Math.atan2(-slotCenter.x, CAM_DISTANCE)
  const pitch = Math.atan2(slotCenter.y, Math.hypot(slotCenter.x, CAM_DISTANCE))
  const offset = target
    .sub(rest.discCenter)
    .applyAxisAngle(X_AXIS, IDLE_TILT)
    .applyEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'))
    .multiplyScalar(s0)
  const from = slotCenter.sub(offset) // pivot position that puts the framing target on the placeholder

  // Drawing view: coffee centered above the toolbar at its final size.
  const { discPx, centerY } = topFit(canvasW, visibleH)
  const s1 = (discPx * worldPerPx) / (2 * rest.discRadius)
  const to = toWorld(canvasW / 2, centerY)

  return {
    position: from.lerp(to, p),
    scale: s0 * Math.pow(s1 / s0, p), // geometric, so the growth feels even
    rotation: new THREE.Euler(pitch * (1 - p), yaw * (1 - p), 0, 'YXZ'), // facing the camera fades out
    tilt: IDLE_TILT + (TOP_TILT - IDLE_TILT) * p,
  }
}

// GLTFLoader turns "latte art" into "latte_art", so compare loosely.
const normalizeName = (name) => name.toLowerCase().replace(/[\s_.-]+/g, ' ').trim()

function findByName(root, wanted) {
  let found = null
  root.traverse((o) => {
    if (!found && normalizeName(o.name) === wanted) found = o
  })
  return found
}

// Angle in the XZ plane of the handle: the vertices furthest from the mug's axis.
// Returns null when nothing sticks out (no clear handle).
function findHandleAngle(mug) {
  const v = new THREE.Vector3()
  const points = []
  let maxR = 0
  mug.traverse((o) => {
    if (!o.isMesh) return
    const pos = o.geometry.attributes.position
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(o.matrixWorld)
      const r = Math.hypot(v.x, v.z)
      points.push(v.x, v.z, r)
      maxR = Math.max(maxR, r)
    }
  })

  let sx = 0
  let sz = 0
  let n = 0
  for (let i = 0; i < points.length; i += 3) {
    if (points[i + 2] > maxR * 0.92) {
      sx += points[i]
      sz += points[i + 1]
      n++
    }
  }
  // A symmetric rim averages out near the axis; a handle averages out near maxR.
  if (n === 0 || Math.hypot(sx, sz) / n < maxR * 0.5) return null
  return Math.atan2(sz, sx)
}

// The disc's own UVs aren't usable, so project its local X/Z bounds onto 0..1.
// v runs from far (-Z) to near (+Z) so the photo reads upright to the viewer.
function applyPlanarUVs(geometry) {
  geometry.computeBoundingBox()
  const { min, max } = geometry.boundingBox
  const pos = geometry.attributes.position
  const uv = new Float32Array(pos.count * 2)
  for (let i = 0; i < pos.count; i++) {
    uv[i * 2] = (pos.getX(i) - min.x) / (max.x - min.x)
    uv[i * 2 + 1] = (max.z - pos.getZ(i)) / (max.z - min.z)
  }
  geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

export function prepareModel(gltfScene) {
  const scene = gltfScene.clone(true)
  scene.updateMatrixWorld(true)

  const mug = findByName(scene, 'mug')
  const discNode = findByName(scene, 'latte art')
  const disc = discNode?.isMesh ? discNode : discNode?.getObjectByProperty('isMesh', true)

  if (!mug || !disc) {
    const names = []
    scene.traverse((o) => {
      if (o !== scene) names.push(`${o.name || '(unnamed)'} [${o.type}]`)
    })
    return { error: { missing: [!mug && '"mug"', !disc && '"latte art"'].filter(Boolean), names } }
  }

  const handleAngle = findHandleAngle(mug)

  // root (scaled + centered) > [mugPivot (turns handle to +X) > mug, disc]
  // The disc stays outside mugPivot so the photo isn't rotated with the handle fix.
  const root = new THREE.Group()
  const mugPivot = new THREE.Group()
  root.add(mugPivot)
  root.attach(disc)
  mugPivot.attach(mug)
  mugPivot.rotation.y = handleAngle ?? 0
  root.updateMatrixWorld(true)

  applyPlanarUVs(disc.geometry)
  // Unlit: the photo already has its own lighting, and a lit material under the studio
  // environment (no tone mapping) blew light milk and crema out to white.
  disc.material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })

  const box = new THREE.Box3().setFromObject(root, true) // precise: the mug node is rotated, so its local AABB would inflate
  const discBox = new THREE.Box3().setFromObject(disc, true)
  const size = box.getSize(new THREE.Vector3())
  const discCenter = discBox.getCenter(new THREE.Vector3())
  const scale = TARGET_SIZE / Math.max(size.x, size.y, size.z)

  // Pivot on the mug's axis (disc center) at half height, so the tilt turns around the middle.
  const pivot = new THREE.Vector3(discCenter.x, (box.min.y + box.max.y) / 2, discCenter.z)
  root.scale.setScalar(scale)
  root.position.copy(pivot).multiplyScalar(-scale)

  const toRest = (p) => p.clone().sub(pivot).multiplyScalar(scale)
  const height = size.y * scale
  const bodyRadius = (size.z * scale) / 2 // the handle points along X, so Z is just the body
  // Lift enough that the front of the base stays above the floor once tilted.
  const lift = (height / 2) * Math.cos(HOVER_TILT) + bodyRadius * Math.sin(HOVER_TILT) - height / 2 + 0.03

  return {
    root,
    disc,
    handleAngle,
    rest: {
      height,
      width: size.x * scale,
      bodyRadius,
      lift,
      bottomY: (box.min.y - pivot.y) * scale,
      boxCenter: toRest(box.getCenter(new THREE.Vector3())),
      boxSize: size.clone().multiplyScalar(scale),
      discCenter: toRest(discCenter),
      discRadius: (Math.max(discBox.max.x - discBox.min.x, discBox.max.z - discBox.min.z) / 2) * scale,
    },
  }
}
