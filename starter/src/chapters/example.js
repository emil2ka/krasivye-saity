// Пример главы. Показывает всё, что умеет движок: кнопки-детали с подлётом камеры,
// подписи стрелками, опыт с живыми числами, смену палитры и тёмный зал.
import * as THREE from 'three'
import { C, gloss, matte, chrome, gold, glass, mesh, ball, drum, rod, floorShadow, word, tweens, sparkPool, atom, rng, V } from '../kit.js'

const NIGHT = { top: '#2b3473', bot: '#0c0f2b', glow: '#4d5ab0', ao: [0.01, 0.01, 0.05], hemi: '#3b448c', tone: 'dark' }

const PARTS = {
  core: { name: 'Ядро', text: 'Золотой шар в стеклянной оболочке. Главный предмет всегда самый яркий в кадре.', t: V(0, 4.4, 0), dist: 17, az: -0.2, el: 0.12 },
  frame: { name: 'Рама', text: 'Хромированный обод держит всё на весу. Тонкие детали из металла дают кадру блеск.', t: V(1.6, 5.2, 0), dist: 20, az: 0.45, el: 0.2 },
  base: { name: 'Основание', text: 'Мягкие скруглённые цилиндры. Острых углов в кадре нет нигде.', t: V(0, 1.2, 0), dist: 19, az: 0.1, el: 0.3 },
}

function gyro() {
  const root = new THREE.Group()
  floorShadow(root, '#1f4a3c', 0.24)
  const tw = tweens()
  const R = rng(17)
  const CY = 4.5

  mesh(drum(2.9, 0.4, 0.18), matte(C.cream, 0.6), root, 0, 0, 0)
  mesh(drum(2.3, 0.6, 0.22), gloss(C.cobalt, 0.3), root, 0, 0.36, 0)
  mesh(drum(1.15, 0.34, 0.12), matte(C.cream, 0.55), root, 0, 0.92, 0)
  mesh(new THREE.TorusGeometry(2.32, 0.05, 12, 120).rotateX(Math.PI / 2), gold(), root, 0, 0.7, 0)
  rod(V(0, 1.2, 0), V(0, CY - 3.45, 0), 0.22, chrome(), root)
  // неподвижная рама
  mesh(new THREE.TorusGeometry(3.5, 0.11, 18, 160), chrome(), root, 0, CY, 0)
  for (const x of [-3.5, 3.5]) mesh(ball(0.26), gold(), root, x, CY, 0)

  const core = mesh(ball(1.05), gold(0.2), root, 0, CY, 0)
  const shell = mesh(ball(1.45), glass('#f4fffa', 0.03, 0.55), root, 0, CY, 0)
  shell.renderOrder = 4

  // три кольца, каждое крутится вокруг своей оси
  const rings = [[1.95, C.coral, 'x'], [2.45, C.sage, 'y'], [2.95, C.cobalt, 'z']].map(([r, color, axis], i) => {
    const g = new THREE.Group()
    g.position.y = CY
    root.add(g)
    mesh(new THREE.TorusGeometry(r, 0.12, 18, 140), gloss(color, 0.28), g)
    atom(g, i === 1 ? C.butter : C.white, 0.27, r * 0.707, r * 0.707, 0)
    atom(g, C.butter, 0.18, -r, 0, 0)
    g.rotation.set(0.5 + i * 0.8, i * 1.1, i * 0.4)
    return { g, axis, speed: 0.42 - i * 0.08 }
  })

  const deco = [[-5.6, 6.6, -1.4, C.coral, 0.4], [-4.9, 2.2, 2.2, C.butter, 0.55], [5.4, 7.0, -1.8, C.sage, 0.5], [5.7, 2.0, 1.6, C.cobalt, 0.34], [-6.4, 3.8, -2.4, C.white, 0.28]].map(([x, y, z, color, r], i) => ({ m: atom(root, color, r, x, y, z), y, i }))
  const back = word('ПРИМЕР', 15.5, 0.55)
  back.position.set(0, 6.6, -5)
  root.add(back)
  const sparks = sparkPool(root, '#ffd25a', 3.4, 160)

  let speed = 1, target = 1, pause = 0, made = 0
  return {
    root,
    set target(v) { target = v },
    get target() { return target },
    get rpm() { return Math.round(speed * 12) },
    get sparks() { return made },
    // в тёмном зале слово за экспонатом приглушаем
    dim(on) { back.material.opacity = on ? 0.16 : 0.55 },
    reset() { target = speed = 1; made = 0 },
    pulse() { tw.add(0.7, (_, k) => core.scale.setScalar(1 + Math.sin(k * Math.PI) * 0.14)) },
    update(t, dt) {
      tw.update(dt)
      speed += (target - speed) * Math.min(1, dt * 0.9)
      for (const r of rings) r.g.rotation[r.axis] += dt * r.speed * speed
      core.rotation.y += dt * 0.3 * speed
      deco.forEach((d) => (d.m.position.y = d.y + Math.sin(t * 0.8 + d.i * 1.9) * 0.24))
      if (speed > 4 && (pause -= dt) < 0) {
        pause = 0.12
        const a = R() * 6.283
        sparks.burst(V(Math.cos(a) * 3.5, CY + Math.sin(a) * 3.5, 0), 6, 1.8, 0.7)
        made += 6
      }
      sparks.update(dt)
    },
  }
}

