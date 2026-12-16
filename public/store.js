import { usual } from './places.js'
import { additions, guide, catalog } from './catalog.js'
import { samples } from './legacy.js'
import { dish } from './food.js'

const storageKey = 'eat-what:v4'
const legacyKey = 'chishane-v1'
export function migrate(previous, initialMenu = catalog) {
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
  return { ...data, preferred: [...usual], menu: [...custom, ...structuredClone(initialMenu)] }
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

function read(storage, snapshot, initialMenu) {
  if (snapshot !== null) return JSON.parse(snapshot)
  const old = storage.getItem('eat-what:v2')
  if (old !== null) return upgrade(JSON.parse(old))
  const legacy = storage.getItem(legacyKey)
  if (legacy !== null) return migrate(JSON.parse(legacy))
  return migrate(null, initialMenu)
}

function verify(data) {
  if (
    typeof data.campus !== 'string' ||
    ![data.menu, data.likes, data.history, data.preferred].every(Array.isArray) ||
    new Set(data.menu.map((d) => d.id)).size !== data.menu.length
  )
    throw Error('本地数据格式异常')
  for (const item of data.menu) dish(item)
  if (data.reminders !== undefined) {
    const valid = (item) =>
      typeof item?.id === 'string' &&
      typeof item.blocked === 'boolean' &&
      typeof item.note === 'string' &&
      item.note.length <= 48
    if (!Array.isArray(data.reminders) || !data.reminders.every(valid))
      throw Error('本地便签格式异常')
  }
  const recordIds = new Set()
  for (const { id, time, d } of data.history) {
    if (typeof id !== 'string' || !id || recordIds.has(id)) throw Error('记录编号异常')
    if (!Number.isFinite(time) || Number.isNaN(new Date(time).getTime())) throw Error('记录时间异常')
    recordIds.add(id)
    dish(d)
  }
}

// 先一次性写入新快照，写入成功才更新页面使用的对象。保留旧键以便回退。
export function openProfile(getStorage = () => localStorage, initialMenu = catalog) {
  let storage, snapshot, data
  try {
    storage = getStorage()
    snapshot = storage.getItem(storageKey)
    data = read(storage, snapshot, initialMenu)
    verify(data)
  } catch {
    const warning = '无法读取本机数据，暂时只展示内置食库。请检查浏览器存储，原数据未改动。'
    return {
      data: migrate(null),
      warning,
      save() {
        throw Error(warning)
      },
    }
  }

  function save(changes) {
    const next = JSON.stringify({ ...data, ...changes })
    if (storage.getItem(storageKey) !== snapshot)
      throw Error('其他页面已更改食库或记录。本次修改未保存，请刷新后重试。')
    try {
      storage.setItem(storageKey, next)
    } catch {
      throw Error('保存失败，请检查浏览器存储空间和权限。上次保存的数据保持原样。')
    }
    snapshot = next
    Object.assign(data, changes)
  }

  return { data, save }
}

export function hasProfile() {
  try {
    return [storageKey, 'eat-what:v2', legacyKey].some((key) => localStorage.getItem(key) !== null)
  } catch {
    return true // 由 openProfile 展示存储错误。
  }
}

// 只用于首次选餐和用户主动补回内置菜。旧记录仍以本机快照为准。
export async function publicMenu(request = fetch) {
  try {
    const response = await request('api/catalog', { signal: AbortSignal.timeout(1500) })
    if (!response.ok) return catalog
    const rows = await response.json()
    if (!Array.isArray(rows) || !rows.length || rows.length > 300) return catalog
    const menu = rows.map(dish)
    if (new Set(menu.map((d) => d.id)).size === menu.length) return menu
  } catch {
    // 弱网、旧版服务器或格式异常时用随页面分发的食库。
  }
  return catalog
}
