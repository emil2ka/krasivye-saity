// Невидимый Chrome для снимков сайта. Нужны Node 22+ и установленный Chrome (или Edge).
import { spawn, execFileSync } from 'node:child_process'
import { writeFileSync, mkdtempSync, mkdirSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

function findChrome() {
  const env = process.env
  const list = [
    env.CHROME,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    ...[env.PROGRAMFILES, env['PROGRAMFILES(X86)'], env.LOCALAPPDATA].filter(Boolean).flatMap((d) => [
      join(d, 'Google/Chrome/Application/chrome.exe'),
      join(d, 'Microsoft/Edge/Application/msedge.exe'),
    ]),
  ].filter(Boolean)
  const found = list.find((p) => existsSync(p))
  if (found) return found
  for (const name of ['google-chrome', 'chromium', 'chromium-browser']) {
    try { return execFileSync('which', [name]).toString().trim() } catch { /* ищем дальше */ }
  }
  throw new Error('Не нашёл Chrome. Укажите путь в переменной CHROME.')
}

// адрес или путь к .html
export const toUrl = (s) => (/^(https?|file):/.test(s) ? s : pathToFileURL(resolve(s.split('#')[0])).href + (s.includes('#') ? `#${s.split('#')[1]}` : ''))

export async function openPage(url, width, height) {
  if (typeof WebSocket === 'undefined') throw new Error('Нужен Node 22 или новее.')
  const port = 9400 + Math.floor(Math.random() * 400)
  const profile = mkdtempSync(join(tmpdir(), 'shot-'))
  const chrome = spawn(findChrome(), [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    ...(process.platform === 'darwin' ? ['--use-angle=metal'] : ['--enable-unsafe-swiftshader']),
    '--enable-gpu', '--ignore-gpu-blocklist', '--hide-scrollbars', '--mute-audio', '--no-first-run',
    '--allow-file-access-from-files', `--window-size=${width},${height}`, 'about:blank',
  ], { stdio: 'ignore' })
  const close = () => {
    chrome.kill('SIGKILL')
    try { rmSync(profile, { recursive: true, force: true, maxRetries: 3 }) } catch { /* временная папка, не страшно */ }
  }
  try {
    let up = false
    for (let i = 0; i < 80 && !up; i++) { try { await fetch(`http://127.0.0.1:${port}/json/version`); up = true } catch { await sleep(200) } }
    if (!up) throw new Error('Chrome не запустился.')
    const target = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json()
    const ws = new WebSocket(target.webSocketDebuggerUrl)
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej })
    let id = 0
    const pending = new Map()
    const errors = []
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data)
      if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id) }
      if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text)
      if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 600))
    }
    const send = (method, params = {}) => new Promise((res) => { const i = ++id; pending.set(i, res); ws.send(JSON.stringify({ id: i, method, params })) })
    await send('Page.enable')
    await send('Runtime.enable')
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false })
    await send('Page.navigate', { url: toUrl(url) })
    return {
      errors,
      async eval(expression) {
        const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true })
        if (r.result?.exceptionDetails) errors.push(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text)
        return r.result?.result?.value
      },
      async shot(file) {
        const r = await send('Page.captureScreenshot', { format: 'jpeg', quality: 90 })
        mkdirSync(dirname(file), { recursive: true })
        writeFileSync(file, Buffer.from(r.result.data, 'base64'))
      },
      // ждём, пока движок загрузит шрифты и покажет первый кадр
      async ready(ms = 30000) {
        for (let t = 0; t < ms; t += 250) {
          if (await this.eval('Boolean(window.__app && document.querySelector("#loading.done"))')) return true
          await sleep(250)
        }
        return false
      },
      close() { ws.close(); close() },
    }
  } catch (e) {
    close()
    throw e
  }
}