export default function example(ctx) {
  const { ui } = ctx
  const g = gyro()
  const st = {
    root: g.root, sun: V(-6, 17, 11), center: V(0, 3, 0),
    pal: { top: '#e6ede4', bot: '#8fb3a4', glow: '#f8f6ea', ao: [0.07, 0.19, 0.16], hemi: '#86a89a' },
    update(t, dt, view) { if (view) g.dim(view.id === 'run'); g.update(t, dt) },
  }
  // точка на экспонате в мировых координатах (залы стоят в ряд, поэтому добавляем сдвиг зала)
  const at = (x, y, z) => () => V(x, y, z).add(g.root.position)

  // ── детали ──
  const HOME = { t: V(0, 4.1, 0), dist: 31, az: 0.1, el: 0.16 }
  let focus = null
  function paint() {
    ui.zoom(Boolean(focus))
    for (const k of Object.keys(PARTS)) ui.press(`[data-k="${k}"]`, k === focus)
    ui.html('#pText', focus ? `<small>${PARTS[focus].name}</small><b>${PARTS[focus].text}</b>` : '<small>Подсказка</small><b>Нажми на деталь, и камера подлетит ближе.</b>')
    ui.readout('', focus ? '' : 'Мышью сцену можно повертеть')
  }
  // повторное нажатие возвращает общий вид; в enter() камеру не трогаем — там идёт перелёт между залами
  function show(key) {
    focus = focus === key ? null : key
    ctx.reframe(focus ? PARTS[focus] : HOME)
    paint()
    if (focus === 'core') g.pulse()
  }

  const parts = {
    id: 'parts', st, tab: 'Детали', cam: HOME,
    html: `
      <h2>Из чего собрана сцена</h2>
      <p>У каждой главы есть <b>один большой предмет</b>, который можно рассмотреть по частям.</p>
      <div class="chips">${Object.entries(PARTS).map(([k, p]) => `<button data-act="part" data-k="${k}">${p.name}</button>`).join('')}</div>
      <p class="step" id="pText"></p>
      <div class="actions"><button class="btn primary" data-go="run">Опыт →</button></div>`,
    enter() { focus = null; g.reset(); paint() },
    leave() { focus = null },
    act(n, el) { if (n === 'part') show(el.dataset.k) },
    // пробел показывает детали по очереди, после последней ведёт дальше
    space() {
      const keys = Object.keys(PARTS)
      const i = keys.indexOf(focus) + 1
      if (i < keys.length) show(keys[i])
      else ctx.go('run')
    },
    tags: () => focus ? [] : [
      { id: 'core', cls: 'amber', html: 'Ядро<small>главный предмет</small>', pts: [at(-0.5, 4.9, 0.9)], dx: -230, dy: -130 },
      { id: 'frame', html: 'Рама<small>хромированный обод</small>', pts: [at(2.47, 6.97, 0)], dx: 130, dy: -70 },
      { id: 'base', cls: 'blue', html: 'Основание', pts: [at(1.4, 0.8, 1.9)], dx: 170, dy: 30 },
    ],
  }

  // ── опыт ──
  let toggled = false
  function setFast(on) {
    toggled = on
    g.target = on ? 9 : 1
    if (on) g.pulse()
  }
  const run = {
    id: 'run', st, tab: 'Опыт', pal: NIGHT,
    cam: { t: V(0, 4.1, 0), dist: 32, az: -0.14, el: 0.14 },
    html: `
      <h2>Разгони гироскоп</h2>
      <p class="step" id="rStep"></p>
      <div class="facts"><div><b id="rRpm">12</b><span>оборотов в минуту</span></div><div><b id="rSparks">0</b><span>искр вылетело</span></div></div>
      <div class="actions"><button class="btn primary" id="rFast" data-act="fast">Разогнать</button><button class="btn" data-go="quiz">К тесту →</button></div>
      <p class="note" style="margin-top:14px">В своём сайте здесь стоит опыт по теме: сломать, нагреть, перекрыть, запустить.</p>`,
    enter() { g.reset(); setFast(false) },
    leave() { g.target = 1 },
    act(n) { if (n === 'fast') setFast(!toggled) },
    space() { toggled ? ctx.go('quiz') : setFast(true) },
    tick() {
      ui.text('#rRpm', g.rpm)
      ui.text('#rSparks', g.sparks)
      ui.press('#rFast', toggled)
      ui.text('#rFast', toggled ? 'Притормозить' : 'Разогнать')
      ui.html('#rStep', toggled ? '<small>идёт разгон</small><b>Чем быстрее кольца, тем больше искр.</b>' : '<small>покой</small><b>Нажми «Разогнать» и смотри на числа.</b>')
    },
    tags: () => [{ id: 'spin', cls: 'amber', html: 'Следи за кольцами', pts: [at(0, 8.0, 0)], dx: 190, dy: -26, wide: true }],
  }

  return { id: 'demo', nav: 'Пример', short: 'главы', num: 'Пример главы', title: 'Пример главы', views: [parts, run] }
}
