// 仅在回滚到不带离线功能的版本时，作为旧版 public/sw.js 提供。
self.addEventListener('install', (event) => event.waitUntil(self.skipWaiting()))
self.addEventListener('activate', (event) => event.waitUntil(retire()))

async function retire() {
  const prefix = 'eat-what:static:' + self.registration.scope + ':'
  for (const key of await caches.keys()) {
    if (key.startsWith(prefix)) await caches.delete(key)
  }
  await self.registration.unregister()
}
