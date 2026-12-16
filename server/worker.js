// revision 和 assets 由 offlineWorker 注入。相对路径始终以本应用的注册范围为准。
const scope = self.registration.scope
const prefix = 'eat-what:static:' + scope + ':'
const cacheName = prefix + revision
const urls = new Map(assets.map(([file, integrity]) => [new URL(file, scope).href, integrity]))

self.addEventListener('install', (event) => {
  event.waitUntil(prepare())
})

async function prepare() {
  const cache = await caches.open(cacheName)
  // 一次性写入，下载不完整或发布过程中资源变化时保留可用的旧版。
  const requests = [...urls].map(([url, integrity]) => new Request(url, { integrity, cache: 'reload' }))
  await cache.addAll(requests)
  // 仅切换下一次打开使用的资源，正在填写的页面由用户决定何时刷新。
  await self.skipWaiting()
}

self.addEventListener('activate', (event) => {
  event.waitUntil(activate())
})

async function activate() {
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix) && key !== cacheName) await caches.delete(key)
  }
  await self.clients.claim()
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return
  const url = new URL(request.url)
  url.hash = ''
  if (request.mode === 'navigate') {
    url.search = ''
    if (url.href === scope) url.pathname += 'index.html'
  }
  // 未列入清单的请求交给浏览器，尤其是饭局、公共菜单和定位相关请求。
  if (!urls.has(url.href)) return
  event.respondWith(readAsset(url.href, request))
})

async function readAsset(key, request) {
  try {
    const cached = await caches.match(key, { cacheName })
    if (cached) return cached
  } catch {
    // 系统回收缓存后仍可在线使用。
  }
  return fetch(request)
}
