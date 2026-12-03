// Движок: залы, перелёты камеры, выноски, клавиши и подстройка качества.
// Обычно его менять не нужно: новые главы подключаются в main.js.
import * as THREE from 'three'
import { createRenderer, studioEnv, createBackdrop, createLights, Pipeline } from './gfx.js'
import { createUI } from './ui.js'
import { ease, V, plinth } from './kit.js'

export async function createSite(build) {
  // шрифты нужны до того, как на 3D-деталях рисуются надписи
  await Promise.all([
    document.fonts.load("800 80px 'Unbounded Variable'", 'АБВГДЖЗ абвгд ABC abc 0123456789 ӘҒҚҢӨҰҮҺІ әғқңөұүһі %→·—'),
    document.fonts.load("700 20px 'Manrope Variable'", 'абв abc әғқ 123'),
  ])

  const canvas = document.querySelector('#c')
  const renderer = createRenderer(canvas)
  const scene = new THREE.Scene()
  scene.environment = studioEnv(renderer)
  scene.environmentIntensity = 0.92
  Object.assign(plinth(), { envMap: scene.environment, envMapIntensity: 0.46 })
  const backdrop = createBackdrop()
  scene.add(backdrop.mesh)
  const lights = createLights(scene)
  const camera = new THREE.PerspectiveCamera(24, 16 / 9, 2, 220)
  const pipeline = new Pipeline(renderer)

  // ── главы ──
  let now = 0
  let view = null
  const timers = []
  const later = (d, f) => timers.push({ at: now + d, f })
  const ui = createUI({ go: (v) => go(v), act: (name, el) => view.act?.(name, el) })
  const ctx = {
    ui, later,
    go: (v, d) => go(v, d),
    next: () => step(1),
    reframe: (spec) => startFlight(goal(view, spec), 1.1, false, view.st),
    is: (id) => view?.id === id,
    get now() { return now },
  }

  const chapters = build(ctx)
  const ORDER = chapters.flatMap((c) => c.views.map((v) => Object.assign(v, { ch: c })))
  const byId = Object.fromEntries(ORDER.map((v) => [v.id, v]))
  const stations = [...new Set(ORDER.map((v) => v.st))]
  // залы стоят в ряд; перед перелётом нужный зал переезжает вплотную к текущему
  const STEP = 26
  stations.forEach((s, i) => { s.root.position.x = i * STEP; scene.add(s.root) })
  ui.setNav(chapters)

  const col = (c) => new THREE.Color(c)
  const colors = (p) => ({ top: col(p.top), bot: col(p.bot), glow: col(p.glow), ao: new THREE.Color(...p.ao), hemi: col(p.hemi) })
  const palCache = new Map()
  const palOf = (v) => { const p = v.pal || v.st.pal; return palCache.get(p) || palCache.set(p, colors(p)).get(p) }
  const toneOf = (v) => (v.pal || v.st.pal).tone || 'light'

  function goal(v, spec = v.cam) {
    return { target: spec.t.clone().add(v.st.root.position), dist: spec.dist, az: spec.az, el: spec.el }
  }

  view = ORDER[0]
  const cam = goal(view)
  const pal = colors(view.pal || view.st.pal)
  let flight = null
  const pointer = { x: 0, y: 0, sx: 0, sy: 0, az: 0, el: 0, down: null }

  function startFlight(to, dur, far, fromSt) {
    flight = {
      t: 0, dur, far, fromSt, tone: document.documentElement.dataset.tone,
      from: { target: cam.target.clone(), dist: cam.dist, az: cam.az + pointer.az, el: cam.el + pointer.el },
      pal: Object.fromEntries(Object.entries(pal).map(([k, c]) => [k, c.clone()])),
      to,
    }
    pointer.az = pointer.el = 0
    document.documentElement.classList.toggle('flying', far)
  }

  function go(id, dur) {
    const to = byId[id]
    if (!to || to === view) return
    const from = view
    const far = to.st !== from.st
    if (far) to.st.root.position.x = from.st.root.position.x + Math.sign(ORDER.indexOf(to) - ORDER.indexOf(from)) * STEP
    from.leave?.(to)
    view = to
    ui.setView(to, to.ch)
    startFlight(goal(to), dur ?? (far ? 2.2 : 1.25), far, from.st)
    to.enter?.(from)
  }

  // ── управление ──
  const step = (d) => { const i = ORDER.indexOf(view) + d; if (ORDER[i]) go(ORDER[i].id) }
  const next = () => (view === ORDER[0] && view.space ? view.space() : step(1))
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.target.closest?.('button') && (e.key === ' ' || e.key === 'Enter')) return
    if (e.key === 'ArrowRight' || e.key === 'PageDown') { e.preventDefault(); next() }
    else if (e.key === 'ArrowLeft' || e.key === 'PageUp') { e.preventDefault(); step(-1) }
    else if (e.key === ' ') { e.preventDefault(); view.space ? view.space() : next() }
    else if (e.code === 'KeyF') document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.()
    else if (e.code === 'KeyB') document.documentElement.classList.toggle('black')
  })
  canvas.addEventListener('pointerdown', (e) => { pointer.down = { x: e.clientX, y: e.clientY, az: pointer.az, el: pointer.el }; canvas.setPointerCapture(e.pointerId) })
  canvas.addEventListener('pointerup', () => (pointer.down = null))
  canvas.addEventListener('pointercancel', () => (pointer.down = null))
  addEventListener('pointermove', (e) => {
    if (pointer.down) {
      pointer.az = THREE.MathUtils.clamp(pointer.down.az - (e.clientX - pointer.down.x) * 0.004, -0.75, 0.75)
      pointer.el = THREE.MathUtils.clamp(pointer.down.el + (e.clientY - pointer.down.y) * 0.003, -0.1, 0.42)
    } else if (e.pointerType === 'mouse') { pointer.x = e.clientX / innerWidth * 2 - 1; pointer.y = e.clientY / innerHeight * 2 - 1 }
  })

  // ── размер и качество ──
  let W = 1, H = 1, quality = 1
  const isPortrait = () => W / H < 0.9
  function resize() {
    W = innerWidth; H = innerHeight
    const dpr = Math.min(devicePixelRatio || 1, 2, Math.sqrt(3.6e6 / (W * H))) * quality
    renderer.setPixelRatio(dpr)
    renderer.setSize(W, H, false)
    const s = renderer.getDrawingBufferSize(new THREE.Vector2())
    pipeline.setSize(s.x, s.y)
    backdrop.uniforms.uAspect.value = W / H
  }
  addEventListener('resize', resize)
  resize()

  // на компьютере сцена сдвинута вправо от панели, на телефоне — вверх от неё
  function placeCamera() {
    const a = W / H
    const portrait = isPortrait()
    const cover = view === ORDER[0]
    const fit = portrait ? (cover ? (1.78 / a) * 0.74 : (0.46 / a) * 2.55) : a < 1.78 ? (1.78 / a) ** 0.88 : 1
    const d = cam.dist * fit * (portrait ? view.cam.phone ?? 1 : 1)
    const az = cam.az + pointer.az - pointer.sx * 0.028
    const el = cam.el + pointer.el + pointer.sy * 0.016
    camera.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)).multiplyScalar(d).add(cam.target)
    camera.lookAt(cam.target)
    camera.aspect = a
    camera.far = Math.max(220, d * 2.4)
    camera.setViewOffset(W, H, portrait ? 0 : -0.165 * W, portrait ? (cover ? 0.19 : 0.22) * H : 0, W, H)
    backdrop.uniforms.uSpot.value.set(portrait ? 0.5 : 0.665, portrait ? 0.7 : 0.54)
    return d
  }

  // ── выноски ──
  const proj = new THREE.Vector3()
  function screen(fn) { proj.copy(fn()).project(camera); return [(proj.x * 0.5 + 0.5) * W, (0.5 - proj.y * 0.5) * H] }
  function tagList() {
    if (flight?.far || !view.tags) return []
    const portrait = isPortrait()
    const k = portrait ? 0.45 : Math.min(1, W / 1500)
    return view.tags().filter((t) => !(portrait && t.wide)).map((t) => {
      const points = t.pts.map(screen)
      const c = points.reduce((s, p) => [s[0] + p[0] / points.length, s[1] + p[1] / points.length], [0, 0])
      const half = portrait ? 56 : 70
      const at = [THREE.MathUtils.clamp(c[0] + (t.dx || 0) * k, half, W - half), c[1] + (t.dy || 0) * k]
      return { id: `${view.id}-${t.id}`, cls: t.cls || '', html: t.html, points: t.bare ? [] : points, at }
    })
  }

  // ── цикл ──
  let last = performance.now(), slow = 0, frames = 0
  const center = V(0, 0, 0)
  function frame(ms) {
    const real = (ms - last) / 1000
    const dt = Math.min(0.05, Math.max(0, real))
    last = ms
    now += dt
    for (let i = timers.length - 1; i >= 0; i--) if (timers[i].at <= now) timers.splice(i, 1)[0].f()

    pointer.sx += (pointer.x - pointer.sx) * Math.min(1, dt * 3)
    pointer.sy += (pointer.y - pointer.sy) * Math.min(1, dt * 3)

    let lightSt = view.st
    let tone = toneOf(view)
    if (flight) {
      flight.t += dt / flight.dur
      const k = ease(Math.min(1, flight.t))
      const { from, to } = flight
      const arc = flight.far ? Math.sin(Math.PI * k) : 0
      cam.target.lerpVectors(from.target, to.target, k)
      cam.dist = from.dist + (to.dist - from.dist) * k + arc * 13
      cam.az = from.az + (to.az - from.az) * k - arc * 0.28
      cam.el = from.el + (to.el - from.el) * k + arc * 0.2
      const P = palOf(view)
      for (const key of Object.keys(pal)) pal[key].lerpColors(flight.pal[key], P[key], k)
      if (k < 0.5) { lightSt = flight.fromSt; tone = flight.tone || tone }
      if (flight.far && flight.t > 0.82) document.documentElement.classList.remove('flying')
      if (flight.t >= 1) { flight = null; document.documentElement.classList.remove('flying') }
    }
    if (document.documentElement.dataset.tone !== tone) document.documentElement.dataset.tone = tone
    for (const s of stations) {
      s.root.visible = s === view.st || Boolean(flight?.far && s === flight.fromSt)
      if (s.root.visible) s.update(now, dt, s === view.st ? view : null)
    }
    view.tick?.(dt)

    lights.focus(center.copy(lightSt.center).add(lightSt.root.position), lightSt.sun)
    lights.hemi.groundColor.copy(pal.hemi)
    backdrop.uniforms.uTop.value.copy(pal.top)
    backdrop.uniforms.uBot.value.copy(pal.bot)
    backdrop.uniforms.uGlow.value.copy(pal.glow)
    pipeline.mFinal.uniforms.uAOTint.value.copy(pal.ao)

    const d = placeCamera()
    camera.updateMatrixWorld()
    scene.updateMatrixWorld()
    ui.drawTags(tagList())
    pipeline.render(scene, camera, {
      focus: d - 0.4, range: view.cam.range ?? 4.2, fall: 12, time: now % 10,
      flash: view.st.flash?.() ?? 0,
    })

    // слабый компьютер — понижаем разрешение
    if (real < 0.2 && document.visibilityState === 'visible') { frames++; if (real > 0.026) slow++ }
    if (frames >= 150) { if (slow > 90 && quality > 0.58) { quality -= 0.14; resize() } frames = slow = 0 }
    requestAnimationFrame(frame)
  }

  renderer.compile(scene, camera)
  ui.setView(view, view.ch)
  // адрес с #id открывает сразу нужный экран
  const asked = location.hash.slice(1)
  if (byId[asked]) go(asked, 0.01)
  requestAnimationFrame((ms) => { last = ms; frame(ms); document.querySelector('#loading').classList.add('done') })

  // для инструментов проверки (tools/check.mjs, tools/shot.mjs)
  window.__app = {
    go, order: ORDER.map((v) => v.id), act: (n, el) => view.act?.(n, el), space: () => view.space?.(),
    get view() { return view.id }, pipeline, lights, renderer,
  }
}
