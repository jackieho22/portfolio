// Intro (a plain script, not part of the app bundle, so it starts while the page is still loading):
// a full-screen espresso crema surface; a thick milk spiral swirls out from the center and reveals
// the site underneath. Shown on every load of the home page (refresh included), on the first load of a visit
// for other pages (sessionStorage), and again whenever "jackie ho" is clicked (replayIntro).
//
// index.html paints a plain crema layer (#intro) before any JS runs, so the page never flashes first, and
// decides whether to show it at all (html.intro). This takes over that layer: a WebGL shader (2D canvas
// fallback), waits for the essentials, plays the reveal, then removes itself.

(function () {
const DURATION = 1.45 // s, the spiral reveal
const FADE_OUT = 150 // ms, last bits of crema in the corners
// Reduced motion only (the spiral starts right away): how long the still crema shows before the crossfade.
const MIN_SHOW = 600 // ms, even when everything is cached
const MAX_WAIT = 4000 // ms: start the reveal (or the reduced-motion crossfade) by then, whatever is still loading
const REDUCED_FADE = 300 // ms

// Ease in-out: a little slow from the center, quick through the middle, easing at the end.
const ease = (t) => (1 - Math.cos(Math.PI * t)) / 2

const VERT = `attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }`

const FRAG = `
precision highp float;
uniform vec2 uRes;
uniform float uTime;  // s, for the shimmer and the rim wobble
uniform float uE;     // eased reveal progress 0..1 (0 = no spiral yet)
uniform float uDpr;

const float PI = 3.14159265;
const vec3 C_CENTER = vec3(0.788, 0.541, 0.278); // #C98A47
const vec3 C_MID    = vec3(0.722, 0.447, 0.184); // #B8722F
const vec3 C_EDGE   = vec3(0.478, 0.259, 0.098); // #7A4219
const vec3 C_DARK   = vec3(0.361, 0.188, 0.071); // #5C3012
const vec3 C_LIGHT  = vec3(0.910, 0.706, 0.471); // #E8B478
const vec3 C_MILK   = vec3(0.984, 0.965, 0.933); // #FBF6EE
const vec3 C_TAN    = vec3(0.902, 0.788, 0.643); // #E6C9A4

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
}
float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++) { v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }

vec3 crema(vec2 p, float r, float R, float th) {
  float d = r / R;
  vec3 col = mix(C_CENTER, C_MID, smoothstep(0.0, 0.45, d));
  col = mix(col, C_EDGE, smoothstep(0.45, 1.0, d));
  // faint darker "tiger stripes", swirling around the center
  float s = fbm(vec2(th * 2.0 + d * 4.5 + 0.1 * sin(uTime * 0.2), d * 7.0) * 1.8 + vec2(0.0, uTime * 0.015));
  col = mix(col, C_DARK, smoothstep(0.58, 0.8, s) * 0.08);
  // fine speckles
  vec2 cell = floor(gl_FragCoord.xy / (1.7 * uDpr));
  float h = hash(cell);
  col = mix(col, C_DARK, step(0.982, h) * 0.32);
  col = mix(col, C_LIGHT, step(h, 0.014) * 0.28);
  col *= 0.985 + 0.03 * hash(cell + 7.0);
  // very slow shimmer
  col *= 1.0 + 0.022 * sin(uTime * 0.9 + fbm(p / R * 3.0 + uTime * 0.05) * 6.0);
  return col;
}

void main() {
  vec2 p = gl_FragCoord.xy - uRes * 0.5;
  float r = length(p);
  float R = length(uRes * 0.5);
  float th = atan(p.y, p.x);
  vec3 col = crema(p, r, R, th);
  float alpha = 1.0;

  if (uE > 0.0) {
    // One thick Archimedean arm: radius = pitch * phi (phi in turns), turning as it grows.
    float T = 1.75;                       // turns visible on screen
    float pitch = R / T;
    float tip = uE * (T + 0.9) + 0.015;   // the arm keeps going past the edge while it thickens
    float spin = uE * 0.35;               // the whole swirl rotates a little as it expands
    float thN = fract(-th / (2.0 * PI) - spin + 1.0); // clockwise on screen
    // thickness: a small dot at first, then thick, then thick enough that the turns close up
    float f = mix(0.035, 0.72, pow(uE, 1.8)); // the turns close up (f > ~0.62) only near the end
    float sd = 1e9;
    float hwNear = 0.0; // half-width of the nearest arm, for the gap between turns
    float k0 = floor(r / pitch - thN);
    for (int j = -1; j <= 1; j++) {
      float phi = thN + k0 + float(j);
      if (phi < 0.0 || phi > tip) continue;
      float rc = pitch * phi;
      float hw = pitch * f * (0.8 + 0.2 * clamp(phi / max(tip, 0.001), 0.0, 1.0));
      hw += (noise(vec2(th * 2.5 + phi * 5.0, uTime * 0.6)) - 0.5) * 7.0 * uDpr; // organic wobble
      // round cap at the growing tip
      float arc = (tip - phi) * 2.0 * PI * max(rc, hw);
      float c = clamp(arc / hw, 0.0, 1.0);
      hw *= sqrt(1.0 - (1.0 - c) * (1.0 - c));
      float s1 = abs(r - rc) - hw;
      if (s1 < sd) { sd = s1; hwNear = hw; }
    }
    // the first dot of milk at the center
    sd = min(sd, r - pitch * f * 0.8 * clamp(uE * 40.0, 0.0, 1.0));

    // milk rim on the arm's edge: creamy white microfoam, a soft tan band, then crema
    float rim = 11.0 * uDpr;
    vec3 rimCol = mix(C_MILK, C_TAN, smoothstep(rim * 0.5, rim, sd));
    // where two turns are about to meet, the rims would leave ghost lines: let them fade as the gap closes
    float gap = pitch - 2.0 * hwNear;
    float rimOn = smoothstep(rim * 0.6, rim * 2.6, gap) * step(0.0, gap) + step(gap, 0.0) * 0.0;
    col = mix(col, mix(rimCol, col, smoothstep(rim, rim + 4.0 * uDpr, sd)), rimOn);
    alpha = smoothstep(-0.8 * uDpr, 0.8 * uDpr, sd); // inside the arm: the page shows through
  }
  gl_FragColor = vec4(col * alpha, alpha);
}`

function webgl(canvas) {
  const gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false })
  if (!gl) return null
  const sh = (type, src) => {
    const s = gl.createShader(type)
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s))
    return s
  }
  try {
    const prog = gl.createProgram()
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT))
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog))
    gl.useProgram(prog)
    const buf = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buf)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const a = gl.getAttribLocation(prog, 'a')
    gl.enableVertexAttribArray(a)
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
    const u = (n) => gl.getUniformLocation(prog, n)
    const U = { res: u('uRes'), time: u('uTime'), e: u('uE'), dpr: u('uDpr') }
    return {
      draw(time, e, dpr) {
        gl.viewport(0, 0, canvas.width, canvas.height)
        gl.uniform2f(U.res, canvas.width, canvas.height)
        gl.uniform1f(U.time, time)
        gl.uniform1f(U.e, e)
        gl.uniform1f(U.dpr, dpr)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
      },
    }
  } catch (err) {
    console.warn('Intro: WebGL shader failed, using the 2D fallback.', err)
    return null
  }
}

