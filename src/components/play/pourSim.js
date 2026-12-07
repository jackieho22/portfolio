// The Play page's pour, ported from the pour prototype. Runs once per animation frame, outside React:
//   pre → falling (the stream's tip follows scroll) → missed (lands on the table: splash + puddle)
//   ⇄ filling (the mug's opening is under the stream) → done (full: the stream stops, the carafe sets back down)
// The stream is drawn on a fixed, full-screen 2D canvas in page coordinates, so it can run down the left
// lane for the whole page.

import { COFFEE, rgba } from './coffeeColors.js'

const DEG = Math.PI / 180
const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
// Mix two '#RRGGBB' colours.
const mix = (h1, h2, t) => {
  const a = parseInt(h1.slice(1), 16)
  const b = parseInt(h2.slice(1), 16)
  const ch = (s) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t)
  return `rgb(${ch(16)}, ${ch(8)}, ${ch(0)})`
}
// The table line's height in the counter is read from the page (els.table), since it scales on desktop.
const STREAM_ALPHA = 0.85 // the stream is translucent: drawn opaque off-screen, then laid down at this alpha

/**
 * els: { stream (canvas), back (canvas), counter, content (right column), mug (draggable element), puddle, shadow,
 *        line, table, carafe }
 *
 * The 3D mug draws in the app's shared WebGL canvas, which sits behind the page. So the things that must
 * appear *behind* the mug (the table line, its shadow, the puddle) are drawn here on `back`, a fixed canvas
 * behind that one, in page coordinates every frame. Their elements in the page stay (invisible) as the
 * source of their sizes and positions.
 * getCarafe() / getMug(): the scenes' APIs (null until loaded)
 * on: { landed(), done(), dragHintChange(show), state(name) }
 */
