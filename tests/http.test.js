import assert from 'node:assert/strict'
import test from 'node:test'
import { app } from '../server.js'
import { catalog } from '../public/catalog.js'
test('HTTPS 反代模式校验来源，菜单和静态文件可用', async (t) => {
  const origin = 'https://127.0.0.1'
  const server = app(false, origin)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const post = (from) =>
    fetch(base + '/api/rooms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', origin: from },
      body: JSON.stringify({ menu: catalog }),
    })
  assert.equal((await post('https://example.com')).status, 403)
  assert.equal((await post(origin)).status, 200)
  assert.equal(
    (await fetch(base + '/site.webmanifest')).headers.get('content-type'),
    'application/manifest+json',
  )
  assert.equal((await fetch(base + '/images/180.png')).status, 200)
  assert.equal((await fetch(base + '/package.json')).status, 404)
})
