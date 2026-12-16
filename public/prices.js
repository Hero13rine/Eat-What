import { menuKey } from './menu-merge.js'
import { exclusions, amount, withinBudget } from './food.js'

export function readFilter(current, { max, halls, liked, mild, avoid = [] }) {
  const skipped = exclusions.filter((tag) => avoid.includes(tag))
  if (skipped.length > 2) throw Error('这顿最多排除两项')
  const budget = max === '' || max == null ? null : Number(max)
  if (!amount(budget)) throw Error('预算需在 0.01 至 999 元之间，最多两位小数')
  return {
    halls,
    liked: !!liked,
    mild: !!mild,
    avoid: skipped,
    tag: (mild && current.tag === '香辣') || skipped.includes(current.tag) ? '' : current.tag,
    query: current.query,
    max: budget,
  }
}

// 输入已满足其他条件的列表。显示预算结果时复用推荐引擎的判断。
export function budgetStats(items, max) {
  const unknown = items.filter((d) => d.price === null).length
  const eligible = items.filter((d) => withinBudget(d, max)).length
  const over = max == null ? 0 : items.length - unknown - eligible
  return { unknown, eligible, over }
}

export function budgetPreview(criteria, pools) {
  const items = pools({ ...criteria, max: null })
  const counts = budgetStats(items, criteria.max)
  return { items, counts, needsPrices: !counts.eligible && counts.unknown > 0 }
}

// 空白行不修改。发现无效价格或条目变化时整批中止。
export function fillPrices(menu, entries) {
  const prices = new Map()
  for (const [id, raw] of entries) {
    if (raw === '') continue
    const price = Number(raw)
    if (typeof raw !== 'string' || !amount(price) || prices.has(id))
      throw Error('请检查价格，每道菜只能填一次，最多两位小数')
    prices.set(id, price)
  }
  if (!prices.size) throw Error('先填一个价格吧')
  let count = 0
  const updated = menu.map((d) => {
    if (!prices.has(d.id) || d.price !== null) return d
    count++
    return { ...d, price: prices.get(d.id) }
  })
  if (count !== prices.size) throw Error('菜单已变化，请重新打开补价页面')
  return { menu: updated, count }
}

// 全部金额以分相加。没有填过金额时没有总额。
export function spending(records) {
  let known = 0
  let fen = 0
  for (const { d } of records) {
    if (d.price === null) continue
    known++
    fen += Math.round(d.price * 100)
  }
  return { known, missing: records.length - known, total: known ? fen / 100 : null }
}

export function correctPayment(records, id, raw) {
  const price = raw === '' ? null : Number(raw)
  if (!amount(price)) throw Error('请检查实付金额')
  const record = records.find((item) => item.id === id)
  if (!record) throw Error('这条记录已不存在')
  return records.map((item) => (item === record ? { ...item, d: { ...item.d, price } } : item))
}

// 实付快照仅供本人确认，不随菜单自动分享。改名、换窗口和过期记录不复用。
export function paymentHints(menu, history, now = Date.now()) {
  const keys = new Map(menu.map((d) => [d.id, menuKey(d)]))
  const hints = new Map()
  for (const { d, time } of history) {
    if (time > now || now - time >= 30 * 86400000 || d.price === null) continue
    if (keys.get(d.id) !== menuKey(d) || hints.get(d.id)?.time >= time) continue
    hints.set(d.id, { time, price: d.price })
  }
  return hints
}
