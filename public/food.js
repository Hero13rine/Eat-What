export const traits = ['清淡', '香辣', '高蛋白', '米饭', '面食', '小吃']
export const cleanText = (s, n = 28) => (typeof s === 'string' && s.trim().length <= n ? s.trim() : '')
export const amount = (price) =>
  price === null ||
  (Number.isFinite(price) && price > 0 && price <= 999 && Number(price.toFixed(2)) === price)

export function dish(input) {
  const { id, name, price, hall, stall, tags, pic } = input || {}
  if (
    typeof id !== 'string' ||
    !/^[a-z0-9-]{1,48}$/.test(id) ||
    !cleanText(name) ||
    !cleanText(hall) ||
    !cleanText(stall) ||
    !amount(price) ||
    !Array.isArray(tags) ||
    tags.length > traits.length ||
    !tags.every((tag) => traits.includes(tag)) ||
    !Number.isInteger(pic) ||
    pic < -1 ||
    pic > 25
  )
    throw Error('请检查菜品信息')
  return { id, name: name.trim(), price, hall: hall.trim(), stall: stall.trim(), tags, pic }
}

export function withinBudget(d, max) {
  return max == null || (d.price != null && d.price <= max)
}

const normalize = (text) => text.normalize('NFKC').toLowerCase()

function searchQuery(query = '') {
  const words = normalize(query).split(/[\s,、]+/).filter(Boolean)
  if (!words.length) return () => true
  return (d) => {
    const fields = [d.name, d.hall, d.stall, ...d.tags].map((s) => normalize(s).replace(/\s/g, ''))
    return words.every((word) => fields.some((field) => field.includes(word)))
  }
}

// 按本地日历轮换每个同分组，跨夏令时也只轮换一天。
function rotateTies(list, score, now) {
  const date = new Date(now)
  const day = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86400000
  const result = []
  for (let start = 0; start < list.length;) {
    let end = start + 1
    while (end < list.length && score(list[start]) === score(list[end])) end++
    const pivot = start + (day % (end - start))
    result.push(...list.slice(pivot, end), ...list.slice(start, pivot))
    start = end
  }
  return result
}

export function rank(menu, filter, history = [], likes = [], now = Date.now()) {
  const recent = new Set(history.filter((h) => now - h.time < 48 * 3600000).map((h) => h.d.id))
  const favorites = new Set(likes)
  const preferred = new Set(filter.preferred)
  const score = (d) =>
    2 * Number(favorites.has(d.id)) + Number(preferred.has(d.hall)) - 4 * Number(recent.has(d.id))
  const matches = searchQuery(filter.query)
  const list = menu
    .filter(
      (d) =>
        matches(d) &&
        (!filter.mild || !d.tags.includes('香辣')) &&
        (!filter.tag || d.tags.includes(filter.tag)) &&
        (!filter.hall || d.hall === filter.hall) &&
        withinBudget(d, filter.max) &&
        (!filter.liked || favorites.has(d.id)),
    )
    .sort((a, b) => score(b) - score(a))
  return filter.daily ? rotateTies(list, score, now) : list
}

// 只调整候选卡顺序，保留同一道菜的不同窗口。
export function alternatives(list, selected, offset = 0) {
  const others = list.filter((d) => d.id !== selected.id)
  const names = new Set([selected.name])
  const pictures = new Set([selected.pic])
  const distinct = []
  const repeats = []
  for (let i = 0; i < others.length; i++) {
    const d = others[(i + offset) % others.length]
    if (names.has(d.name) || (d.pic >= 0 && pictures.has(d.pic))) {
      repeats.push(d)
    } else {
      distinct.push(d)
      names.add(d.name)
      pictures.add(d.pic)
    }
    if (distinct.length === 4) break
  }
  return distinct.concat(repeats).slice(0, 4)
}

function pick(options, p) {
  const allowed = options.filter((d) => withinBudget(d, p.max) && (!p.mild || !d.tags.includes('香辣')))
  const preferred = p.tag ? allowed.filter((d) => d.tags.includes(p.tag)) : allowed
  const choices = preferred.length ? preferred : allowed
  return { p, d: choices[0], ok: preferred.length > 0 }
}

export function match(menu, people) {
  if (!people.length) return []
  const halls = new Map()
  for (const d of menu) {
    if (!halls.has(d.hall)) halls.set(d.hall, [])
    halls.get(d.hall).push(d)
  }
  const plans = []
  for (const [hall, options] of halls) {
    // 仅在已知价格间比较，绝不把未知价当作免费。
    options.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity))
    const picks = people.map((person) => pick(options, person))
    if (picks.some((x) => !x.d)) continue
    const total = picks.some((x) => x.d.price === null)
      ? null
      : picks.reduce((n, x) => n + Math.round(x.d.price * 100), 0) / 100
    plans.push({ hall, picks, hits: picks.filter((x) => x.ok).length, total })
  }
  return plans.sort((a, b) => b.hits - a.hits || (a.total ?? Infinity) - (b.total ?? Infinity))
}
