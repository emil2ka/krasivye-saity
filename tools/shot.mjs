// Снимки по своему сценарию.
// node tools/shot.mjs <папка> <файл.html или адрес> <ШxВ> шаг...
// шаги: wait:мс   eval:js   shot:имя
// пример: node tools/shot.mjs кадры sites/moi/dist-offline/index.html 1600x900 "eval:__app.go('parts')" wait:3000 shot:detali
import { join } from 'node:path'
import { openPage, sleep } from './chrome.mjs'

const [out, url, size, ...steps] = process.argv.slice(2)
if (!out || !url || !/^\d+x\d+$/.test(size || '')) {
  console.log('node tools/shot.mjs <папка> <файл.html или адрес> <ШxВ> [wait:мс] [eval:js] [shot:имя]')
  process.exit(1)
}
const [w, h] = size.split('x').map(Number)
const page = await openPage(url, w, h)
try {
  // у сайтов на этом движке дожидаемся загрузки, у чужих адресов просто ждём
  if (!(await page.ready(12000))) await sleep(2000)
  for (const step of steps) {
    const i = step.indexOf(':'), kind = step.slice(0, i), arg = step.slice(i + 1)
    if (kind === 'wait') await sleep(Number(arg))
    else if (kind === 'eval') { const v = await page.eval(arg); if (v !== undefined) console.log(v) }
    else if (kind === 'shot') { await page.shot(join(out, `${arg}.jpg`)); console.log('кадр', join(out, `${arg}.jpg`)) }
  }
  page.errors.forEach((e) => console.log('ОШИБКА', e))
} finally { page.close() }
