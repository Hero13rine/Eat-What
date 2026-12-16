import { createHash } from 'node:crypto'
import { readFileSync, readdirSync } from 'node:fs'

const root = new URL('../public/', import.meta.url)
const hash = (value) => createHash('sha256').update(value).digest('base64')

// 服务启动时生成当前镜像的完整清单。只包括随版本发布的页面和资源。
export function offlineWorker() {
  const files = ['index.html', 'site.webmanifest']
  for (const dir of ['', 'images/']) {
    const allowed = dir ? /^[a-z0-9-]+\.(png|webp|svg)$/ : /^[a-z0-9-]+\.(js|css|svg)$/
    for (const file of readdirSync(new URL(dir, root))) {
      if (allowed.test(file)) files.push(dir + file)
    }
  }
  const assets = files.sort().map((file) => [file, 'sha256-' + hash(readFileSync(new URL(file, root)))])
  const code = readFileSync(new URL('./worker.js', import.meta.url), 'utf8')
  const manifest = JSON.stringify(assets)
  const revision = hash(manifest + code)
  return `const revision = '${revision}'\nconst assets = ${manifest}\n${code}`
}
