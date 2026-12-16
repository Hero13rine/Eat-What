import { taste } from './taste.js'
import { searchQuery } from './search.js'

export const traits = ['清淡', '香辣', '高蛋白', '米饭', '面食', '小吃']
export const exclusions = ['面食', '汤粉', '米饭', '小吃', '清淡', '高蛋白']

function excluded(d, tag) {
  if (tag === '汤粉') return /汤粉|米粉|渔粉|鱼粉|火锅粉|螺蛳粉|酸辣粉/.test(d.name)
  return d.tags.includes(tag) || (tag === '面食' && /面(?!包)/.test(d.name))
}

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

export function recommend(menu, filter, history = [], likes = [], now = Date.now()) {
  const profile = taste(history, now)
  const favorites = new Set(likes)
  const preferred = new Set(filter.preferred)
  const scores = new Map()
  const reasons = new Map()
  const score = (d) => scores.get(d.id)
  const matches = searchQuery(filter.query)
  const halls = new Set(filter.halls ?? (filter.hall ? [filter.hall] : []))
  const list = menu.filter(
    (d) =>
      !filter.blocked?.has(d.id) &&
      !filter.avoid?.some((tag) => excluded(d, tag)) &&
      matches(d) &&
      (!filter.mild || !d.tags.includes('香辣')) &&
      (!filter.tag || d.tags.includes(filter.tag)) &&
      (!halls.size || halls.has(d.hall)) &&
      withinBudget(d, filter.max) &&
      (!filter.liked || favorites.has(d.id)),
  )
  for (const d of list) {
    const { points, reasons: why } = profile.affinity(d)
    const favorite = favorites.has(d.id)
    const usual = preferred.has(d.hall)
    const recent = profile.recent(d)
    // 近期惩罚大于所有正向权重之和，任何筛选下都保留可选项。
    scores.set(d.id, points + (favorite ? 8 : 0) + (usual ? 4 : 0) - (recent ? 20 : 0))
    if (favorite) why.unshift(['你的收藏', '你收藏过这道菜。'])
    if (usual) why.push(['常去餐厅', '这里在你的常去餐厅列表里。'])
    if (recent) why.unshift(['两天内吃过', '这道菜排在其他选择之后，想再吃也可以选。'])
    reasons.set(d.id, why)
  }
  list.sort((a, b) => score(b) - score(a))
  const ordered = filter.daily ? rotateTies(list, score, now) : list
  // 只在首页浏览时留一个尝鲜位，不介入主动搜索、收藏列表或饭局。
  if (filter.explore && profile.ready && !filter.query?.trim() && !filter.liked) {
    const index = ordered.findIndex((d, i) =>
      i >= 3 && !favorites.has(d.id) && !profile.last.has(d.id) && !preferred.has(d.hall),
    )
    if (index >= 3 && !profile.recent(ordered[2]) && !favorites.has(ordered[3].id)) {
      const [fresh] = ordered.splice(index, 1)
      ordered.splice(3, 0, fresh)
      reasons.get(fresh.id).unshift(['换个口味', '这家不在常去列表里，这道菜还没有本机就餐记录。'])
    }
  }
  return { list: ordered, reasons, last: profile.last }
}

export function rank(menu, filter, history, likes, now) {
  return recommend(menu, filter, history, likes, now).list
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
