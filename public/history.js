import { monthOf, monthReport } from './month.js'
import { main, e, icon, heading, btn, dialog, primary, photo, where } from './ui.js'
import { spending } from './prices.js'

const clock = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
const date = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' })
const fullDate = new Intl.DateTimeFormat('zh-CN', { year: 'numeric', month: 'long', day: 'numeric' })

function summary(records) {
  const { known, missing, total } = spending(records)
  const paid = total == null ? '还没填过金额' : `<small>¥</small>${total.toFixed(2)}`
  const hint = missing ? `${known} 顿已记价 · ${missing} 顿待补` : `共 ${known} 顿，均已记价`
  return `<section class="spending">
    <div><span>累计实付</span><strong>${paid}</strong><span>${hint}</span></div>
    <div class="receipt" aria-hidden="true"><img src="logo.svg" width="56" alt=""></div>
  </section>`
}

function row({ id, d, time }) {
  const value = d.price === null ? '补金额' : '¥' + d.price.toFixed(2)
  return `<div class="record">
    ${photo(d, true)}
    <div><strong>${e(d.name)}</strong>
      <p>${clock.format(time)} · ${e(d.hall)}</p>
    </div>
    <button class="payment" data-a="payment" data-id="${e(id)}"
      aria-label="${e(d.name)}，${value}，修改或撤销记录">${value}${icon('Pencil', 14)}</button>
  </div>`
}

function timeline(records) {
  const today = new Date()
  const yesterday = new Date(today)
  yesterday.setDate(today.getDate() - 1)
  const days = new Map()
  for (const record of records) {
    const day = new Date(record.time)
    const key = day.toDateString()
    if (!days.has(key)) days.set(key, { day, items: [] })
    days.get(key).items.push(record)
  }
  const sections = []
  for (const [key, { day, items }] of days) {
    let title = day.getFullYear() === today.getFullYear() ? date.format(day) : fullDate.format(day)
    if (key === today.toDateString()) title = '今天'
    if (key === yesterday.toDateString()) title = '昨天'
    const { total, missing } = spending(items)
    const subtotal = total === null ? '金额待补' : (missing ? '已记 ' : '') + '¥' + total.toFixed(2)
    sections.push(`<div class="row day" id="day-${monthOf(day)}-${day.getDate()}"><h2>${title}</h2><span>${subtotal}</span></div>
      <section class="panel">${items.map(row).join('')}</section>`)
  }
  return sections.join('')
}

export function historyPage(records) {
  main.innerHTML =
    heading('干饭记录', btn('toMenu', '补记一顿', 'Plus', 'primary')) +
    (records.length
      ? `<div class="journal">${summary(records)}
          ${btn('month', '查看月历和干饭月报', 'CalendarDays', 'month-entry', '0')}
          ${timeline(records)}</div>`
      : `<section class="empty first-meal">
          <div class="receipt" aria-hidden="true"><img src="logo.svg" width="56" alt=""></div>
          <h2>还没记过饭</h2><p>先记吃了什么，花了多少可以以后再补。</p>
          ${btn('go', '去选今天这顿', 'Utensils', 'primary')}
        </section>`)
}

export function editPayment({ id, d, time }) {
  dialog(
    '修改这顿饭',
    `<div class="record">${photo(d)}<div>
      <strong>${e(d.name)}</strong>${where(d)}<p>${fullDate.format(time)} · ${clock.format(time)}</p>
    </div></div>
    <form id="payment" data-id="${e(id)}">
      <label>这顿实付（元）
        <input name="paid" inputmode="decimal" type="number" step="0.01" min="0.01" max="999"
          value="${d.price ?? ''}" placeholder="留空表示未记价">
      </label>
      <small>只修改这条记录。食库参考价和饭局保持不变。</small>
      <div class="actions">
        ${btn('undo', '撤销记录', 'Trash2', 'danger', id)}${primary('保存金额')}
      </div>
    </form>`,
  )
}

// 只翻到有记录的月份，点亮的日期可直接回到当天明细。
export function showMonth(records, index = 0) {
  const months = [...new Set(records.map(({ time }) => monthOf(time)))].sort((a, b) => b - a)
  const month = months[index]
  const { label, days, offset, lines } = monthReport(records, month)
  const arrow = (i, text, name) =>
    `<button type="button" data-a="month" data-id="${i}" aria-label="${text}"
      ${months[i] == null ? 'disabled' : ''}>${icon(name)}</button>`
  const cells = days.map((count, i) => {
    const day = i + 1
    if (!count) return `<span>${day}</span>`
    return `<button data-a="day" data-id="${month}-${day}"
      aria-label="${day} 日，${count} 顿">${day}</button>`
  })
  const share = !!navigator.share
  dialog(
    '干饭月报',
    `<div class="row month-nav">
      ${arrow(index + 1, '上一个有记录的月份', 'ArrowLeft')}
      <strong>${label}</strong>
      ${arrow(index - 1, '下一个有记录的月份', 'ArrowRight')}
    </div>
    <div class="calendar">
      ${[...'一二三四五六日'].map((d) => `<small>${d}</small>`).join('')}
      ${'<span></span>'.repeat(offset)}${cells.join('')}
    </div>
    <div class="month-summary">${lines.map((s) => `<div>${e(s)}</div>`).join('')}</div>
    ${btn('shareMonth', share ? '分享月报文字' : '复制月报文字', share ? 'Share2' : 'Copy', 'primary full')}`,
    'month-sheet',
  )
  const text = [`Eat What · ${label}干饭月报`, ...lines].join('\n')
  const shareButton = document.querySelector('.month-sheet [data-a=shareMonth]')
  shareButton.onclick = async (ev) => {
    ev.stopPropagation()
    try {
      if (share) return await navigator.share({ text })
      await navigator.clipboard.writeText(text)
      shareButton.textContent = '已复制月报'
    } catch (error) {
      if (error.name !== 'AbortError') dialog('长按复制月报', `<p class="report-text">${e(text)}</p>`)
    }
  }
}
