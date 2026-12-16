import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { app } from '../server.js'
import { offlineWorker } from '../server/offline.js'

test('离线清单与静态文件摘要一致，不包含饭局、用户数据和服务端脚本', async (t) => {
  const server = app()
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port + '/'
  const response = await fetch(base + 'sw.js')
  assert.match(response.headers.get('content-type'), /javascript/)
  assert.equal(response.headers.get('cache-control'), 'no-cache')
  const script = await response.text()
  assert.equal(script, offlineWorker())
  const assets = JSON.parse(script.match(/^const assets = (.+)$/m)[1])
  const paths = new Set(assets.map(([path]) => path))
  assert.equal(paths.size, assets.length)
  for (const file of ['index.html', 'app.js', 'catalog.js', 'images/campus.svg', 'site.webmanifest'])
    assert.ok(paths.has(file))
  for (const [path, integrity] of assets) {
    assert.match(path, /^(images\/)?[a-z0-9-]+\.(js|html|css|webmanifest|webp|png|svg)$/)
    const file = await fetch(base + path)
    assert.ok(file.ok, path)
    const digest = createHash('sha256').update(Buffer.from(await file.arrayBuffer())).digest('base64')
    assert.equal(integrity, 'sha256-' + digest, path)
  }
})

test('安装入口、图标和快捷操作使用相同的子目录，版本号与发布版本一致', () => {
  const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
  const manifest = JSON.parse(read('public/site.webmanifest'))
  assert.equal(manifest.scope, './')
  assert.equal(manifest.start_url, './')
  for (const { url } of manifest.shortcuts) assert.match(url, /^\.\/#(home|menu|group|history|map)$/)
  for (const { src } of manifest.icons) assert.match(src, /^images\/[0-9]+\.png$/)
  const { version } = JSON.parse(read('package.json'))
  assert.ok(read('public/index.html').includes(`name="application-version" content="${version}"`))
})
