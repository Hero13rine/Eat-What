import { spending } from './prices.js'

export function monthOf(time) {
  const d = new Date(time)
  return d.getFullYear() * 12 + d.getMonth()
}

function favorite(records, key) {
  const counts = new Map()
  for (const { d } of records) counts.set(d[key], (counts.get(d[key]) || 0) + 1)
  const top = Math.max(...counts.values())
  return [...counts].filter(([, count]) => count === top).map(([name]) => name)
}

export function monthReport(history, month) {
  const records = history.filter(({ time }) => monthOf(time) === month)
  if (!records.length) return null
  const start = new Date(records[0].time)
  start.setDate(1)
  const label = `${start.getFullYear()} 年 ${start.getMonth() + 1} 月`
  const offset = (start.getDay() + 6) % 7
  start.setMonth(start.getMonth() + 1, 0)
  const days = Array(start.getDate()).fill(0)
  for (const { time } of records) days[new Date(time).getDate() - 1]++
  const { total, missing } = spending(records)
  const paid = total === null ? '还没填过金额' : `已记实付 ¥${total.toFixed(2)}`
  const top = (key) => {
    const names = favorite(records, key)
    return names.length === 1 ? names[0] : `${names[0]}等 ${names.length} 项并列`
  }
  const lines = [
    `记录了 ${days.filter(Boolean).length} 天，共 ${records.length} 顿`,
    paid + (missing ? ` · ${missing} 顿待补` : ''),
    `常去餐厅 · ${top('hall')}`,
    `常吃菜品 · ${top('name')}`,
  ]
  return { label, offset, days, lines }
}
