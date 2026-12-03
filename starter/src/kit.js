// Материалы и заготовки деталей: из этого собирается любая сцена.
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

export const C = {
  ink: '#1c1d28', cream: '#f3e7da', coral: '#ee6347', red: '#dc4238', cobalt: '#2c47d4', sky: '#7f9cf5',
  sage: '#6f9f88', mint: '#a8cdbb', butter: '#f7bd3e', white: '#f7f4ef', pink: '#efb0a4', plum: '#5a3f7e',
}

const cache = new Map()
const memo = (key, make) => cache.get(key) || cache.set(key, make()).get(key)

export const gloss = (color, rough = 0.28) => memo(`g${color}${rough}`, () =>
  new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.9 }))
export const matte = (color, rough = 0.8) => memo(`m${color}${rough}`, () =>
  new THREE.MeshStandardMaterial({ color, roughness: rough, envMapIntensity: 0.55 }))
// Круглая площадка под экспонатом: меньше отражённого света, чтобы на ней читались тени.
export const plinth = () => memo('plinth', () =>
  new THREE.MeshStandardMaterial({ color: '#f1e2d4', roughness: 0.82 }))
export const chrome = () => memo('chrome', () =>
  new THREE.MeshStandardMaterial({ color: '#e9ebf2', metalness: 1, roughness: 0.13, envMapIntensity: 1.15 }))
export const gold = (rough = 0.24) => memo(`au${rough}`, () =>
  new THREE.MeshStandardMaterial({ color: '#ffbe4d', metalness: 1, roughness: rough, envMapIntensity: 1.2 }))
export const light = (color, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false })

// Стекло: прозрачная середина, яркие края и два блика от софтбоксов.
export function glass(tint = '#ffffff', base = 0.03, rim = 0.5) {
  return new THREE.ShaderMaterial({
    uniforms: { uTint: { value: new THREE.Color(tint) }, uBase: { value: base }, uRim: { value: rim } },
    transparent: true, depthWrite: false, side: THREE.FrontSide,
    blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `varying vec3 vN, vV; void main(){ vec4 mv = modelViewMatrix * vec4(position,1.); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform vec3 uTint; uniform float uBase, uRim; varying vec3 vN, vV;
      void main(){
        vec3 N = normalize(vN), V = normalize(vV);
        float f = pow(1. - clamp(abs(dot(N,V)), 0., 1.), 2.4);
        vec3 R = reflect(-V, N);
        float s = pow(max(dot(R, normalize(vec3(-.5,.62,.6))), 0.), 70.) * 1.1
                + smoothstep(.9, .985, dot(R, normalize(vec3(.8,.12,.4)))) * .22
                + smoothstep(.95, .99, dot(R, normalize(vec3(-.2,.97,.1)))) * .3;
        float a = clamp(uBase + uRim * f, 0., 1.);
        vec3 col = mix(uTint, vec3(1.), .6 * f);
        gl_FragColor = vec4(col * a + vec3(s), clamp(a + s * .5, 0., 1.));
      }`,
  })
}

export function mesh(geo, mat, parent, x = 0, y = 0, z = 0, shadow = true) {
  const m = new THREE.Mesh(geo, mat)
  m.position.set(x, y, z)
  m.castShadow = shadow && !mat.transparent
  m.receiveShadow = shadow && !mat.transparent
  parent?.add(m)
  return m
}

// Пол невидим: задник бесшовный, видны только тени на нём.
export function floorShadow(parent, color, opacity) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(25.8, 60).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color, opacity }))
  m.receiveShadow = true
  parent.add(m)
  return m
}

export const rbox = (w, h, d, r = 0.12) => new RoundedBoxGeometry(w, h, d, 5, r)
export const ball = (r, s = 48) => new THREE.SphereGeometry(r, s, Math.round(s * 0.66))

// Цилиндр с мягкой фаской, стоит на y = 0.
export function drum(r, h, b = 0.12, seg = 72) {
  const p = [new THREE.Vector2(0, 0)]
  for (let i = 0; i <= 8; i++) { const a = -Math.PI / 2 + (i / 8) * Math.PI / 2; p.push(new THREE.Vector2(r - b + Math.cos(a) * b, b + Math.sin(a) * b)) }
  for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI / 2; p.push(new THREE.Vector2(r - b + Math.cos(a) * b, h - b + Math.sin(a) * b)) }
  p.push(new THREE.Vector2(0, h))
  return new THREE.LatheGeometry(p, seg)
}

const UP = new THREE.Vector3(0, 1, 0)
export function rod(a, b, r, mat, parent) {
  const d = new THREE.Vector3().subVectors(b, a)
  const m = mesh(new THREE.CylinderGeometry(r, r, d.length(), 20), mat, parent)
  m.position.copy(a).addScaledVector(d, 0.5)
  m.quaternion.setFromUnitVectors(UP, d.normalize())
  return m
}

