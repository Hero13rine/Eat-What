import { offlineWorker } from './server/offline.js'
import { execFile } from 'node:child_process'
import { catalog } from './public/catalog.js'
import { readCatalog } from './server/catalog.js'
import { createServer } from 'node:http'
import { createRooms, RequestError } from './server/rooms.js'
import { readFile } from 'node:fs/promises'
import { networkInterfaces } from 'node:os'
import { extname } from 'node:path'
import { fileURLToPath } from 'node:url'
const types = {
  '.webmanifest': 'application/manifest+json',
  '.png': 'image/png',
  '.html': 'text/html',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
  '.js': 'text/javascript',
  '.webp': 'image/webp',
}
export function app(lan = false, origin = '', db = null) {
  const worker = offlineWorker()
  const request = createRooms()
  const ips = () =>
    lan
      ? Object.values(networkInterfaces())
          .flat()
          .filter(
            (i) => i.family === 'IPv4' && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address),
          )
          .map((i) => i.address)
      : []
  return createServer(async (req, res) => {
    const json = (data, status = 200) => {
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      })
      res.end(JSON.stringify(data))
    }
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; img-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    )
    try {
      const path = req.url.split('?')[0]
      const port = req.socket.localPort
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Cache-Control', 'no-cache')
      if (
        origin
          ? req.headers.host?.split(':')[0] !== new URL(origin).hostname
          : !['localhost', '127.0.0.1', ...ips()].includes(req.headers.host?.split(':')[0])
      )
        return json({ error: '无效地址' }, 403)
      if (path === '/sw.js') {
        res.setHeader('Content-Type', 'text/javascript; charset=utf-8')
        return res.end(worker)
      }
      if (!path.startsWith('/api/')) {
        const file = path === '/' ? '/index.html' : path
        if (!/^\/(images\/)?[a-z0-9-]+\.[a-z]+$/.test(file) || !types[extname(file)])
          return json({}, 404)
        const content = await readFile(new URL('./public' + file, import.meta.url))
        res.setHeader('Content-Type', types[extname(file)])
        return res.end(content)
      }
      if (path === '/api/catalog') {
        if (req.method !== 'GET') return json({}, 405)
        return json(db ? readCatalog(db) : catalog)
      }
      if (path === '/api/network') return json({ ips: ips().map((ip) => 'http://' + ip + ':' + port) })
      const route = path.match(/^\/api\/rooms(?:\/([a-f0-9]{32}))?$/)
      if (!route) return json({}, 404)
      const id = route[1]
      let body
      if (req.method === 'POST') {
        if (
          req.headers['content-type'] !== 'application/json' ||
          ((origin || req.headers.origin) &&
            req.headers.origin !== (origin || 'http://' + req.headers.host))
        )
          return json({ error: '请求来源无效' }, 403)
        let size = 0,
          chunks = []
        for await (const chunk of req) {
          size += chunk.length
          if (size > 128000) return json({ error: '菜单过大' }, 413)
          chunks.push(chunk)
        }
        try {
          body = JSON.parse(Buffer.concat(chunks))
        } catch {
          throw new RequestError(400, 'JSON 无效')
        }
        if (!body || Array.isArray(body) || typeof body !== 'object')
          throw new RequestError(400, '请求格式无效')
      } else if (req.method !== 'GET' || !id) return json({}, 405)
      json(request(id, body))
    } catch (e) {
      if (e instanceof RequestError) return json({ error: e.message }, e.status)
      if (e.code === 'ENOENT') return json({}, 404)
      json({ error: '服务异常，请稍后重试' }, 500)
    }
  })
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const lan = process.argv.includes('--lan')
  const port = Number(process.env.PORT || (lan ? 4322 : 4321))
  const url = 'http://127.0.0.1:' + port
  const launch = () => {
    if (process.argv.includes('--open') && process.platform === 'darwin') execFile('open', [url])
  }
  const origin = process.env.PUBLIC_ORIGIN || ''
  if (origin && (new URL(origin).origin !== origin || !origin.startsWith('https://') || lan))
    throw Error('需要独立的 HTTPS origin')
  let db
  if (process.env.MENU_DB) {
    const { DatabaseSync } = await import('node:sqlite')
    db = new DatabaseSync(process.env.MENU_DB, { readOnly: true })
    if (!readCatalog(db).length) throw Error('公共食库为空')
  }
  app(lan, origin, db)
    .listen(port, lan || process.env.CONTAINER === '1' ? '0.0.0.0' : '127.0.0.1', () => {
      console.log('吃了吗您 · ' + url + (lan ? ' （局域网共享已开启）' : '') + '\n按 Control+C 停止服务')
      launch()
    })
    .on('error', async (err) => {
      if (err.code !== 'EADDRINUSE') throw err
      const r = await fetch(url + '/api/network').catch(() => null)
      if (r?.ok && Array.isArray((await r.json().catch(() => null))?.ips)) {
        console.log('服务已在运行 ' + url)
        launch()
      } else {
        console.error('端口已被其他程序占用', port)
        process.exitCode = 1
      }
    })
}
