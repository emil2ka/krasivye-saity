// Прогон всего сайта: собирает офлайн-файл, проходит все экраны на трёх размерах,
// складывает кадры в <сайт>/.frames и печатает ошибки и наезды в раскладке.
// node tools/check.mjs sites/<имя>
import { execSync } from 'node:child_process'
import { rmSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { openPage, sleep } from './chrome.mjs'

const site = resolve(process.argv[2] || '')
if (!process.argv[2] || !existsSync(join(site, 'vite.config.js'))) {
  console.log('node tools/check.mjs sites/<имя>')
  process.exit(1)
}
execSync('npx --no-install vite build --mode offline', { cwd: site, stdio: ['ignore', 'ignore', 'inherit'] })
const html = join(site, 'dist-offline', 'index.html')
const frames = join(site, '.frames')
rmSync(frames, { recursive: true, force: true })

const SIZES = [[1600, 900, 'компьютер'], [1280, 720, 'ноутбук'], [390, 844, 'телефон']]

// что наезжает друг на друга или не помещается
const LAYOUT = `(() => {
  const box = (e) => e.getBoundingClientRect()
  const hit = (a, b) => a.left < b.right - 4 && a.right > b.left + 4 && a.top < b.bottom - 4 && a.bottom > b.top + 4
  const out = []
  const cover = document.documentElement.dataset.view === 'cover'
  const tall = innerWidth / innerHeight < 0.9
  const panel = document.querySelector('#panel')
  const tags = [...document.querySelectorAll('.tag')].filter((t) => t.style.display !== 'none')
  const name = (t) => '«' + t.textContent.trim().slice(0, 28) + '»'
  if (!cover && !tall && panel.scrollHeight > panel.clientHeight + 4) out.push('панель не помещается, скрыто ' + (panel.scrollHeight - panel.clientHeight) + ' px')
  if (!cover && panel.scrollWidth > panel.clientWidth + 2) out.push('панель шире своего места')
  const main = panel.querySelector('.actions .btn.primary')
  if (!cover && tall && main && box(main).bottom > box(panel).bottom + 2) out.push('главная кнопка видна только после прокрутки')
  const parts = [...document.querySelectorAll('#readout > *')]
  tags.forEach((t, i) => {
    const a = box(t)
    if (a.left < 0 || a.right > innerWidth || a.top < 0 || a.bottom > innerHeight) out.push('подпись ' + name(t) + ' вылезает за край')
    if (!cover && hit(a, box(panel))) out.push('подпись ' + name(t) + ' лежит на панели')
    if (parts.some((p) => hit(a, box(p)))) out.push('подпись ' + name(t) + ' наезжает на счётчик')
    for (const u of tags.slice(i + 1)) if (hit(a, box(u))) out.push('подписи ' + name(t) + ' и ' + name(u) + ' наезжают друг на друга')
  })
  for (const p of parts) { const a = box(p); if (a.left < 0 || a.right > innerWidth) out.push('счётчик вылезает за край') }
  return out
})()`

let problems = 0
for (const [w, h, title] of SIZES) {
  const page = await openPage(html, w, h)
  try {
    if (!(await page.ready())) {
      console.log(`${title} ${w}x${h}: сайт не загрузился`)
      page.errors.forEach((e) => console.log('  ОШИБКА', e))
      problems++
      continue
    }
    console.log(`\n${title} ${w}x${h}`)
    const order = await page.eval('__app.order')
    for (const [i, id] of order.entries()) {
      await page.eval(`__app.go(${JSON.stringify(id)}, 0.01)`)
      await sleep(1800)
      await page.shot(join(frames, `${w}x${h}`, `${String(i).padStart(2, '0')}-${id}.jpg`))
      for (const line of await page.eval(LAYOUT)) { console.log(`  ${id}: ${line}`); problems++ }
    }
    if (w === 1600) {
      // жмём всё подряд и быстро перескакиваем посреди анимаций
      for (const id of order) {
        await page.eval(`__app.go(${JSON.stringify(id)}, 0.01)`)
        for (let k = 0; k < 6; k++) { await sleep(220); await page.eval('__app.space()') }
      }
      for (let k = 0; k < 40; k++) { await page.eval(`__app.go(${JSON.stringify(order[(k * 7) % order.length])})`); await sleep(130) }
      await sleep(3000)
    }
    for (const e of page.errors) { console.log('  ОШИБКА', e); problems++ }
  } finally { page.close() }
}
console.log(`\nКадры: ${frames}`)
console.log(problems ? `Замечаний: ${problems}. Открой кадры, исправь и прогони снова.` : 'Ошибок и наездов не найдено. Теперь посмотри кадры глазами: красиво ли.')
