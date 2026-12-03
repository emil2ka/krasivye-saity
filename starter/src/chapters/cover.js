// Обложка: шарики катятся из стеклянной чаши по спирали и копятся в лотке.
// Это пример. В своём сайте замените на «главный предмет» темы: одну большую вещь, которая объясняет всё.
import * as THREE from 'three'
import { C, gloss, matte, chrome, gold, glass, mesh, rbox, ball, drum, rod, rails, rollTable, curveOf, floorShadow, rng, easeOut, V } from '../kit.js'

const BALL = 0.24
const LIFT = 0.215
const PERIOD = 1.7
const COLORS = [C.cobalt, C.butter, C.coral, C.sage, C.white]

function machine() {
  const root = new THREE.Group()
  floorShadow(root, '#6e2036', 0.27)
  const R = rng(5)

  // колонна с чашей
  const P = V(-6.05, 0, -1.9)
  mesh(drum(0.95, 6.95, 0.2), gloss(C.cobalt, 0.3), root, P.x, 0, P.z)
  mesh(drum(1.12, 0.34, 0.12), matte(C.cream, 0.6), root, P.x, 0, P.z)
  mesh(drum(1.05, 0.2, 0.08), matte(C.cream, 0.6), root, P.x, 6.9, P.z)
  for (const y of [5.7, 5.95]) mesh(new THREE.TorusGeometry(0.95, 0.045, 10, 96).rotateX(Math.PI / 2), gold(), root, P.x, y, P.z)
  const profile = [[0.34, 0], [0.62, 0.07], [0.98, 0.34], [1.2, 0.72], [1.3, 1.18]].map(([x, y]) => new THREE.Vector2(x, y))
  mesh(new THREE.LatheGeometry(profile, 64), glass('#fff6f0', 0.09, 0.75), root, P.x, 7.08, P.z).renderOrder = 3
  mesh(new THREE.TorusGeometry(1.3, 0.05, 12, 96).rotateX(Math.PI / 2), chrome(), root, P.x, 8.26, P.z)
  const stock = [[0, 7.42, 0], [0.45, 7.62, 0.2], [-0.4, 7.64, -0.25], [0.05, 7.72, -0.5], [-0.15, 7.68, 0.48], [0.1, 7.95, 0.05]]
  stock.forEach(([x, y, z], i) => mesh(ball(BALL), gloss(COLORS[i % 5], 0.22), root, P.x + x, y, P.z + z))

  // спираль вокруг средней колонны и спуск в лоток
  const cx = -1.9, cz = 0.2, RS = 1.78, y0 = 6.85, y1 = 2.9
  const pts = [V(-5.3, 7.52, -1.68), V(-4.7, 7.34, -1.6), V(-3.95, 7.1, -1.08)]
  const N = 54
  for (let i = 0; i <= N; i++) {
    const a = Math.PI - (i / N) * 4.5 * Math.PI
    pts.push(V(cx + Math.cos(a) * RS, y0 + (y1 - y0) * (i / N), cz + Math.sin(a) * RS))
  }
  pts.push(V(-0.4, 2.66, 2.2), V(0.8, 2.2, 3.1), V(1.9, 1.72, 3.75), V(2.45, 1.48, 4.1))
  const track = curveOf(pts)
  rails(track, root)

  mesh(drum(1.15, 6.35, 0.3), gloss(C.coral, 0.36), root, cx, 0, cz)
  mesh(drum(1.34, 0.4, 0.14), matte(C.cream, 0.6), root, cx, 0, cz)
  mesh(ball(0.72), gloss(C.butter), root, cx, 6.35, cz).scale.y = 0.7
  mesh(ball(0.2), chrome(), root, cx, 7.0, cz)
  for (const y of [1.25, 1.5, 1.75]) mesh(new THREE.TorusGeometry(1.15, 0.05, 10, 96).rotateX(Math.PI / 2), matte(C.cream, 0.5), root, cx, y, cz)
  for (let i = 1; i < 20; i++) {
    const u = i / 20, a = Math.PI - u * 4.5 * Math.PI, y = y0 + (y1 - y0) * u - 0.2
    rod(V(cx + Math.cos(a) * 1.1, y - 0.12, cz + Math.sin(a) * 1.1), V(cx + Math.cos(a) * RS, y + 0.14, cz + Math.sin(a) * RS), 0.04, chrome(), root)
  }
  rod(V(-4.55, 0, -1.55), V(-4.55, 7.1, -1.55), 0.05, chrome(), root)
  rod(V(0.8, 0, 3.1), V(0.8, 1.98, 3.1), 0.05, chrome(), root)

  // лоток, в котором копятся шарики
  const tray = V(2.6, 0, 4.35)
  mesh(drum(1.45, 0.72, 0.24), gloss(C.cobalt, 0.3), root, tray.x, 0, tray.z)
  const dish = [[0, 0], [1.3, 0], [1.56, 0.2], [1.62, 0.36], [1.52, 0.38], [1.4, 0.2], [0, 0.14]].map(([x, y]) => new THREE.Vector2(x, y))
  mesh(new THREE.LatheGeometry(dish, 80), matte(C.cream, 0.45), root, tray.x, 0.72, tray.z)
  const PILE = 56
  const pile = new THREE.InstancedMesh(ball(BALL, 28), new THREE.MeshPhysicalMaterial({ roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.08 }), PILE)
  pile.castShadow = pile.receiveShadow = true
  pile.frustumCulled = false
  root.add(pile)
  const dummy = new THREE.Object3D(), tint = new THREE.Color()
  const spots = Array.from({ length: PILE }, (_, i) => {
    const layer = i < 28 ? 0 : i < 46 ? 1 : 2
    const rad = Math.sqrt(R()) * [1.12, 0.8, 0.42][layer], a = R() * 6.283
    return V(tray.x + Math.cos(a) * rad, 1.1 + layer * 0.33, tray.z + Math.sin(a) * rad)
  })
  spots.forEach((p, i) => { dummy.position.copy(p); dummy.updateMatrix(); pile.setMatrixAt(i, dummy.matrix); pile.setColorAt(i, tint.set(COLORS[i % 5])) })
  const BASE = 18
  pile.count = BASE

  // крупные формы справа: арка, шар на тумбе, ступени
  mesh(new THREE.TorusGeometry(3.75, 0.3, 28, 110, Math.PI), gloss(C.sage, 0.36), root, 4.9, 0.1, -3.6).rotation.y = -0.12
  mesh(new THREE.TorusGeometry(3.0, 0.14, 20, 110, Math.PI), matte(C.cream, 0.55), root, 4.9, 0.1, -3.6).rotation.y = -0.12
  mesh(drum(1.5, 1.1, 0.24), matte(C.cream, 0.6), root, 4.9, 0, -1.2)
  const sun = mesh(ball(1.35), gloss(C.butter, 0.24), root, 4.9, 2.55, -1.2)
  const ring = mesh(new THREE.TorusGeometry(1.95, 0.07, 14, 120), chrome(), root, 4.9, 2.55, -1.2)
  mesh(drum(0.62, 0.9, 0.16), matte(C.cream, 0.6), root, -4.55, 0, 3.75)
  mesh(ball(0.72), gloss(C.cobalt), root, -4.55, 1.6, 3.75)
  mesh(ball(0.5), chrome(), root, -6.75, 0.5, 2.5)
  mesh(ball(0.27), gloss(C.coral), root, -5.7, 0.27, 3.6)
  for (let i = 0; i < 3; i++) mesh(rbox(0.6, 0.45 * (i + 1), 1.1, 0.1), gloss(C.cream, 0.45), root, 6.0 + i * 0.62, 0.225 * (i + 1), 2.6)
  mesh(ball(0.28), chrome(), root, 7.24, 1.63, 2.6)

  // катящиеся шарики
  const table = rollTable(track, { v0: 2.1, g: 2.1 })
  const mats = COLORS.map((c) => gloss(c, 0.22))
  const balls = Array.from({ length: 14 }, (_, i) => { const m = mesh(ball(BALL, 32), mats[i % 5], root); m.visible = false; return { m, born: -1e9 } })
  let at = 0, next = 0, filled = BASE
  const spawn = (t) => { const b = balls[at++ % balls.length]; b.born = t; b.m.visible = true }

  function update(t) {
    if (t >= next) { spawn(t); next = t + PERIOD }
    for (const b of balls) {
      if (!b.m.visible) continue
      const age = t - b.born
      if (age < 0) continue
      if (age < table.total) { track.getPointAt(table.at(age), b.m.position); b.m.position.y += LIFT; continue }
      // прыжок из конца жёлоба на своё место в лотке
      const k = (age - table.total) / 0.4
      if (k >= 1) { b.m.visible = false; filled = filled >= PILE ? BASE : filled + 1; pile.count = filled; continue }
      track.getPointAt(1, b.m.position)
      b.m.position.y += LIFT
      b.m.position.lerp(spots[Math.min(PILE - 1, filled)], k)
      b.m.position.y += Math.sin(k * Math.PI) * 0.45
    }
    sun.position.y = 2.55 + Math.sin(t * 0.9) * 0.08
    ring.position.y = sun.position.y
    ring.rotation.set(1.25 + Math.sin(t * 0.5) * 0.25, t * 0.4, 0)
  }
  // чтобы при открытии машина уже работала
  for (let t = -14; t <= 0; t += 1 / 30) update(t)

  return { root, update, burst(t) { for (let i = 0; i < 5; i++) spawn(t + i * 0.16); next = t + 2.4 } }
}

export default function cover(ctx) {
  const m = machine()
  const st = {
    root: m.root, sun: V(-9, 17, 11), center: V(0.6, 2, 0),
    pal: { top: '#f0d0c6', bot: '#d98678', glow: '#fceade', ao: [0.28, 0.11, 0.15], hemi: '#d29484' },
    update(t) { m.update(t) },
  }
  let busy = false
  function start() {
    if (busy) return
    busy = true
    m.burst(ctx.now)
    ctx.later(1.9, () => { busy = false; if (ctx.is('cover')) ctx.next() })
  }
  // первый экран должен называться 'cover': на нём показывается заголовок из index.html
  return {
    id: 'start', nav: 'Старт', short: '', num: '', title: 'Начало',
    views: [{ id: 'cover', st, cam: { t: V(0.75, 3.75, 0.4), dist: 37, az: 0.2, el: 0.235, range: 4.6 }, space: start, act: (n) => n === 'start' && start() }],
  }
}
