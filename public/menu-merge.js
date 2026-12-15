import { dish, rank } from './food.js'

// 同名的不同窗口仍是不同选项。只统一全半角、大小写和连续空白。
export function menuKey({ hall, stall, name }) {
  const parts = [hall, stall, name].map((s) => s.normalize('NFKC').trim().toLowerCase().replace(/\s+/g, ' '))
  return JSON.stringify(parts)
}

export function exportItems(menu) {
  return menu.map(({ hall, stall, name, price, tags }) => ({ hall, stall, name, price, tags }))
}

// 排序只影响同分餐厅的先后。发出请求前丢弃额外字段和本机菜品编号。
export function roomSnapshot(menu, preferred) {
  return rank(menu, { preferred }).map((item, index) => dish({ ...item, id: 'room-' + index }))
}

function localIndex(menu) {
  const index = new Map()
  for (const item of menu) {
    const key = menuKey(item)
    index.set(key, index.has(key) ? null : item)
  }
  return index
}

function incomingIndex(raw) {
  if (!Array.isArray(raw) || !raw.length || raw.length > 300) throw Error('一次可导入 1 至 300 项')
  const index = new Map()
  for (const row of raw) {
    const item = dish({ ...row, pic: -1, id: 'incoming' })
    const key = menuKey(item)
    const existing = index.get(key)
    if (existing === undefined) index.set(key, item)
    else if (existing && item.price !== null) {
      if (existing.price === null) index.set(key, item)
      else if (item.price !== existing.price) index.set(key, null)
    }
  }
  return index
}

export function compareMenus(menu, raw) {
  const current = localIndex(menu)
  const changes = []
  let ambiguous = 0
  for (const [key, item] of incomingIndex(raw)) {
    const local = current.get(key)
    if (item === null || local === null) {
      ambiguous++
    } else if (!local) {
      changes.push({ kind: 'add', item })
    } else if (item.price !== null && local.price !== item.price) {
      const kind = local.price === null ? 'fill' : 'replace'
      changes.push({ kind, item, id: local.id, before: local.price })
    }
  }
  return { changes, ambiguous }
}

// 只执行用户勾选的差异，已有条目只允许更新价格。
export function mergeMenu(menu, changes, selected, makeId) {
  const current = localIndex(menu)
  const keys = new Set()
  const ids = new Set(menu.map((d) => d.id))
  const added = []
  const prices = new Map()
  for (const i of selected) {
    const change = changes[i]
    if (!Number.isInteger(i) || !change) throw Error('请重新选择要保存的条目')
    const { kind, item, id, before } = change
    const key = menuKey(item)
    const local = current.get(key)
    if (keys.has(key)) throw Error('条目重复')
    keys.add(key)
    if (kind === 'add') {
      const fresh = makeId()
      if (current.has(key) || ids.has(fresh)) throw Error('食库已变化，请重新比对')
      added.push(dish({ ...item, id: fresh, pic: -1 }))
      ids.add(fresh)
    } else {
      if (!local || local.id !== id || local.price !== before || item.price === null)
        throw Error('价格已变化，请重新比对')
      prices.set(id, dish(item).price)
    }
  }
  if (!keys.size) throw Error('请先勾选需要的条目')
  const updated = menu.map((d) => (prices.has(d.id) ? { ...d, price: prices.get(d.id) } : d))
  return { menu: [...added, ...updated], added: added.length, priced: prices.size }
}