// 2D fallback: the crema (gradient + speckles, drawn once) and a circular reveal with the milk rim.
function canvas2d(canvas) {
  const ctx = canvas.getContext('2d')
  let crema = null
  const paint = () => {
    crema = document.createElement('canvas')
    crema.width = canvas.width
    crema.height = canvas.height
    const g = crema.getContext('2d')
    const w = crema.width
    const h = crema.height
    const R = Math.hypot(w, h) / 2
    const grad = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, R)
    grad.addColorStop(0, '#C98A47')
    grad.addColorStop(0.45, '#B8722F')
    grad.addColorStop(1, '#7A4219')
    g.fillStyle = grad
    g.fillRect(0, 0, w, h)
    for (let i = 0; i < (w * h) / 220; i++) {
      g.fillStyle = Math.random() < 0.55 ? 'rgba(92,48,18,0.3)' : 'rgba(232,180,120,0.25)'
      g.fillRect(Math.random() * w, Math.random() * h, 1.6, 1.6)
    }
  }
  return {
    draw(_time, e, dpr) {
      if (!crema || crema.width !== canvas.width || crema.height !== canvas.height) paint()
      const w = canvas.width
      const h = canvas.height
      ctx.globalCompositeOperation = 'source-over'
      ctx.clearRect(0, 0, w, h)
      ctx.drawImage(crema, 0, 0)
      if (e <= 0) return
      const r = e * (Math.hypot(w, h) / 2) * 1.02
      const rim = 11 * dpr
      ctx.lineWidth = 4 * dpr
      ctx.strokeStyle = '#E6C9A4'
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, r + rim, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = '#FBF6EE'
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, r + rim - 2 * dpr, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalCompositeOperation = 'destination-out'
      ctx.beginPath()
      ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2)
      ctx.fill()
    },
  }
}

