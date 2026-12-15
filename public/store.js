import { usual } from './places.js'
import { additions, guide, catalog } from './catalog.js'
import { samples } from './legacy.js'

const storageKey = 'eat-what:v4'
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
  return { ...data, preferred: [...usual], menu: [...custom, ...structuredClone(catalog)] }
}

// 只补新增项，不覆盖原有价格、恢复旧菜或改写主动清空的食库。
export function upgrade(data) {
  const keepBuiltins = data.menu.some((d) => guide.some((old) => old.id === d.id))
  const fresh = keepBuiltins
    ? additions.filter(
        (item) => !data.menu.some((d) => d.id === item.id || (d.name === item.name && d.hall === item.hall)),
      )
    : []
  return { ...data, preferred: data.preferred ?? [...usual], menu: [...data.menu, ...structuredClone(fresh)] }
}

export function load() {
  const current = localStorage.getItem(storageKey)
  if (current) return JSON.parse(current)
  const old = localStorage.getItem('eat-what:v2')
  return old ? upgrade(JSON.parse(old)) : migrate(JSON.parse(localStorage.getItem(legacyKey)))
}

export const save = (data) => localStorage.setItem(storageKey, JSON.stringify(data))
