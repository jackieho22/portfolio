// 2D canvas helpers for the coffee surface: crema background, milk brush, and photo cropping.

export const SURFACE_SIZE = 1024

const MILK = '251, 246, 236'
const STAMP_ALPHA = 0.3
const MAX_POOL = 1.9

const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

// Slow strokes pool wider, fast strokes thin out. Speed is in canvas px per ms.
const widthForSpeed = (speed) => 1.6 - 1.15 * smoothstep(0.15, 3, speed)

export function paintCrema(ctx) {
  const size = SURFACE_SIZE
  const c = size / 2

  ctx.save()
  ctx.globalAlpha = 1
  const gradient = ctx.createRadialGradient(c, c, 0, c, c, c)
  gradient.addColorStop(0, '#C98A47')
  gradient.addColorStop(1, '#6F3D19')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size, size)

  // Fine speckle so the crema doesn't look like a flat gradient.
  for (let i = 0; i < 14000; i++) {
    const alpha = 0.04 + Math.random() * 0.16
    ctx.fillStyle = Math.random() < 0.55
      ? `rgba(255, 226, 182, ${alpha})`
      : `rgba(58, 28, 8, ${alpha})`
    ctx.beginPath()
    ctx.arc(Math.random() * size, Math.random() * size, 0.4 + Math.random() * 1.3, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

function makeBrush() {
  const size = 128
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d')
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  gradient.addColorStop(0, `rgba(${MILK}, 1)`)
  gradient.addColorStop(0.45, `rgba(${MILK}, 0.9)`)
  gradient.addColorStop(0.75, `rgba(${MILK}, 0.35)`)
  gradient.addColorStop(1, `rgba(${MILK}, 0)`)
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, size, size)
  return canvas
}

export function createMilkPainter(canvas) {
  const ctx = canvas.getContext('2d')
  const brush = makeBrush()
  const c = SURFACE_SIZE / 2
  let last = null
  let scale = 1

  // Every draw is clipped to the inscribed circle, which is exactly the disc.
  const withClip = (alpha, draw) => {
    ctx.save()
    ctx.beginPath()
    ctx.arc(c, c, c - 2, 0, Math.PI * 2)
    ctx.clip()
    ctx.globalAlpha = alpha
    draw()
    ctx.restore()
  }
  const stamp = (x, y, r) => ctx.drawImage(brush, x - r, y - r, r * 2, r * 2)

  function begin(x, y, time, base) {
    scale = 1.2
    const r = base * scale
    withClip(STAMP_ALPHA, () => stamp(x, y, r))
    last = { x, y, r, time }
  }

  function move(x, y, time, base) {
    if (!last) return begin(x, y, time, base)
    const dist = Math.hypot(x - last.x, y - last.y)
    if (dist < 0.5) return

    const speed = dist / Math.max(time - last.time, 1)
    scale += (widthForSpeed(speed) - scale) * 0.25
    const r = base * scale
    const spacing = Math.max(1, Math.min(last.r, r) * 0.18)
    const steps = Math.ceil(dist / spacing)
    const from = last

    withClip(STAMP_ALPHA, () => {
      for (let i = 1; i <= steps; i++) {
        const t = i / steps
        stamp(from.x + (x - from.x) * t, from.y + (y - from.y) * t, from.r + (r - from.r) * t)
      }
    })
    last = { x, y, r, time }
  }

  // Called every frame: holding still lets the milk pool outward.
  function hold(time, base) {
    if (!last || time - last.time < 90) return false
    scale = Math.min(scale + 0.012, MAX_POOL)
    last.r = base * scale
    withClip(0.06, () => stamp(last.x, last.y, last.r))
    return true
  }

  function end() {
    last = null
  }

  return { begin, move, hold, end }
}

// Loads an image and returns a canvas with a square crop of it: centered by default, or
// crop = { cx, cy, size } where cx/cy are the center as fractions of width/height and size is
// the side as a fraction of width. (The browser has already applied the photo's EXIF rotation.)
export function loadSquarePhoto(url, { crop, maxSize = 2048 } = {}) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      const w = img.naturalWidth
      const h = img.naturalHeight
      const side = crop ? crop.size * w : Math.min(w, h)
      const cx = crop ? crop.cx * w : w / 2
      const cy = crop ? crop.cy * h : h / 2
      const out = Math.min(Math.round(side), maxSize)
      const canvas = document.createElement('canvas')
      canvas.width = canvas.height = out
      canvas.getContext('2d').drawImage(
        img,
        cx - side / 2,
        cy - side / 2,
        side,
        side,
        0,
        0,
        out,
        out,
      )
      resolve(canvas)
    }
    img.onerror = () => reject(new Error(`Could not load ${url}`))
    img.src = url
  })
}