export function createPour({ els, getCarafe, getMug, reduced, on }) {
  const ctx = els.stream.getContext('2d')
  const bctx = els.back.getContext('2d')
  // The ribbon's layers (edge -> core) overlap, so they're drawn opaque here and composited once.
  const ribbon = document.createElement('canvas')
  const rctx = ribbon.getContext('2d')
  let dpr = 1
  let L = null // layout, page px
  let state = 'pre'
  let tilt = 0
  let angle = 0
  let pouring = false
  let levelW = 0.2
  let tipY = 0
  let topY = null // the stream's top once it's stopping (done)
  let spoutY0 = 0 // the spout's page height when the pour began
  let stopped = false
  let fill = 0
  let puddleS = 0
  let mugX = 0
  let mugX0 = 0
  let snapTo = null
  let everDragged = false
  let raf = 0
  let prev = performance.now()
  const drops = []

  const pageRect = (el) => {
    const r = el.getBoundingClientRect()
    return { left: r.left + window.scrollX, top: r.top + window.scrollY, width: r.width, height: r.height }
  }

  function sizeStream() {
    dpr = Math.min(2, window.devicePixelRatio || 1)
    els.stream.width = ribbon.width = els.back.width = window.innerWidth * dpr
    els.stream.height = ribbon.height = els.back.height = window.innerHeight * dpr
  }

  function layout() {
    const carafe = getCarafe()
    if (!carafe) return
    const kRect = pageRect(els.counter)
    const cRect = pageRect(els.content)
    // Where the stream falls: just past where the spout sits mid-pour.
    const at45 = carafe.pose(45 * DEG)
    carafe.pose(angle)
    // Desktop: the stream scales with the content (the carafe is 310 Figma px wide); below that, as before.
    const desk = window.matchMedia('(min-width: 1024px)').matches
    const carafeW = els.carafe.clientWidth
    const streamX = at45.x + (desk ? carafeW * 0.0557 : clamp(window.innerWidth * 0.012, 6, 20))
    const table = els.table.offsetTop
    L = { kRect, streamX, streamXLocal: streamX - kRect.left, table, tableY: kRect.top + table, ws: desk ? carafeW / 310 : 1 }

    const mug = getMug()
    if (mug) {
      const m = mug.measure()
      const mw = els.mug.clientWidth
      L.openX = m.openX
      L.rimPx = m.rimPx
      L.mugTop = L.table - m.baseY + 1
      els.mug.style.top = `${L.mugTop}px`
      // Start under the middle of the right column; it can be dragged left until it's under the stream.
      mugX0 = cRect.left + cRect.width / 2 - kRect.left - L.openX
      const alignX = L.streamXLocal - L.openX
      L.minX = alignX - Math.max(30, L.rimPx)
      L.maxX = Math.max(mugX0, Math.min(kRect.width - mw * 0.6, mugX0 + 40))
      if (!everDragged && state !== 'filling' && state !== 'done') mugX = mugX0
      mugX = clamp(mugX, L.minX, L.maxX)
      placeMug()
    }
  }

  function placeMug() {
    els.mug.style.transform = `translateX(${mugX}px)`
  }

  const aligned = () => L?.openX !== undefined && Math.abs(mugX + L.openX - L.streamXLocal) < L.rimPx * 0.55
  const canDrag = () => !!getMug() && (state === 'missed' || state === 'filling' || state === 'done')

  // ---- drag (horizontal only; a vertical swipe stays a scroll) ----
  let drag = null
  const onPointerDown = (e) => {
    if (!canDrag() || (e.pointerType === 'mouse' && e.button !== 0)) return
    drag = { x: e.clientX, y: e.clientY, start: mugX, id: e.pointerId, locked: false }
  }
  const onPointerMove = (e) => {
    if (!drag || e.pointerId !== drag.id) return
    const dx = e.clientX - drag.x
    const dy = e.clientY - drag.y
    if (!drag.locked) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return
      if (Math.abs(dy) > Math.abs(dx)) {
        drag = null // a scroll, not a drag
        return
      }
      drag.locked = true
      els.mug.setPointerCapture(e.pointerId)
      els.mug.dataset.dragging = 'true'
      everDragged = true
      on.dragHintChange?.(false)
    }
    snapTo = null
    mugX = clamp(drag.start + dx, L.minX, L.maxX)
    placeMug()
  }
  const endDrag = () => {
    if (!drag) return
    const wasDrag = drag.locked
    drag = null
    delete els.mug.dataset.dragging
    if (!wasDrag) return
    // Gentle magnet when it's dropped close.
    const off = L.streamXLocal - (mugX + L.openX)
    if (Math.abs(off) < L.rimPx * 1.1) snapTo = mugX + off
  }
  const onKey = (e) => {
    if (!canDrag() || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return
    e.preventDefault()
    everDragged = true
    on.dragHintChange?.(false)
    snapTo = null
    mugX = clamp(mugX + (e.key === 'ArrowRight' ? 24 : -24), L.minX, L.maxX)
    const off = L.streamXLocal - (mugX + L.openX)
    if (Math.abs(off) < L.rimPx * 0.9) snapTo = mugX + off
    placeMug()
  }

  // ---- the stream ----
  function streamXAt(y, sxp, syp, endY, t) {
    const dy = y - syp
    const k = clamp(dy / 120, 0, 1)
    const e = 1 - (1 - k) * (1 - k)
    const base = sxp + (L.streamX - sxp) * e
    if (reduced) return base
    const amp = 2.6 * clamp(dy / 220, 0, 1) * clamp((endY - y) / 160, 0, 1)
    return base + Math.sin(y * 0.012 - t * 5.5) * amp
  }

  // Behind the 3D: the table line (full window width), the mug's soft shadow and the puddle.
  function drawBack(ps) {
    const w = window.innerWidth
    const h = window.innerHeight
    bctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    bctx.clearRect(0, 0, w, h)
    if (!L) return
    const vt = window.scrollY
    const k = L.kRect
    const lineY = k.top + els.line.offsetTop - vt
    if (lineY < -200 || lineY > h + 200) return
    bctx.fillStyle = '#4A4A4A'
    bctx.fillRect(0, lineY, w, 1.5)
    const ellipse = (cx, cy, rx, ry, paint) => {
      bctx.save()
      bctx.translate(cx, cy)
      bctx.scale(rx, ry)
      paint()
      bctx.restore()
    }
    // shadow under the mug
    if (L.openX !== undefined) {
      const sw = els.shadow.offsetWidth / 2
      const sh = els.shadow.offsetHeight / 2
      ellipse(k.left + mugX + L.openX, k.top + els.shadow.offsetTop + sh - vt, sw, sh, () => {
        const g = bctx.createRadialGradient(0, 0, 0, 0, 0, 1)
        g.addColorStop(0, 'rgba(40, 20, 10, 0.26)')
        g.addColorStop(1, 'rgba(40, 20, 10, 0)')
        bctx.fillStyle = g
        bctx.beginPath()
        bctx.arc(0, 0, 1, 0, Math.PI * 2)
        bctx.fill()
      })
    }
    // the puddle: a thin translucent spread, lighter at the edge, with a soft gloss
    if (ps > 0) {
      const pw = (els.puddle.offsetWidth / 2) * ps
      const ph = (els.puddle.offsetHeight / 2) * ps
      ellipse(k.left + L.streamXLocal, k.top + els.puddle.offsetTop + els.puddle.offsetHeight / 2 - vt, pw, ph, () => {
        const g = bctx.createRadialGradient(0, 0, 0, 0, 0, 1)
        g.addColorStop(0, rgba(COFFEE.body, 0.72))
        g.addColorStop(0.45, rgba(COFFEE.body, 0.66))
        g.addColorStop(0.78, rgba(COFFEE.thin, 0.6))
        g.addColorStop(1, rgba(COFFEE.thin, 0))
        bctx.fillStyle = g
        bctx.beginPath()
        bctx.arc(0, 0, 1, 0, Math.PI * 2)
        bctx.fill()
        const hl = bctx.createRadialGradient(-0.16, -0.24, 0, -0.16, -0.24, 0.34)
        hl.addColorStop(0, rgba(COFFEE.highlight, 0.4))
        hl.addColorStop(1, rgba(COFFEE.highlight, 0))
        bctx.fillStyle = hl
        bctx.fill()
      })
    }
  }

  function draw(sxp, syp, startY, endY, t) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight)
    const vt = window.scrollY
    const vb = vt + window.innerHeight
    if (endY > startY + 1) {
      const y0 = Math.max(startY, vt - 20)
      const y1 = Math.min(endY, vb + 20)
      if (y1 > y0) {
        const left = []
        const right = []
        for (let y = y0; ; y += 5) {
          const yy = Math.min(y, y1)
          const dy = yy - syp
          let w = (11 - 3.5 * clamp(dy / 500, 0, 1)) * (L?.ws ?? 1) // thicker near the spout
          if (!reduced) w += Math.sin(yy * 0.05 - t * 13) * 0.55
          if (topY !== null) w *= clamp((yy - startY) / 60, 0.35, 1) // thins as it stops
          const x = streamXAt(yy, sxp, syp, endY, t)
          left.push([x - w / 2, yy - vt])
          right.push([x + w / 2, yy - vt])
          if (yy >= y1) break
        }
        // Translucent amber ribbon: light amber edges -> reddish-brown core, a thin warm highlight down it.
        rctx.setTransform(dpr, 0, 0, dpr, 0, 0)
        rctx.clearRect(0, 0, window.innerWidth, window.innerHeight)
        const band = (frac, color) => {
          rctx.fillStyle = color
          rctx.beginPath()
          for (let i = 0; i < left.length; i++) {
            const cx = (left[i][0] + right[i][0]) / 2
            const hw = ((right[i][0] - left[i][0]) / 2) * frac
            if (i) rctx.lineTo(cx - hw, left[i][1])
            else rctx.moveTo(cx - hw, left[i][1])
          }
          for (let i = right.length - 1; i >= 0; i--) {
            const cx = (left[i][0] + right[i][0]) / 2
            const hw = ((right[i][0] - left[i][0]) / 2) * frac
            rctx.lineTo(cx + hw, right[i][1])
          }
          rctx.closePath()
          rctx.fill()
        }
        band(1, COFFEE.thin)
        band(0.8, mix(COFFEE.thin, COFFEE.body, 0.6))
        band(0.55, COFFEE.body)
        // rounded falling tip
        if (state === 'falling' && endY < vb + 20) {
          rctx.fillStyle = COFFEE.body
          rctx.beginPath()
          rctx.arc(streamXAt(endY, sxp, syp, endY, t), endY - vt, 4.2, 0, Math.PI * 2)
          rctx.fill()
        }
        rctx.strokeStyle = rgba(COFFEE.highlight, 0.7)
        rctx.lineWidth = 1.1
        rctx.beginPath()
        left.forEach((p, i) => {
          const x = p[0] + (right[i][0] - p[0]) * 0.3
          if (i) rctx.lineTo(x, p[1])
          else rctx.moveTo(x, p[1])
        })
        rctx.stroke()
        ctx.save()
        ctx.setTransform(1, 0, 0, 1, 0, 0)
        ctx.globalAlpha = STREAM_ALPHA
        ctx.drawImage(ribbon, 0, 0)
        ctx.restore()
      }
    }
    // splash drops: small translucent amber beads with a tiny highlight
    for (const d of drops) {
      if (d.y < vt - 10 || d.y > vb + 10) continue
      const a = clamp(d.life * 2.5, 0, 1)
      ctx.globalAlpha = a * 0.72
      ctx.fillStyle = COFFEE.thin
      ctx.beginPath()
      ctx.arc(d.x, d.y - vt, d.r, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = COFFEE.body
      ctx.beginPath()
      ctx.arc(d.x, d.y - vt, d.r * 0.6, 0, Math.PI * 2)
      ctx.fill()
      ctx.globalAlpha = a * 0.8
      ctx.fillStyle = COFFEE.highlight
      ctx.beginPath()
      ctx.arc(d.x - d.r * 0.3, d.y - vt - d.r * 0.3, Math.max(0.5, d.r * 0.3), 0, Math.PI * 2)
      ctx.fill()
    }
    ctx.globalAlpha = 1
  }

  function setState(next) {
    if (next === state) return
    state = next
    on.state?.(next)
  }

  // ---- one frame ----
  function frame(now) {
    raf = requestAnimationFrame(frame)
    const dt = Math.min(0.05, (now - prev) / 1000)
    const t = now / 1000
    prev = now
    const carafe = getCarafe()
    if (!carafe) return
    if (!L || (L.openX === undefined && getMug())) layout()
    if (!L) return

    // Carafe: tilts in as you start scrolling, more as the stream falls and the mug fills; sets back down
    // once the mug is full and the stream has stopped. (Before that it never un-tilts.)
    const docH = document.documentElement.scrollHeight
    const vh = window.innerHeight
    // (+4 px: the last few pixels of scroll count as the bottom, so the stream always lands.)
    const P = clamp((window.scrollY + 4) / Math.max(1, docH - vh), 0, 1)
    tilt = Math.max(tilt, clamp(window.scrollY / 180, 0, 1))
    const target = stopped ? 0 : (30 * tilt + 55 * (pouring ? clamp((tipY - spoutY0) / (L.tableY - spoutY0), 0, 1) : 0) + 8 * fill) * DEG
    angle += (target - angle) * (reduced ? 1 : Math.min(1, dt * (stopped ? 2.2 : 6)))
    const sp = carafe.pose(angle)
    if (!pouring && sp.worldY <= levelW) {
      pouring = true
      spoutY0 = sp.y
    }
    if (pouring && !stopped) levelW = Math.min(levelW, sp.worldY + 0.015)
    carafe.setLevel(levelW)

    // The stream's tip follows scroll, so it reaches the table at the bottom of the page.
    if (pouring && state === 'pre') {
      setState('falling')
      tipY = sp.y
    }
    let endY = tipY
    if (state === 'falling') {
      const goal = sp.y + (L.tableY - sp.y) * P
      tipY = reduced ? Math.max(tipY, goal) : Math.max(tipY, Math.min(goal, tipY + 1500 * dt))
      if (tipY >= L.tableY - 0.5) {
        tipY = L.tableY
        setState('missed')
        on.landed?.()
        setTimeout(() => !everDragged && on.dragHintChange?.(true), 900)
      }
      endY = tipY
    }
    const mug = getMug()
    if (mug && (state === 'missed' || state === 'filling')) {
      if (snapTo !== null) {
        mugX += (snapTo - mugX) * Math.min(1, dt * 10)
        if (Math.abs(snapTo - mugX) < 0.5) {
          mugX = snapTo
          snapTo = null
        }
        placeMug()
      }
      setState(aligned() ? 'filling' : 'missed')
    }
    const surfaceY = mug && L.mugTop !== undefined ? L.kRect.top + L.mugTop + mug.measure().surfaceY : L.tableY
    if (state === 'missed') {
      endY = L.tableY
      puddleS = Math.min(1, puddleS + dt / 4)
    }
    if (state === 'filling') {
      endY = surfaceY
      fill = Math.min(1, fill + dt / 3.4)
      mug.setFill(fill)
      if (fill >= 1) {
        setState('done')
        topY = Math.max(sp.y, window.scrollY - 40) // retract from the top of what's on screen
        on.done?.()
        on.dragHintChange?.(false)
      }
    }
    if (state === 'done') {
      endY = surfaceY
      topY = Math.min(endY, topY + (reduced ? 1e5 : 1400 * dt))
      if (topY >= endY - 0.5) stopped = true
    }
    const ps = puddleS > 0 ? 0.25 + 0.75 * puddleS : 0
    drawBack(ps)

    // splash drops
    const flowing = state === 'missed' || state === 'filling' || (state === 'done' && !stopped)
    if (flowing && !reduced) {
      const miss = state === 'missed'
      for (let i = 0; i < (miss ? 2 : 1); i++) {
        drops.push({
          x: L.streamX,
          y: endY - 2,
          vx: (Math.random() - 0.5) * (miss ? 200 : 80),
          vy: -(Math.random() * (miss ? 220 : 110) + 60),
          r: Math.random() * 1.6 + 1,
          life: miss ? 0.5 : 0.25,
        })
      }
    }
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i]
      d.vy += 900 * dt
      d.x += d.vx * dt
      d.y += d.vy * dt
      d.life -= dt
      if (d.life <= 0) drops.splice(i, 1)
    }

    const startY = topY !== null ? topY : sp.y
    const showStream = pouring && !stopped
    draw(sp.x, sp.y, showStream ? startY : 0, showStream ? endY : 0, t)
    els.mug.dataset.canDrag = canDrag() ? 'true' : 'false'
  }

  const onResize = () => {
    sizeStream()
    layout()
  }

  return {
    start() {
      sizeStream()
      window.addEventListener('resize', onResize)
      els.mug.addEventListener('pointerdown', onPointerDown)
      els.mug.addEventListener('pointermove', onPointerMove)
      els.mug.addEventListener('pointerup', endDrag)
      els.mug.addEventListener('pointercancel', endDrag)
      els.mug.addEventListener('keydown', onKey)
      document.fonts?.ready.then(layout)
      prev = performance.now()
      raf = requestAnimationFrame(frame)
    },
    stop() {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      els.mug.removeEventListener('pointerdown', onPointerDown)
      els.mug.removeEventListener('pointermove', onPointerMove)
      els.mug.removeEventListener('pointerup', endDrag)
      els.mug.removeEventListener('pointercancel', endDrag)
      els.mug.removeEventListener('keydown', onKey)
    },
    layout,
    // For debugging in development.
    debug: () => ({ state, pouring, tipY, tableY: L?.tableY, angle: angle / DEG, fill, mugX, openX: L?.openX, streamXLocal: L?.streamXLocal, scrollY: window.scrollY }),
    get canDrag() {
      return canDrag()
    },
  }
}