export const V = (x, y, z) => new THREE.Vector3(x, y, z)
export const curveOf = (pts) => new THREE.CatmullRomCurve3(pts, false, 'centripetal')
export const tube = (curve, r, mat, parent, seg = 200) => mesh(new THREE.TubeGeometry(curve, seg, r, 14, false), mat, parent)

// Два хромированных рельса с шпалами вдоль кривой.
export function rails(curve, parent, { gap = 0.34, r = 0.045, mat = chrome(), tie = 0.55 } = {}) {
  const n = Math.max(40, Math.round(curve.getLength() * 14))
  const L = [], R = []
  const side = new THREE.Vector3()
  for (let i = 0; i <= n; i++) {
    const p = curve.getPointAt(i / n)
    side.crossVectors(curve.getTangentAt(i / n), UP).normalize().multiplyScalar(gap / 2)
    L.push(p.clone().sub(side)); R.push(p.clone().add(side))
  }
  tube(curveOf(L), r, mat, parent, n * 2)
  tube(curveOf(R), r, mat, parent, n * 2)
  const count = Math.floor(curve.getLength() / tie)
  const geo = new THREE.TorusGeometry(gap / 2, r * 0.62, 8, 20, Math.PI)
  for (let i = 0; i <= count; i++) {
    const u = i / count
    const t = curve.getTangentAt(u)
    const m = mesh(geo, mat, parent)
    m.position.copy(curve.getPointAt(u))
    const x = new THREE.Vector3().crossVectors(t, UP).normalize()
    const y = new THREE.Vector3().crossVectors(x, t).normalize()
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, y, t))
    m.rotateZ(Math.PI)
  }
}

// Расписание шарика на кривой: чем ниже участок, тем быстрее катится.
export function rollTable(curve, { v0 = 1.5, g = 1.6 } = {}) {
  const n = 400, len = curve.getLength(), h0 = curve.getPointAt(0).y
  const t = [0]
  for (let i = 1; i <= n; i++) {
    const h = curve.getPointAt(i / n).y
    t.push(t[i - 1] + (len / n) / Math.sqrt(v0 * v0 + g * Math.max(0, h0 - h)))
  }
  const total = t[n]
  return {
    total,
    at(time) {
      if (time <= 0) return 0
      if (time >= total) return 1
      let lo = 0, hi = n
      while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (t[mid] <= time) lo = mid; else hi = mid }
      return (lo + (time - t[lo]) / (t[hi] - t[lo])) / n
    },
  }
}

export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  draw(c.getContext('2d'), w, h)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

// Шар с буквой на лицевой стороне.
export function letterMat(letter, color, ink = '#ffffff', size = 0.42) {
  const map = canvasTex(1024, 512, (g, w, h) => {
    g.fillStyle = color; g.fillRect(0, 0, w, h)
    g.fillStyle = ink
    g.font = `800 ${h * size}px 'Unbounded Variable', sans-serif`
    g.textAlign = 'center'; g.textBaseline = 'middle'
    g.fillText(letter, w * 0.25, h * 0.52)
  })
  return new THREE.MeshPhysicalMaterial({ map, roughness: 0.26, clearcoat: 1, clearcoatRoughness: 0.08 })
}

export const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t) }
export const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2)
export const easeOut = (t) => 1 - (1 - t) ** 3
export function rng(seed = 1) {
  let s = seed >>> 0
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}

// ── общие заготовки глав ────────────────────────────────────────────────────

// Крупное полупрозрачное слово за экспонатом.
export function word(text, size = 15.4, opacity = 0.34, color = '#ffffff') {
  const map = canvasTex(2048, 640, (g, w, h) => {
    let fs = h * 0.74
    g.font = `800 ${fs}px 'Unbounded Variable', sans-serif`
    const tw = g.measureText(text).width
    if (tw > w * 0.96) fs *= (w * 0.96) / tw
    g.font = `800 ${fs}px 'Unbounded Variable', sans-serif`
    g.fillStyle = color
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, w / 2, h * 0.53)
  })
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, (size * 640) / 2048), new THREE.MeshBasicMaterial({ map, transparent: true, opacity, depthWrite: false }))
  m.renderOrder = -1
  return m
}