// What the first screen needs before the reveal: fonts, plus (on the home page) the mug rendered with its
// latte-art photo — LatteMug sets window.__mugReady and fires 'mug-ready' — or, elsewhere, the page's images.
function essentialsLoaded(home) {
  const fonts = document.fonts ? document.fonts.ready : Promise.resolve()
  const page =
    home
      ? new Promise((res) => (window.__mugReady ? res() : window.addEventListener('mug-ready', res, { once: true })))
      : new Promise((res) => (document.readyState === 'complete' ? res() : window.addEventListener('load', res, { once: true })))
  return Promise.all([fonts, page])
}

let running = false
let freeze = () => {}

/**
 * Replays the intro over the page, for the header's "jackie ho" link (which then goes to the home page).
 * Call it before navigating. Returns false if it's already playing.
 */
function replayIntro() {
  if (running) return false
  const html = document.documentElement
  const layer = document.createElement('div')
  layer.id = 'intro'
  layer.setAttribute('aria-hidden', 'true')
  document.body.insertBefore(layer, document.getElementById('root'))
  html.classList.add('intro')
  // Coming from another page, the home page mounts a fresh mug: wait for that one to be ready.
  if (location.pathname !== '/') window.__mugReady = false
  runIntro({ home: true })
  return true
}

function runIntro({ home = location.pathname === '/' } = {}) {
  const html = document.documentElement
  const layer = document.getElementById('intro')
  if (!layer || !html.classList.contains('intro')) {
    layer?.remove()
    return
  }
  running = true
  const t0 = performance.now()
  const root = document.getElementById('root')
  root?.setAttribute('aria-busy', 'true')
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // Lock scrolling (including the home page's smooth scroller, which listens on window) while it plays.
  const block = (e) => {
    e.preventDefault()
    e.stopPropagation()
  }
  const keys = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' ', 'Spacebar'])
  const blockKeys = (e) => keys.has(e.key) && block(e)
  window.addEventListener('wheel', block, { capture: true, passive: false })
  window.addEventListener('touchmove', block, { capture: true, passive: false })
  window.addEventListener('keydown', blockKeys, { capture: true })

  let finished = false
  let skipped = false
  let raf = 0
  let renderer = null
  let canvas = null
  let dpr = 1
  let revealStart = null

  const finish = () => {
    if (finished) return
    finished = true
    cancelAnimationFrame(raf)
    window.removeEventListener('wheel', block, { capture: true })
    window.removeEventListener('touchmove', block, { capture: true })
    window.removeEventListener('keydown', blockKeys, { capture: true })
    window.removeEventListener('pointerdown', skip, { capture: true })
    window.removeEventListener('keydown', skip, { capture: true })
    window.removeEventListener('resize', size)
    if (html.classList.contains('intro')) {
      html.classList.remove('intro')
      window.dispatchEvent(new Event('intro-done'))
    }
    root?.removeAttribute('aria-busy')
    layer.remove()
    running = false
  }
  const fadeAway = (ms) => {
    layer.style.transition = `opacity ${ms}ms ease`
    layer.style.opacity = '0'
    layer.style.pointerEvents = 'none'
    html.classList.remove('intro') // scrolling and the page's pointer UI come back as it fades
    window.dispatchEvent(new Event('intro-done')) // pages can start their own entrance now
    setTimeout(finish, ms + 20)
  }

  // Click, tap or any key: straight to the end.
  function skip(e) {
    if (skipped) return
    skipped = true
    if (e.type === 'keydown') e.preventDefault()
    fadeAway(FADE_OUT)
  }
  window.addEventListener('pointerdown', skip, { capture: true })
  window.addEventListener('keydown', skip, { capture: true })

  const ready = Promise.race([
    Promise.all([essentialsLoaded(home), new Promise((r) => setTimeout(r, MIN_SHOW - (performance.now() - t0)))]),
    new Promise((r) => setTimeout(r, MAX_WAIT)),
  ])

  if (reduced) {
    // No spiral: the crema, then a quick crossfade to the page.
    ready.then(() => !skipped && fadeAway(REDUCED_FADE))
    return
  }

  canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block'
  function size() {
    dpr = Math.min(1.5, window.devicePixelRatio || 1) // a full-screen shader: 1.5x is plenty for crema
    canvas.width = Math.round(window.innerWidth * dpr)
    canvas.height = Math.round(window.innerHeight * dpr)
  }
  size()
  window.addEventListener('resize', size)
  renderer = webgl(canvas) || canvas2d(canvas)
  renderer.draw(0, 0, dpr)
  layer.appendChild(canvas)
  layer.style.background = 'transparent' // the canvas draws the crema (and lets the page show through)

  // The swirl starts as soon as the page under it is ready to be seen. On the home page that's the mug:
  // LatteMug fires 'mug-ready' once its shaders are compiled, the latte photo is on the GPU and it has drawn
  // a couple of frames, so none of that one-off work lands mid-swirl (it caused a ~180ms freeze). The crema
  // keeps shimmering meanwhile; MAX_WAIT caps the wait. Other pages start right away.
  const go = () => {
    if (revealStart !== null || skipped) return
    revealStart = performance.now()
    performance.mark('intro:reveal-start') // visible in DevTools performance profiles
  }
  if (home && !window.__mugReady) {
    window.addEventListener('mug-ready', go, { once: true })
    setTimeout(go, MAX_WAIT)
  } else go()

  const frame = (now) => {
    if (finished || skipped) return
    let e = 0
    if (revealStart !== null) {
      const t = Math.min(1, (now - revealStart) / (DURATION * 1000))
      e = ease(t)
      if (t >= 1) {
        performance.mark('intro:reveal-end')
        renderer.draw((now - t0) / 1000, 1, dpr)
        fadeAway(FADE_OUT)
        return
      }
    }
    renderer.draw((now - t0) / 1000, e, dpr)
    raf = requestAnimationFrame(frame)
  }
  raf = requestAnimationFrame(frame)

  // For checking the reveal: window.__introApi.at(0.5) freezes it at that point of the reveal.
  freeze = (t) => {
    skipped = true // stop the loop
    cancelAnimationFrame(raf)
    renderer.draw(1, ease(t), dpr)
  }

}

window.__introApi = { replay: replayIntro, at: (t) => freeze(t) }
runIntro()
})()
