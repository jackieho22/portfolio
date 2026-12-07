// Latte art as a 2D fluid on the coffee surface ("stable fluids": advect → project), run on the GPU with
// three.js render targets. Solver steps adapted from Pavel Dobryakov's WebGL-Fluid-Simulation (MIT).
//
// Orientation: the jug is above the top of the screen. The cursor is the spout; the milk lands a short way
// ahead of it (down the screen, leaning with the pour's motion) and shoots forward as a jet, so the foam
// glides away from the spout and opens into a crescent. Nothing is injected around the cursor itself.
//
// Fields (all in the coffee disc's UV square; the cup wall is the circle inscribed in it):
//   velocity  RG, ~256²  texels/second of the velocity grid
//   pressure  R,  ~256²
//   foam      R = white microfoam, G = which pour layer it came from (flips on every wiggle),
//             (B unused), ~1024²
//
// Cut mode (Shift / two fingers): no milk; the pointer is the pitcher tip dragged through the surface,
// pulling foam and crema along a thin path and scraping a fine crema line (a pull-through or etching).
//
// Wiggles: each reversal starts a new layer, and the milk thins out at the reversal (the end of each
// swing), so every leaf is separated by a band of crema that the jet pushes forward and curves. The display
// also draws a soft crema gap along every layer boundary.

import * as THREE from 'three'

// ---- Feel (hard-coded) ------------------------------------------------------------------------------
const T = {
  landAhead: 0.04, // the milk lands this far ahead of the spout (uv ≈ fraction of the cup's diameter)
  jetLength: 0.026, // landing shape along the pour (uv)
  jetWidth: 0.009, // …and across it (narrower: an elongated drop)
  jetSpeed: 0.38, // how fast the milk shoots forward (uv/s)
  jetMix: 0.1, // how firmly the jet sets the velocity each frame
  jetSpread: 0.5, // the jet fans sideways as it goes (0 = straight; higher = wider crescent)
  volume: 30, // milk adds volume only ahead of the landing point (1/s): the bulb fills out forward
  volumeRadius: 0.035, // size of that forward swell (uv)
  reversalThin: 0.6, // during a reversal gap, how much of the newest foam at the landing point clears per frame
  gapTime: 0.09, // seconds the milk almost stops at each reversal: leaves a crema band ~2.5–3% of the cup wide
  minReversal: 0.12, // seconds: reversals sooner than this after the last one are ignored (fewer, cleaner leaves)
  minSwing: 0.02, // …and so are reversals after less than this much sideways travel (fraction of the cup)
  crisp: 2, // 1/s: half-thinned foam settles to white or to crema (no grey smudges)
  foam: 0.27, // foam added per frame at full flow (thins out where the jet carries it away fast)
  lean: 0.12, // the pour direction leans toward the cursor's motion (wiggles swing the jet)
  motionPush: 0.35, // how strongly the pour drags the surface along with the cursor
  follow: 0.4, // moving down (not a fast pull-through): the newest foam is carried along with the cursor
  dragWidth: 0.034, // width of the dragged band (uv)
  wake: 0.015, // a fast pour also drags the foam this far behind it (uv)
  cut: 0.1, // fast pour: foam scraped per frame along its thin core (the stem line)
  fastFoam: 0.03, // share of milk still laid down at full (sustained) speed
  cutWidth: 0.006, // cut mode: radius of the dragged path (uv; ~1.2% of the cup across)
  cutPush: 0.85, // cut mode: how closely the surface follows the tip
  cutWake: 0.02, // cut mode: how far behind the tip a fast drag keeps pulling (uv; slow drags pull less)
  cutScrape: 0.14, // cut mode: foam scraped per frame along the tip's core (the thin crema line)
  dampCutting: 5, // cut mode: damping while cutting, so pulls stay local instead of coasting
  viscosity: 0.45, // velocity smoothing per frame: silky fronts, no small eddies
  dampPouring: 0.35, // velocity damping while pouring (1/s): the foam glides
  dampSettled: 4.5, // …rising to this over dampRamp seconds after the pour stops
  dampRamp: 1.5,
  dampCut: 10, // extra damping for ~0.6 s after a fast release, so the cut stops cleanly
  gapWidth: 5, // drawn crema band half-width at layer boundaries (foam texels: ~6 px across at full view)
  edgeSoftness: 0.035, // foam → crema transition (narrow: ~1–2 px)
  gapMin: 0.0025, // weakest layer change (per texel) that still draws a gap: stretched leaves keep their gaps
}

