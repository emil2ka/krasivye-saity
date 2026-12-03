// Выкладка на GitHub Pages: node tools/deploy.mjs sites/<имя>
// До этого у сайта должен быть свой публичный репозиторий (папка сайта = корень репозитория).
// ИИ запускает это только после прямого «да» от человека.
import { execFileSync, execSync } from 'node:child_process'
import { existsSync, writeFileSync, rmSync, realpathSync } from 'node:fs'
import { join, resolve } from 'node:path'

const site = resolve(process.argv[2] || '')
const stop = (text) => { console.log(text); process.exit(1) }
if (!process.argv[2] || !existsSync(join(site, 'vite.config.js'))) stop('node tools/deploy.mjs sites/<имя>')

const git = (cwd, ...args) => execFileSync('git', args, { cwd, stdio: ['ignore', 'pipe', 'pipe'] }).toString().trim()
let remote
try {
  // репозиторий должен быть именно этой папки, иначе выложим не туда
  if (realpathSync(git(site, 'rev-parse', '--show-toplevel')) !== realpathSync(site)) throw new Error()
  remote = git(site, 'remote', 'get-url', 'origin')
} catch {
  stop(`У папки нет своего репозитория. Сначала:
  cd ${process.argv[2]}
  git init -b main && git add -A && git commit -m "Сайт"
  gh repo create <имя> --public --source . --push`)
}
const match = remote.match(/github\.com[:/]([^/]+)\/(.+?)(\.git)?\/?$/)
if (!match) stop(`Адрес репозитория не похож на GitHub: ${remote}`)

execSync('npx --no-install vite build', { cwd: site, stdio: 'inherit' })
const dist = join(site, 'dist')
writeFileSync(join(dist, '.nojekyll'), '')
rmSync(join(dist, '.git'), { recursive: true, force: true })
git(dist, 'init', '-q', '-b', 'gh-pages')
git(dist, 'add', '-A')
git(dist, 'commit', '-q', '-m', 'Выкладка сайта')
git(dist, 'push', '-q', '--force', remote, 'gh-pages')
rmSync(join(dist, '.git'), { recursive: true, force: true })
console.log(`\nВыложено. Через минуту-две откроется: https://${match[1].toLowerCase()}.github.io/${match[2]}/`)
