import { useEffect } from 'react'
import { useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { SceneView } from '../three/GlobalCanvas.jsx'
import * as THREE from 'three'
import { CARAFE_FLOOR, CARAFE_PROFILE } from './carafeProfile.js'
import { COFFEE } from './coffeeColors.js'

// Made by scripts/optimize-models.mjs from the original 379 MB export (6.9M → 40k triangles, meshopt-
// compressed, same shape and nodes). The original is kept outside the repo, in ../portfolio-originals/.
export const CARAFE_URL = '/models/carafe.opt.glb'
const DEG = Math.PI / 180
const HEIGHT = 1.76 // carafe height in scene units
const MAX_TILT = 95 // degrees: the framing fits every tilt up to this

// Amber glass: tinted body, deeper at the edges, bright highlights (from the pour prototype).
function makeGlassMaterial() {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec3 n = normalize(vN);
        float f = pow(1.0 - abs(dot(n, normalize(vV))), 2.2);
        float hl = smoothstep(.86, 1.0, abs(dot(n, normalize(vec3(-.55, .35, .76)))));
        vec3 amber = vec3(.96, .62, .30), deep = vec3(.72, .30, .07);
        vec3 col = mix(amber, deep, f);
        float a = .14 + .55 * f;
        col = mix(col, vec3(1.0, .97, .92), hl);
        a = max(a, hl * .75);
        gl_FragColor = vec4(col, a);
      }`,
  })
}

// Pour-over coffee inside the carafe: translucent, lighter amber where it's thin (toward the edges, a
// fresnel stand-in for thickness), deeper reddish brown through the middle. `surface` = the back faces, which
// show through where the volume is cut flat by the level plane: they read as the lighter, glossy top.
// Keeps three's clipping-plane support so the level stays flat as the carafe tilts.
function makeCoffeeMaterial(level, surface) {
  const c = (hex) => new THREE.Color(hex)
  const shade = surface
    ? `// Top surface (seen through the cut): lighter body, glossy, a soft warm reflection.
        vec3 col = mix(uBody, uThin, 0.38);
        float spec = pow(max(dot(reflect(-v, -n), normalize(vec3(-0.4, 0.8, 0.45))), 0.0), 24.0);
        float sheen = pow(1.0 - facing, 3.0);
        col = mix(col, uHighlight, clamp(spec * 0.7 + sheen * 0.25, 0.0, 1.0));
        gl_FragColor = vec4(col, 0.8);`
    : `// Body: deep through the middle (thick), light amber at the thin edges.
        float thin = pow(1.0 - facing, 1.4);
        vec3 col = mix(mix(uDeep, uBody, 0.45), uThin, thin);
        gl_FragColor = vec4(col, mix(0.8, 0.68, thin));`
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    clipping: true,
    clippingPlanes: [level],
    side: surface ? THREE.BackSide : THREE.FrontSide,
    uniforms: {
      uThin: { value: c(COFFEE.thin) },
      uBody: { value: c(COFFEE.body) },
      uDeep: { value: c(COFFEE.deep) },
      uHighlight: { value: c(COFFEE.highlight) },
    },
    vertexShader: /* glsl */ `
      #include <clipping_planes_pars_vertex>
      varying vec3 vN; varying vec3 vV;
      void main() {
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mvPosition.xyz);
        gl_Position = projectionMatrix * mvPosition;
        #include <clipping_planes_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <clipping_planes_pars_fragment>
      uniform vec3 uThin, uBody, uDeep, uHighlight;
      varying vec3 vN; varying vec3 vV;
      void main() {
        #include <clipping_planes_fragment>
        vec3 n = normalize(vN);
        vec3 v = normalize(vV);
        float facing = abs(dot(n, v));
        ${shade}
      }`,
  })
}

// A small studio environment for reflections on the coffee (from the prototype). One per renderer, kept.
const envCache = new WeakMap()
export function studioEnvironment(renderer) {
  if (envCache.has(renderer)) return envCache.get(renderer)
  const env = new THREE.Scene()
  env.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), new THREE.MeshBasicMaterial({ color: 0x8a7670, side: THREE.BackSide })))
  const panel = (w, h, p, i) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(i, i * 0.96, i * 0.92), side: THREE.DoubleSide }))
    m.position.copy(p)
    m.lookAt(0, 0, 0)
    env.add(m)
  }
  panel(4, 3, new THREE.Vector3(-3, 4, 3), 6)
  panel(3, 2, new THREE.Vector3(4, 2, 1), 3)
  panel(6, 1.2, new THREE.Vector3(0, 4.9, 0), 2.5)
  const pm = new THREE.PMREMGenerator(renderer)
  const tex = pm.fromScene(env, 0.04).texture
  pm.dispose()
  envCache.set(renderer, tex)
  return tex
}

// Builds pivot (tilts) > body > model (the GLB, turned so the spout points right) and the coffee inside,
// clipped by a world-space horizontal plane so its surface stays level as the carafe tilts.
// Built once and kept (the warm-up builds and compiles it ahead of the Play page; going back reuses it).
const built = new WeakMap()
export function buildCarafe(scene) {
  if (built.has(scene)) return built.get(scene)
  {
    const root = scene.clone(true)
    const mesh = root.getObjectByName('carafe')
    const spout = root.getObjectByName('spout')
    if (!mesh?.isMesh || !spout) throw new Error('carafe.glb needs a mesh named "carafe" and an empty named "spout"')

    mesh.geometry = mesh.geometry.clone()
    mesh.geometry.computeVertexNormals()
    mesh.material = makeGlassMaterial()
    mesh.renderOrder = 2

    // Coffee: a lathe of the inner wall, in the carafe mesh's own units (so it inherits the mesh's scale).
    const level = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0.2)
    const pts = [new THREE.Vector2(0, CARAFE_FLOOR + 0.01), new THREE.Vector2(CARAFE_PROFILE[0][0] * 0.94, CARAFE_FLOOR + 0.01)]
    for (const [r, y] of CARAFE_PROFILE) pts.push(new THREE.Vector2(r * 0.95, y))
    const coffeeGeo = new THREE.LatheGeometry(pts, 64)
    // Draw order: coffee surface (back faces), then coffee body (front faces), then the glass (renderOrder 2).
    const surface = new THREE.Mesh(coffeeGeo, makeCoffeeMaterial(level, true))
    surface.renderOrder = 0
    const coffee = new THREE.Mesh(coffeeGeo, makeCoffeeMaterial(level, false))
    coffee.renderOrder = 1
    mesh.add(surface, coffee)

    // The spout faces -Z in the file: turn it to +X (pours to the right), and scale to HEIGHT.
    const model = new THREE.Group()
    model.add(root)
    model.rotation.y = -Math.PI / 2
    root.updateMatrixWorld(true)
    const h = new THREE.Box3().setFromObject(mesh, true).getSize(new THREE.Vector3()).y
    model.scale.setScalar(HEIGHT / h)
    const body = new THREE.Group()
    body.position.y = -0.8
    body.add(model)
    const pivot = new THREE.Group()
    pivot.add(body)
    const carafe = { pivot, mesh, spout, level }
    built.set(scene, carafe)
    return carafe
  }
}

function Carafe({ apiRef, wrapRef }) {
  const { scene: gltf } = useGLTF(CARAFE_URL)
  const { pivot, mesh, spout, level } = buildCarafe(gltf)
  const camera = useThree((s) => s.camera)
  const gl = useThree((s) => s.gl)
  const scene = useThree((s) => s.scene)
  const size = useThree((s) => s.size)

  useEffect(() => {
    gl.localClippingEnabled = true
    scene.environment = studioEnvironment(gl)
  }, [gl, scene])

  // Frame the camera so the carafe fits at every tilt it will reach.
  useEffect(() => {
    const box = new THREE.Box3()
    const tb = new THREE.Box3()
    for (let a = 0; a <= MAX_TILT; a += 5) {
      pivot.rotation.z = -a * DEG
      pivot.updateMatrixWorld(true)
      tb.setFromObject(mesh, true)
      box.union(tb)
    }
    pivot.rotation.z = 0
    pivot.updateMatrixWorld(true)
    const c = box.getCenter(new THREE.Vector3())
    const sz = box.getSize(new THREE.Vector3())
    // Vertical field of view: fit the height, and the width divided by the canvas aspect.
    const half = (Math.max(sz.y, sz.x / (size.width / size.height)) / 2) * 1.04
    const dist = half / Math.tan(15 * DEG) + sz.z / 2
    camera.position.set(c.x, c.y + dist * 0.1, c.z + dist)
    camera.lookAt(c)
    camera.updateMatrixWorld(true)
  }, [pivot, mesh, camera, size.width, size.height])

  // The page drives the carafe: set the tilt and the coffee level, read where the spout is.
  useEffect(() => {
    const spW = new THREE.Vector3()
    const v = new THREE.Vector3()
    apiRef.current = {
      /** Tilt (radians, toward the right) → spout in page px and its world height. */
      pose(angle) {
        pivot.rotation.z = -angle
        pivot.updateMatrixWorld(true)
        spout.getWorldPosition(spW)
        v.copy(spW).project(camera)
        const r = wrapRef.current.getBoundingClientRect()
        return {
          x: r.left + window.scrollX + ((v.x + 1) / 2) * r.width,
          y: r.top + window.scrollY + ((1 - v.y) / 2) * r.height,
          worldY: spW.y,
        }
      },
      setLevel(y) {
        level.constant = y
      },
    }
    return () => {
      apiRef.current = null
    }
  }, [apiRef, wrapRef, pivot, spout, level, camera])

  return <primitive object={pivot} />
}

/** The carafe, drawn into the shared canvas over `wrapRef`. `visible` = draw frames (it still answers pose()
 *  while hidden). `onShown`: its first frames are on screen. */
export default function CarafeScene({ apiRef, wrapRef, visible, onShown }) {
  return (
    <SceneView track={wrapRef} visible={visible} onReady={onShown} camera={{ fov: 30, near: 0.1, far: 80, position: [0, 0.7, 6.2] }}>
      <directionalLight position={[-2, 4, 3]} intensity={1.4} color="#fff1e6" />
      <hemisphereLight args={['#fff1ea', '#6b4a40', 0.4]} />
      <Carafe apiRef={apiRef} wrapRef={wrapRef} />
    </SceneView>
  )
}

useGLTF.preload(CARAFE_URL)