const SETTLE_SECONDS = 2.6 // after this long without pouring, the sim pauses until the next pour
const POUR_BUDGET = 8 // seconds of full flow per cup before the flow tapers (never floods the cup)
const PRESSURE_ITERATIONS = 24
const FOAM_THRESHOLD = 0.32 // foam amount that reads as solid white
const PRESSURE_DECAY = 0.8 // warm start for the pressure solve
const WALL = 0.492 // cup wall radius in UV (the disc is the circle inscribed in the 0..1 square)

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`

const COMMON = /* glsl */ `
varying vec2 vUv;
const float WALL = ${WALL.toFixed(4)};
float inside(vec2 p) { return step(length(p - 0.5), WALL); }
vec2 clampIn(vec2 p) {
  vec2 d = p - 0.5;
  float l = length(d);
  return l > WALL ? 0.5 + d * (WALL / l) : p;
}
// Distance from p to the segment a→b.
float segDist(vec2 p, vec2 a, vec2 b) {
  vec2 ab = b - a;
  float t = clamp(dot(p - a, ab) / max(dot(ab, ab), 1e-8), 0.0, 1.0);
  return length(p - a - ab * t);
}
float gauss(float d, float r) { return exp(-d * d / (r * r)); }
// Elongated drop centred at c, long along dir, narrow across it.
float drop(vec2 p, vec2 c, vec2 dir, float len, float wid) {
  vec2 d = p - c;
  float a = dot(d, dir);
  float x = dot(d, vec2(-dir.y, dir.x));
  return exp(-a * a / (len * len) - x * x / (wid * wid));
}
`

// Writes zeros. (It mustn't read the target it writes: WebGL skips draws with that feedback loop.)
const ZERO = /* glsl */ `
void main() { gl_FragColor = vec4(0.0); }`

// Copies a field scaled (warm-starts the pressure solve).
const SCALE = /* glsl */ `
${COMMON}
uniform sampler2D uSource;
uniform float uScale;
void main() { gl_FragColor = texture2D(uSource, vUv) * uScale; }`

// Velocity: self-advect (smoothed, damped), then the forward jet at the landing point and the pour's drag.
const ADVECT_VELOCITY = /* glsl */ `
${COMMON}
uniform sampler2D uVelocity;
uniform vec2 uTexel;
uniform float uDt, uDamping, uViscosity;
uniform vec2 uLand, uDir;       // landing point; unit pour direction
uniform float uJetSpeed, uJetLength, uJetWidth, uJetMix, uJetSpread;
uniform vec2 uWakeA, uB;        // dragged band (uv)
uniform vec2 uMotion;           // the pour's own motion (texels/s)
uniform float uDragRadius, uDragMix;
void main() {
  vec2 v = texture2D(uVelocity, vUv).xy;
  vec2 from = clampIn(vUv - uDt * v * uTexel);
  vec2 nv = texture2D(uVelocity, from).xy;
  vec2 avg = 0.25 * (texture2D(uVelocity, from + vec2(uTexel.x, 0.0)).xy + texture2D(uVelocity, from - vec2(uTexel.x, 0.0)).xy
                   + texture2D(uVelocity, from + vec2(0.0, uTexel.y)).xy + texture2D(uVelocity, from - vec2(0.0, uTexel.y)).xy);
  nv = mix(nv, avg, uViscosity) / (1.0 + uDamping * uDt);
  // Jet: forward from the landing point (a little ahead of it), fanning out sideways.
  vec2 perp = vec2(-uDir.y, uDir.x);
  vec2 d = vUv - uLand;
  float across = dot(d, perp);
  vec2 jet = normalize(uDir + perp * clamp(across / (uJetWidth * 2.0), -1.5, 1.5) * uJetSpread);
  float w = drop(vUv, uLand + uDir * uJetLength * 0.8, uDir, uJetLength * 1.6, uJetWidth * 2.2);
  nv += (jet * uJetSpeed - nv) * clamp(w * uJetMix, 0.0, 1.0);
  nv += (uMotion - nv) * clamp(gauss(segDist(vUv, uWakeA, uB), uDragRadius) * uDragMix, 0.0, 1.0);
  gl_FragColor = vec4(nv * inside(vUv), 0.0, 1.0);
}`

// Divergence of velocity, minus the milk's forward swell (plus a uniform sink so the cup stays solvable).
const DIVERGENCE = /* glsl */ `
${COMMON}
uniform sampler2D uVelocity;
uniform vec2 uTexel;
uniform vec2 uLand, uDir;
uniform float uSourceRadius, uSource, uSink, uForward, uForwardRadius;
vec2 vel(vec2 p) { return inside(p) > 0.5 ? texture2D(uVelocity, p).xy : vec2(0.0); } // wall: no flow through
void main() {
  float L = vel(vUv - vec2(uTexel.x, 0.0)).x;
  float R = vel(vUv + vec2(uTexel.x, 0.0)).x;
  float B = vel(vUv - vec2(0.0, uTexel.y)).y;
  float T = vel(vUv + vec2(0.0, uTexel.y)).y;
  float div = 0.5 * (R - L + T - B);
  vec2 d = vUv - uLand;
  float r = length(d);
  // Low pour: the milk's volume enters only ahead of the landing point (nothing pushes back to the spout).
  float ahead = r > 1e-5 ? smoothstep(-0.1, 0.6, dot(d / r, uDir)) : 1.0;
  float s = uForward * gauss(length(d - uDir * uForwardRadius * 0.6), uForwardRadius) * ahead
          + uSource * gauss(r, uSourceRadius) - uSink;
  gl_FragColor = vec4((div - s) * inside(vUv), 0.0, 0.0, 1.0);
}`

const PRESSURE = /* glsl */ `
${COMMON}
uniform sampler2D uPressure, uDivergence;
uniform vec2 uTexel;
void main() {
  float C = texture2D(uPressure, vUv).x;
  vec2 l = vUv - vec2(uTexel.x, 0.0), r = vUv + vec2(uTexel.x, 0.0);
  vec2 b = vUv - vec2(0.0, uTexel.y), t = vUv + vec2(0.0, uTexel.y);
  // Wall: zero pressure gradient across it (flow slides along it instead of through it).
  float L = inside(l) > 0.5 ? texture2D(uPressure, l).x : C;
  float R = inside(r) > 0.5 ? texture2D(uPressure, r).x : C;
  float B = inside(b) > 0.5 ? texture2D(uPressure, b).x : C;
  float T = inside(t) > 0.5 ? texture2D(uPressure, t).x : C;
  float div = texture2D(uDivergence, vUv).x;
  gl_FragColor = vec4((L + R + B + T - div) * 0.25 * inside(vUv), 0.0, 0.0, 1.0);
}`

const GRADIENT = /* glsl */ `
${COMMON}
uniform sampler2D uPressure, uVelocity;
uniform vec2 uTexel;
void main() {
  float C = texture2D(uPressure, vUv).x;
  vec2 l = vUv - vec2(uTexel.x, 0.0), r = vUv + vec2(uTexel.x, 0.0);
  vec2 b = vUv - vec2(0.0, uTexel.y), t = vUv + vec2(0.0, uTexel.y);
  float L = inside(l) > 0.5 ? texture2D(uPressure, l).x : C;
  float R = inside(r) > 0.5 ? texture2D(uPressure, r).x : C;
  float B = inside(b) > 0.5 ? texture2D(uPressure, b).x : C;
  float T = inside(t) > 0.5 ? texture2D(uPressure, t).x : C;
  vec2 v = texture2D(uVelocity, vUv).xy - 0.5 * vec2(R - L, T - B);
  // Free-slip wall: near the rim, drop the outward part of the flow.
  vec2 off = vUv - 0.5;
  float rr = length(off);
  if (rr > WALL - 2.0 * uTexel.x) {
    vec2 n = off / max(rr, 1e-5);
    v -= max(dot(v, n), 0.0) * n;
  }
  gl_FragColor = vec4(v * inside(vUv), 0.0, 1.0);
}`

// Foam (R) and its layer (G): carried by the flow; the pour adds foam in an elongated drop at the landing
// point (and along its path this frame); a fast pour or the cut tip scrapes a thin line (the stem).
const ADVECT_FOAM = /* glsl */ `
${COMMON}
uniform sampler2D uFoam, uVelocity;
uniform vec2 uVelTexel;
uniform float uDt;
uniform vec2 uLandA, uLand, uDir, uA, uB;
uniform float uJetLength, uJetWidth, uDeposit, uDive, uLayer, uCut, uCutRadius, uThin, uCrisp;
void main() {
  vec2 v = texture2D(uVelocity, vUv).xy;
  vec2 from = clampIn(vUv - uDt * v * uVelTexel);
  vec3 f = texture2D(uFoam, from).xyz;
  float g = max(drop(vUv, uLand, uDir, uJetLength, uJetWidth), gauss(segDist(vUv, uLandA, uLand), uJetWidth));
  // At a wiggle's reversal the stream thins: the newest foam at the landing point thins too, so the jet
  // carries a band of crema forward between leaves.
  f.x *= 1.0 - uThin * g;
  float add = clamp(uDeposit * g, 0.0, 1.0);
  f.x += (1.0 - f.x) * add;
  f.y = mix(f.y, uLayer, smoothstep(0.02, 0.08, add)); // new milk carries the current layer
  f.z += (1.0 - f.z) * clamp(uDive * g, 0.0, 1.0);
  f.x *= 1.0 - uCut * gauss(segDist(vUv, uA, uB), uCutRadius);
  // Half-thinned foam settles to white or to crema instead of lingering as a grey smudge.
  f.x += uDt * uCrisp * f.x * (1.0 - f.x) * (f.x - 0.3) * 4.0;
  gl_FragColor = vec4(clamp(f, 0.0, 1.0) * inside(vUv), 1.0);
}`

// Crema → bright smooth microfoam with soft edges, and a soft crema
// gap of fixed on-screen width along every layer boundary, from the distance to the boundary
// (|G − ½| / |∇G|), so it stays defined even as the layer field stretches.
const DISPLAY = /* glsl */ `
${COMMON}
uniform sampler2D uFoam, uCrema;
uniform vec2 uFoamTexel;
uniform float uSoft, uThreshold, uGapWidth, uGapMin;
void main() {
  vec3 f = texture2D(uFoam, vUv).xyz;
  vec3 fr = texture2D(uFoam, vUv + vec2(uFoamTexel.x, 0.0)).xyz, fl = texture2D(uFoam, vUv - vec2(uFoamTexel.x, 0.0)).xyz;
  vec3 ft = texture2D(uFoam, vUv + vec2(0.0, uFoamTexel.y)).xyz, fb = texture2D(uFoam, vUv - vec2(0.0, uFoamTexel.y)).xyz;
  vec3 crema = texture2D(uCrema, vUv).rgb; // linear
  // Lightly smoothed foam edge (no kinks), then a sharp threshold: bright white or crema, ~1–2 px between.
  float c = 0.5 * f.x + 0.125 * (fr.x + fl.x + ft.x + fb.x);
  float w = smoothstep(uThreshold - uSoft, uThreshold + uSoft, c);
  vec3 milk = vec3(0.96, 0.925, 0.86);
  vec3 col = mix(crema, milk, w);

  vec2 grad = 0.5 * vec2(fr.y - fl.y, ft.y - fb.y); // per texel
  float gl = length(grad);
  float dist = abs(f.y - 0.5) / max(gl, 1e-4); // texels to the boundary
  float gap = (1.0 - smoothstep(uGapWidth * 0.65, uGapWidth * 1.3, dist)) * smoothstep(uGapMin, uGapMin * 3.5, gl);
  gap *= smoothstep(uThreshold, uThreshold + 0.25, min(min(fr.x, fl.x), min(ft.x, fb.x))); // only inside foam
  col = mix(col, crema, gap);
  gl_FragColor = vec4(col, 1.0);
}`

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

function pair(n, opts) {
  const make = () => new THREE.WebGLRenderTarget(n, n, opts)
  const p = { read: make(), write: make(), swap() { [p.read, p.write] = [p.write, p.read] } }
  return p
}

export function fluidSupported(renderer) {
  const ext = renderer.extensions
  return !!(renderer.capabilities.isWebGL2 && (ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float')))
}

/**
 * Creates the simulation. `cremaTexture` is the plain crema (its own colour space, sampled as linear).
 * Returns null when half-float render targets aren't available (caller falls back to the stamp brush).
 */
export function createLatteFluid(renderer, { cremaTexture, mobile = false }) {
  if (!fluidSupported(renderer)) return null
  const VN = mobile ? 128 : 256
  const FN = mobile ? 512 : 1024
  const float = {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    wrapS: THREE.ClampToEdgeWrapping,
    wrapT: THREE.ClampToEdgeWrapping,
    depthBuffer: false,
  }
  const velocity = pair(VN, float)
  const pressure = pair(VN, float)
  const divergence = new THREE.WebGLRenderTarget(VN, VN, float)
  const foam = pair(FN, float)
  const display = new THREE.WebGLRenderTarget(FN, FN, {
    type: THREE.UnsignedByteType,
    format: THREE.RGBAFormat,
    colorSpace: THREE.SRGBColorSpace,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    depthBuffer: false,
  })
  display.texture.colorSpace = THREE.SRGBColorSpace

  const vTexel = new THREE.Vector2(1 / VN, 1 / VN)
  const fTexel = new THREE.Vector2(1 / FN, 1 / FN)
  const v2 = () => new THREE.Vector2()
  const mat = (fragmentShader, uniforms) =>
    new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, blending: THREE.NoBlending })
  const u = (value) => ({ value })

  const zeroMat = mat(ZERO, {})
  const scaleMat = mat(SCALE, { uSource: u(null), uScale: u(0) })
  const advectVel = mat(ADVECT_VELOCITY, {
    uVelocity: u(null), uTexel: u(vTexel), uDt: u(0), uDamping: u(0), uViscosity: u(0),
    uLand: u(v2()), uDir: u(new THREE.Vector2(0, -1)), uJetSpeed: u(0), uJetLength: u(0.02), uJetWidth: u(0.01), uJetMix: u(0), uJetSpread: u(0),
    uWakeA: u(v2()), uB: u(v2()), uMotion: u(v2()), uDragRadius: u(0.05), uDragMix: u(0),
  })
  const divMat = mat(DIVERGENCE, {
    uVelocity: u(null), uTexel: u(vTexel), uLand: u(v2()), uDir: u(new THREE.Vector2(0, -1)),
    uSourceRadius: u(0.03), uSource: u(0), uSink: u(0), uForward: u(0), uForwardRadius: u(0.03),
  })
  const pressureMat = mat(PRESSURE, { uPressure: u(null), uDivergence: u(null), uTexel: u(vTexel) })
  const gradMat = mat(GRADIENT, { uPressure: u(null), uVelocity: u(null), uTexel: u(vTexel) })
  const advectFoam = mat(ADVECT_FOAM, {
    uFoam: u(null), uVelocity: u(null), uVelTexel: u(vTexel), uDt: u(0),
    uLandA: u(v2()), uLand: u(v2()), uDir: u(new THREE.Vector2(0, -1)), uA: u(v2()), uB: u(v2()),
    uJetLength: u(0.02), uJetWidth: u(0.01), uDeposit: u(0), uDive: u(0), uLayer: u(0), uCut: u(0), uCutRadius: u(0.01), uThin: u(0), uCrisp: u(0),
  })
  const displayMat = mat(DISPLAY, {
    uFoam: u(null), uCrema: u(cremaTexture), uFoamTexel: u(fTexel), uSoft: u(0.07), uThreshold: u(FOAM_THRESHOLD), uGapWidth: u(3), uGapMin: u(0.01),
  })
  const materials = [zeroMat, scaleMat, advectVel, divMat, pressureMat, gradMat, advectFoam, displayMat]

  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), zeroMat)
  quad.frustumCulled = false
  scene.add(quad)

  const pass = (material, target) => {
    quad.material = material
    renderer.setRenderTarget(target)
    renderer.render(scene, camera)
  }
  const withState = (fn) => {
    const prevTarget = renderer.getRenderTarget()
    const prevAutoClear = renderer.autoClear
    const prevXr = renderer.xr.enabled
    renderer.autoClear = false
    renderer.xr.enabled = false
    try {
      fn()
    } finally {
      renderer.setRenderTarget(prevTarget)
      renderer.autoClear = prevAutoClear
      renderer.xr.enabled = prevXr
    }
  }
  const zero = (target) => pass(zeroMat, target)
  const renderDisplay = () => {
    const dm = displayMat.uniforms
    dm.uFoam.value = foam.read.texture
    dm.uSoft.value = T.edgeSoftness
    dm.uGapWidth.value = T.gapWidth * (FN / 1024) // same on-screen width on the smaller (phone) field
    dm.uGapMin.value = T.gapMin
    pass(displayMat, display)
  }

  let clock = 0
  let lastPour = -Infinity
  let lastCut = -Infinity
  let poured = 0
  let needsDisplay = true
  let settled = true
  let lastLand = null

  const resetVelocity = () => {
    for (const t of [velocity.read, velocity.write, pressure.read, pressure.write, divergence]) zero(t)
  }

  /** Clears to plain crema. */
  function reset() {
    withState(() => {
      resetVelocity()
      zero(foam.read)
      zero(foam.write)
      renderDisplay()
    })
    lastPour = -Infinity
    poured = 0
    settled = true
    needsDisplay = false
    lastLand = null
  }

  /**
   * One frame. `pour` comes from the pour controller (null when nothing is pouring):
   *   { a, b: spout path this frame (uv), vel (uv/s), netSpeed (uv/s, averaged so wiggles don't count as
   *     fast), flow 0..1 (hold build-up × wiggle thinning), down (unit uv toward the bottom of the screen),
   *     layer 0|1, cut (cut mode: no milk, the tip drags and scrapes), trailing }
   * Returns true when the display texture changed.
   */
  function step(dt, pour) {
    dt = Math.min(Math.max(dt, 1 / 240), 1 / 30)
    clock += dt
    const pouring = !!pour && pour.flow > 0.002
    if (pouring) lastPour = clock
    else lastLand = null
    const since = clock - lastPour
    if (since > SETTLE_SECONDS) {
      if (!settled) {
        settled = true
        withState(resetVelocity)
      }
      if (needsDisplay) {
        withState(renderDisplay)
        needsDisplay = false
        return true
      }
      return false
    }
    settled = false

    if (pouring) poured += pour.flow * dt
    const budget = poured < POUR_BUDGET ? 1 : Math.max(0.25, 1 - (poured - POUR_BUDGET) / POUR_BUDGET)
    const flow = pouring ? pour.flow * budget : 0
    const cutting = pouring && !!pour.cut

    // Speed: slow = full crescents; fast = a thin stream that drags and cuts. A quick move down the screen
    // is a pull-through right away; sideways wiggles never count as fast.
    const down = pour?.down ?? [0, -1]
    const iv = pouring ? pour.vel : [0, 0]
    const ivLen = Math.hypot(iv[0], iv[1])
    const downInst = Math.max(0, iv[0] * down[0] + iv[1] * down[1])
    const sp = pouring ? smoothstep(0.1, 1.2, Math.max(pour.netSpeed, downInst * 0.85)) : 0
    const fast = smoothstep(0.5, 1, sp)
    // Cut mode: strength grows with the drag speed (faster = longer, stronger pull).
    const cs = cutting ? smoothstep(0.03, 0.9, ivLen) : 0
    if (pour?.trailing || fast > 0.3 || cs > 0.2) lastCut = clock
    const slow = 1 - (1 - T.fastFoam) * sp

    // Pour direction: down the screen, leaning toward the cursor's motion (wiggles swing the jet).
    const lean = ivLen > 1e-4 ? (T.lean * smoothstep(0.05, 0.5, ivLen) * (1 - fast)) / ivLen : 0
    let dir = [down[0] + iv[0] * lean, down[1] + iv[1] * lean]
    const dl = Math.hypot(dir[0], dir[1]) || 1
    dir = [dir[0] / dl, dir[1] / dl]
    const a = pour?.a ?? [-1, -1]
    const b = pour?.b ?? [-1, -1]
    const land = [b[0] + dir[0] * T.landAhead, b[1] + dir[1] * T.landAhead]
    const landA = lastLand ?? land
    lastLand = pouring ? land : null

    const deposit = cutting || pour?.trailing ? 0 : T.foam * flow * slow
    const jet = cutting ? 0 : 1
    const along = ivLen > 1e-4 ? (downInst / ivLen) * (1 - fast) : 0
    const damping =
      (cutting ? T.dampCutting : pouring && !pour.trailing ? T.dampPouring : T.dampPouring + (T.dampSettled - T.dampPouring) * smoothstep(0, T.dampRamp, since)) +
      (!pouring || pour.trailing ? T.dampCut * (1 - smoothstep(0.15, 0.6, clock - lastCut)) : 0)
    const back = ivLen > 1e-4 ? (cutting ? T.cutWake * cs : T.wake * fast) / ivLen : 0
    const wakeA = [a[0] - iv[0] * back, a[1] - iv[1] * back]
    const forward = pouring && !cutting && !pour.trailing ? T.volume * flow * (1 - 0.9 * sp) : 0
    const sink = (forward * 0.6 * (T.volumeRadius * VN) ** 2) / (WALL * VN) ** 2

    withState(() => {
      const av = advectVel.uniforms
      av.uVelocity.value = velocity.read.texture
      av.uDt.value = dt
      av.uDamping.value = damping
      av.uViscosity.value = T.viscosity
      av.uLand.value.set(land[0], land[1])
      av.uDir.value.set(dir[0], dir[1])
      av.uJetSpeed.value = T.jetSpeed * VN * (0.4 + 0.6 * flow)
      av.uJetLength.value = T.jetLength
      av.uJetWidth.value = T.jetWidth * (0.7 + 0.3 * flow)
      av.uJetMix.value = pouring && !pour.trailing ? T.jetMix * flow * (1 - 0.9 * sp) * jet : 0
      av.uJetSpread.value = T.jetSpread
      av.uWakeA.value.set(wakeA[0], wakeA[1])
      av.uB.value.set(b[0], b[1])
      // Drag: along "down" it follows the cursor right away (moving down, the pull-through); sideways it
      // uses the averaged motion, so quick wiggles don't stir the surface into swirls.
      const mp = T.motionPush + T.follow * along
      const nv = pouring ? pour.netVel ?? iv : [0, 0]
      const dvel = iv[0] * down[0] + iv[1] * down[1]
      const nside = [nv[0] - (nv[0] * down[0] + nv[1] * down[1]) * down[0], nv[1] - (nv[0] * down[0] + nv[1] * down[1]) * down[1]]
      // Cut mode: the surface follows the tip itself, in a thin path.
      const drag = cutting ? iv : [down[0] * dvel + nside[0], down[1] * dvel + nside[1]]
      const push = cutting ? T.cutPush * (0.7 + 0.5 * cs) : mp
      av.uMotion.value.set(drag[0] * VN * push, drag[1] * VN * push)
      av.uDragRadius.value = Math.max(cutting ? T.cutWidth : T.dragWidth * (1 - 0.3 * fast), 2.5 / VN)
      av.uDragMix.value = !pouring
        ? 0
        : cutting
          ? Math.min(1, 0.3 + 0.7 * cs)
          : Math.min(1, Math.sqrt(flow) * (0.15 + 0.85 * smoothstep(0.1, 1.2, ivLen) + 0.5 * along * smoothstep(0.03, 0.3, ivLen))) * (pour.trailing ? 0.4 : 1)
      pass(advectVel, velocity.write)
      velocity.swap()

      const dv = divMat.uniforms
      dv.uVelocity.value = velocity.read.texture
      dv.uLand.value.set(land[0], land[1])
      dv.uDir.value.set(dir[0], dir[1])
      dv.uForward.value = forward
      dv.uForwardRadius.value = T.volumeRadius
      dv.uSourceRadius.value = 0.04
      dv.uSource.value = 0
      dv.uSink.value = sink
      pass(divMat, divergence)

      scaleMat.uniforms.uSource.value = pressure.read.texture
      scaleMat.uniforms.uScale.value = PRESSURE_DECAY
      pass(scaleMat, pressure.write)
      pressure.swap()
      pressureMat.uniforms.uDivergence.value = divergence.texture
      const iterations = VN === 128 ? 16 : PRESSURE_ITERATIONS
      for (let i = 0; i < iterations; i++) {
        pressureMat.uniforms.uPressure.value = pressure.read.texture
        pass(pressureMat, pressure.write)
        pressure.swap()
      }

      gradMat.uniforms.uPressure.value = pressure.read.texture
      gradMat.uniforms.uVelocity.value = velocity.read.texture
      pass(gradMat, velocity.write)
      velocity.swap()

      const af = advectFoam.uniforms
      af.uFoam.value = foam.read.texture
      af.uVelocity.value = velocity.read.texture
      af.uDt.value = dt
      af.uLandA.value.set(landA[0], landA[1])
      af.uLand.value.set(land[0], land[1])
      af.uDir.value.set(dir[0], dir[1])
      af.uA.value.set(a[0], a[1])
      af.uB.value.set(b[0], b[1])
      af.uJetLength.value = T.jetLength * (1 - 0.5 * sp)
      af.uJetWidth.value = Math.max(T.jetWidth * (0.7 + 0.3 * flow) * (1 - 0.6 * sp), 1.5 / FN)
      af.uDeposit.value = pouring ? deposit : 0
      af.uDive.value = 0
      af.uThin.value = pouring && !cutting ? T.reversalThin * (1 - (pour.thin ?? 1)) : 0
      af.uCrisp.value = T.crisp
      af.uLayer.value = pour?.layer ?? 0
      af.uCut.value = cutting ? T.cutScrape * cs : pouring ? T.cut * fast * Math.sqrt(flow) : 0
      af.uCutRadius.value = Math.max(cutting ? T.cutWidth * 0.45 : T.jetWidth * 0.4, 1.5 / FN)
      pass(advectFoam, foam.write)
      foam.swap()

      renderDisplay()
    })
    needsDisplay = false
    return true
  }

  function dispose() {
    for (const t of [velocity.read, velocity.write, pressure.read, pressure.write, divergence, foam.read, foam.write, display]) t.dispose()
    for (const m of materials) m.dispose()
    quad.geometry.dispose()
  }

  return {
    texture: display.texture,
    step,
    reset,
    dispose,
    /** True until the display has been drawn at least once. */
    get needsDisplay() {
      return needsDisplay
    },
  }
}

const HOLD_BUILD = 1.2 // seconds for the flow to build from a gentle start to full
const TAP_FLOW = 0.35 // flow right after pressing (a quick tap = a small dot)
const RELEASE_FADE = 0.12 // seconds for the flow to stop after release
const TRAIL = 0.15 // seconds a fast release keeps cutting in its direction
const NET_TAU = 0.25 // seconds: averaging for the sustained speed (side-to-side wiggles cancel out)
const WIGGLE_MIN_SPEED = 70 // px/s sideways before a reversal counts as a wiggle
const GAP_FLOW = 0.03 // milk left during a reversal gap (the jet keeps pushing)
const PATH_SMOOTH = 45 // 1/s: light smoothing of the pour point's path (gaps curve without kinks)

/**
 * Turns pointer input into a pour. Flow builds over the first ~0.8 s of a hold and stops on release
 * (a fast release keeps a thin cut going for 0.15 s). Every (accepted) horizontal reversal starts a new
 * layer and almost stops the milk for T.gapTime, leaving a real crema band between leaves. Reversals that
 * come too soon or after too little travel are ignored, so fast or jittery wiggles give fewer, cleaner
 * leaves. `cut` = cut mode (no milk; the tip drags and scrapes). Positions are disc UVs; client px are
 * tracked for the stream overlay.
 */
export function createPourController() {
  const s = {
    pressing: false,
    onDisc: false,
    cut: false,
    held: 0,
    flow: 0,
    pos: null,
    framePos: null,
    vel: [0, 0],
    net: [0, 0],
    down: [0, -1],
    pxPerUv: 600,
    layer: 0,
    sideSign: 0,
    sideTravel: 0,
    sinceReversal: 1, // seconds since the last accepted reversal
    gap: 0, // seconds left in the current reversal gap
    raw: null, // unsmoothed pour point (uv)
    trail: 0,
    client: [0, 0],
    lastClient: null,
    clientVel: [0, 0],
  }

  return {
    /** `down`: unit uv toward the bottom of the screen; `pxPerUv`: screen px per uv at the press point. */
    press(uv, client, { down, pxPerUv, cut = false } = {}) {
      s.pressing = true
      s.onDisc = !!uv
      s.cut = cut
      s.held = 0
      s.trail = 0
      s.layer = 1 - s.layer // each new pour is a new layer
      s.sideSign = 0
      s.sideTravel = 0
      s.gap = 0
      s.sinceReversal = 1
      if (down) s.down = down
      if (pxPerUv) s.pxPerUv = pxPerUv
      if (uv) {
        s.pos = uv
        s.raw = uv
        s.framePos = uv
        s.vel = [0, 0]
        s.net = [0, 0]
      }
      s.client = client
      s.lastClient = client
      s.clientVel = [0, 0]
    },
    move(uv, client) {
      if (!s.pressing) return
      if (uv && !s.onDisc) {
        s.framePos = uv // re-entering the coffee: don't bridge the gap
        s.pos = uv
      }
      s.onDisc = !!uv
      if (uv) s.raw = uv
      s.client = client
    },
    /** Switch between pouring and cutting mid-gesture. Back to pouring = a fresh pour (new layer, flow rebuilds). */
    setCut(cut) {
      if (cut === s.cut) return
      s.cut = cut
      if (!cut && s.pressing) {
        s.layer = 1 - s.layer
        s.held = 0
        s.flow = 0
      }
    },
    get pressing() {
      return s.pressing
    },
    release() {
      if (!s.pressing) return
      s.pressing = false
      if (s.onDisc && Math.hypot(s.net[0], s.net[1]) > 0.45) s.trail = TRAIL
    },
    /** Advance one frame; returns the pour for the fluid (or null) plus the stream's state. */
    update(dt) {
      dt = Math.min(Math.max(dt, 1 / 240), 1 / 20)
      const trailing = !s.pressing && s.trail > 0
      if (trailing) {
        s.trail -= dt
        s.pos = [s.pos[0] + s.net[0] * dt, s.pos[1] + s.net[1] * dt]
        s.client = [s.client[0] + s.clientVel[0] * dt, s.client[1] + s.clientVel[1] * dt]
      }
      if (s.pressing) s.held += dt
      if (s.pressing && s.raw && s.pos) {
        const ks = 1 - Math.exp(-dt * PATH_SMOOTH)
        s.pos = [s.pos[0] + (s.raw[0] - s.pos[0]) * ks, s.pos[1] + (s.raw[1] - s.pos[1]) * ks]
      }

      const holding = s.pressing && s.onDisc
      const target = holding ? TAP_FLOW + (1 - TAP_FLOW) * smoothstep(0, HOLD_BUILD, s.held) : trailing ? 0.5 * (s.trail / TRAIL) : 0
      s.flow = target >= s.flow ? target : Math.max(target, s.flow - dt / RELEASE_FADE)
      if (s.cut && holding) s.flow = 1

      const k = 1 - Math.exp(-dt * 22)
      const kn = 1 - Math.exp(-dt / NET_TAU)
      if (s.pos && s.framePos && !trailing) {
        const raw = [(s.pos[0] - s.framePos[0]) / dt, (s.pos[1] - s.framePos[1]) / dt]
        s.vel = [s.vel[0] + (raw[0] - s.vel[0]) * k, s.vel[1] + (raw[1] - s.vel[1]) * k]
        s.net = [s.net[0] + (raw[0] - s.net[0]) * kn, s.net[1] + (raw[1] - s.net[1]) * kn]
      }
      if (s.lastClient && !trailing) {
        s.clientVel = [
          s.clientVel[0] + ((s.client[0] - s.lastClient[0]) / dt - s.clientVel[0]) * k,
          s.clientVel[1] + ((s.client[1] - s.lastClient[1]) / dt - s.clientVel[1]) * k,
        ]
      }
      const netSpeed = Math.hypot(s.net[0], s.net[1])

      // Wiggles: an accepted horizontal reversal starts a new layer and a short gap with almost no milk.
      const side = Math.abs(s.clientVel[0])
      s.sinceReversal += dt
      s.gap = Math.max(0, s.gap - dt)
      if (holding && !s.cut && s.lastClient) {
        s.sideTravel += Math.abs(s.client[0] - s.lastClient[0])
        if (side > WIGGLE_MIN_SPEED) {
          const sign = Math.sign(s.clientVel[0])
          const minTravel = T.minSwing * 0.984 * s.pxPerUv // fraction of the cup's diameter, in px
          if (s.sideSign && sign !== s.sideSign && s.sideTravel > minTravel && s.sinceReversal > T.minReversal) {
            s.layer = 1 - s.layer
            s.sideTravel = 0
            s.sinceReversal = 0
            s.gap = T.gapTime
          }
          s.sideSign = sign
        }
      }
      const thin = s.gap > 0 ? GAP_FLOW : 1

      const a = s.framePos ?? s.pos
      const b = s.pos
      s.framePos = s.pos
      s.lastClient = s.client
      const active = s.onDisc || trailing
      const pour =
        b && s.flow > 0.002 && active
          ? { a, b, vel: trailing ? s.net : s.vel, netVel: s.net, netSpeed: trailing ? Math.max(netSpeed, 1) : netSpeed, flow: s.flow * thin, thin, down: s.down, layer: s.layer, cut: s.cut, trailing }
          : null
      // Stream: from above, through the spout (cursor), down to where the milk lands. Thinner when fast.
      const streamThin = 1 - 0.7 * smoothstep(0.1, 1.2, netSpeed)
      return {
        pour,
        stream: {
          x: s.client[0],
          y: s.client[1] + (pour && !s.cut ? 0.04 * s.pxPerUv : 0),
          flow: active && !s.cut ? s.flow * streamThin : 0,
          cut: s.pressing && s.cut && s.onDisc, // show the pitcher-tip marker instead of a stream
        },
      }
    },
  }
}
