// Новый сайт из заготовки: node tools/new.mjs <имя-латиницей>
import { execSync } from 'node:child_process'
import { cpSync, existsSync, writeFileSync, readFileSync, copyFileSync } from 'node:fs'
import { basename, dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const name = process.argv[2]
if (!/^[a-z0-9][a-z0-9-]*$/.test(name || '')) {
  console.log('node tools/new.mjs <имя>   (латиницей, через дефис: fotosintez, velikaya-step)')
  process.exit(1)
}
const to = join(root, 'sites', name)
if (existsSync(to)) {
  console.log(`Папка sites/${name} уже есть, ничего не трогаю.`)
  process.exit(1)
}
const SKIP = new Set(['node_modules', 'dist', 'dist-offline', '.frames', '.DS_Store'])
cpSync(join(root, 'starter'), to, { recursive: true, filter: (src) => !SKIP.has(basename(src)) })
for (const file of ['package.json', 'package-lock.json']) {
  const p = join(to, file)
  writeFileSync(p, readFileSync(p, 'utf8').replaceAll('"krasivyi-sait"', `"${name}"`))
}
writeFileSync(join(to, '.gitignore'), 'node_modules\ndist\ndist-offline\n.frames\n.DS_Store\n')
copyFileSync(join(root, 'templates', 'ПЛАН.md'), join(to, 'ПЛАН.md'))
console.log('Ставлю библиотеки…')
execSync('npm install --no-audit --no-fund', { cwd: to, stdio: 'inherit' })
const rel = relative(process.cwd(), to) || '.'
console.log(`
Готово: ${rel}
  посмотреть вживую:   cd ${rel} && npm run dev
  один файл для флешки: cd ${rel} && npm run offline
  прогнать все экраны:  node tools/check.mjs sites/${name}`)