// Надпись на детали: плоская табличка без фона (или с круглым фоном).
export function plate(text, w, h, { color = '#1c1d28', bg = null, scale = 0.66 } = {}) {
  const map = canvasTex(Math.round(w * 220), Math.round(h * 220), (g, W, H) => {
    if (bg) { g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, W, H, H * 0.45); g.fill() }
    let fs = H * scale
    g.font = `800 ${fs}px 'Unbounded Variable', sans-serif`
    const tw = g.measureText(text).width
    if (tw > W * 0.9) fs *= (W * 0.9) / tw
    g.font = `800 ${fs}px 'Unbounded Variable', sans-serif`
    g.fillStyle = color
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, W / 2, H * 0.54)
  })
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.35 }))
}

// Очередь коротких анимаций.
export function tweens() {
  const list = []
  const api = {
    add(dur, fn, { delay = 0, done, e = ease } = {}) { list.push({ t: -delay, dur, fn, done, e, started: false }) },
    wait(delay, done) { api.add(0.001, () => {}, { delay, done }) },
    move(obj, to, dur, { arc = 0, delay = 0, done, e } = {}) {
      let from = null
      api.add(dur, (k) => {
        from ||= obj.position.clone()
        obj.position.lerpVectors(from, to, k)
        obj.position.y += Math.sin(k * Math.PI) * arc
      }, { delay, done, e })
    },
    update(dt) {
      const finished = []
      for (let i = 0; i < list.length; i++) {
        const a = list[i]
        a.t += dt
        if (a.t < 0) continue
        const k = Math.min(1, a.t / a.dur)
        a.fn(a.e(k), k)
        if (k >= 1) { list.splice(i--, 1); if (a.done) finished.push(a.done) }
      }
      finished.forEach((f) => f())
    },
    clear() { list.length = 0 },
    get busy() { return list.length > 0 },
  }
  return api
}

// Искры.
export function sparkPool(parent, color = '#ffc04a', k = 3.2, N = 120, r = 0.07) {
  const inst = new THREE.InstancedMesh(new THREE.SphereGeometry(r, 10, 8), light(color, k), N)
  inst.frustumCulled = false
  parent.add(inst)
  const R = rng(91)
  const pool = Array.from({ length: N }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), life: 0, max: 1 }))
  const d = new THREE.Object3D()
  d.scale.setScalar(0); d.updateMatrix()
  for (let i = 0; i < N; i++) inst.setMatrixAt(i, d.matrix)
  let at = 0
  return {
    burst(pos, n = 30, speed = 3, life = 0.8, up = 0) {
      for (let i = 0; i < n; i++) {
        const s = pool[at++ % N]
        const a = R() * 6.283, z = R() * 2 - 1, q = Math.sqrt(1 - z * z), v = speed * (0.35 + R())
        s.p.copy(pos)
        s.v.set(Math.cos(a) * q * v, Math.sin(a) * q * v + up, z * v)
        s.life = s.max = life * (0.5 + R() * 0.8)
      }
    },
    update(dt) {
      let i = 0
      for (const s of pool) {
        if (s.life > 0) {
          s.life -= dt
          s.v.multiplyScalar(Math.max(0, 1 - dt * 2.2))
          s.p.addScaledVector(s.v, dt)
          d.position.copy(s.p)
          d.scale.setScalar(Math.max(0, s.life / s.max) * 1.3)
        } else d.scale.setScalar(0)
        d.updateMatrix()
        inst.setMatrixAt(i++, d.matrix)
      }
      inst.instanceMatrix.needsUpdate = true
    },
  }
}

// Фишка-капсула: то, что считают на глазах у зрителя (монеты, заряды, очки).
export const CAP_GEO = new THREE.CapsuleGeometry(0.12, 0.3, 8, 18).rotateZ(Math.PI / 2)
export function token(parent, x = 0, y = 0, z = 0, s = 1) {
  const m = mesh(CAP_GEO, gold(0.22), parent, x, y, z)
  m.scale.setScalar(s)
  return m
}

const BALLS = new Map()
const sharedBall = (r) => BALLS.get(r) || BALLS.set(r, ball(r, r < 0.15 ? 20 : 32)).get(r)
export const atom = (parent, color, r = 0.2, x = 0, y = 0, z = 0, rough = 0.2) => mesh(sharedBall(r), gloss(color, rough), parent, x, y, z)

// Стержень, который можно переставлять между двумя точками.
const LINK_GEO = new Map()
export function link(parent, r = 0.05, mat = chrome()) {
  const geo = LINK_GEO.get(r) || LINK_GEO.set(r, new THREE.CylinderGeometry(r, r, 1, 12)).get(r)
  const m = mesh(geo, mat, parent)
  const d = new THREE.Vector3()
  return {
    m,
    set(a, b) {
      d.subVectors(b, a)
      const len = d.length()
      m.position.copy(a).addScaledVector(d, 0.5)
      m.scale.y = Math.max(0.001, len)
      if (len > 1e-4) m.quaternion.setFromUnitVectors(UP, d.divideScalar(len))
    },
  }
}
