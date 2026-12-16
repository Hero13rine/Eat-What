const day = 86400000

function increment(counts, key) {
  counts.set(key, (counts.get(key) || 0) + 1)
}

function median(values) {
  if (values.length < 3) return null
  values.sort((a, b) => a - b)
  const mid = Math.floor(values.length / 2)
  return (values[mid] + values[values.length - 1 - mid]) / 2
}

// 从确认记录即时计算。撤销或改价后无需同步另一份偏好数据。
export function taste(history, now) {
  const halls = new Map()
  const tags = new Map()
  const last = new Map()
  const paid = []
  let count = 0
  for (const record of history) {
    const { d, time } = record
    if (time > now) continue
    if (!last.has(d.id) || last.get(d.id).time < time) last.set(d.id, record)
    if (now - time >= 30 * day) continue
    count++
    increment(halls, d.hall)
    for (const tag of new Set(d.tags)) increment(tags, tag)
    if (d.price != null) paid.push(d.price)
  }
  const typical = median(paid)
  const recent = (d) => now - last.get(d.id)?.time < 2 * day
  const ready = count >= 3
  const frequent = (n) => ready && n >= 2 && n >= count / 3

  function affinity(d) {
    const tag = d.tags.filter((t) => frequent(tags.get(t))).sort((a, b) => tags.get(b) - tags.get(a))[0]
    const hall = frequent(halls.get(d.hall))
    const price = typical !== null && d.price != null && Math.abs(d.price - typical) <= 2
    const points = (tag ? 3 : 0) + (hall ? 2 : 0) + Number(price)
    const reasons = []
    if (tag) reasons.push([`最近常吃${tag}`, `近 30 天记了 ${count} 顿，有 ${tags.get(tag)} 顿带「${tag}」标签。`])
    if (hall) reasons.push(['最近常去这里', `近 30 天在${d.hall}记过 ${halls.get(d.hall)} 顿。`])
    if (price) reasons.push(['接近平时花费', `参考价与近 30 天 ${paid.length} 笔实付的中位数相差不超过 2 元。`])
    return { points, reasons }
  }
  return { last, recent, ready, affinity }
}
