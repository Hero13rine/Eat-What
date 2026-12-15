import { catalog } from './catalog.js'
import { samples } from './legacy.js'

const storageKey = 'eat-what:v2'
const legacyKey = 'chishane-v1'
export function migrate(previous) {
  const data = previous ?? { menu: [], likes: [], history: [], campus: '西电 · 南校区' }
  const unchanged = (d) =>
    samples.some(
      (s) =>
        s.id === d.id &&
        s.name === d.name &&
        s.price === d.price &&
        s.hall === d.hall &&
        s.stall === d.stall &&
        s.pic === d.pic &&
        s.tags.join() === d.tags.join(),
    )
  // 用户修改、收藏过的旧条目保留；旧版原始数据仍留在旧键内。
  const custom = data.menu.filter((d) => !unchanged(d) || data.likes.includes(d.id))
  return { ...data, menu: [...custom, ...structuredClone(catalog)] }
}
export function load() {
  const current = localStorage.getItem(storageKey)
  return current ? JSON.parse(current) : migrate(JSON.parse(localStorage.getItem(legacyKey)))
}
export const save = (data) => localStorage.setItem(storageKey, JSON.stringify(data))
