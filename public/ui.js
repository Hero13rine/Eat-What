import { shot } from './photos.js'
import { dragSheet } from './motion.js'

const $ = (s) => document.querySelector(s),
  main = $('main'),
  modal = $('dialog')
const e = (v) => String(v).replace(/[&<>"']/g, (c) => '&#' + c.charCodeAt(0) + ';')
const icon = (n, w = 18) =>
  `<svg aria-hidden="true" width="${w}" height="${w}">
<use href="icons.svg#${n}"/>
</svg>`
const uid = () =>
  [...crypto.getRandomValues(new Uint8Array(16))].map((x) => x.toString(16).padStart(2, '0')).join('')
let timer
const options = (list, val) =>
  list.map((t) => `<option ${val === t ? 'selected' : ''}>${e(t)}</option>`).join('')
const action = (a, txt, cls = '', id = '') =>
  `<button type="button" class="${cls}" data-a="${a}" data-id="${e(id)}">${txt}</button>`
const btn = (a, txt, i, cls = 'soft', id = '') => action(a, (i ? icon(i) : '') + txt, cls, id)
const primary = (txt) => `<button class="primary">${txt}</button>`
const rays =
  '<svg width="32" height="32" viewBox="0 0 32 32" class="rays"><path d="m5 12 2-9m6 13 9-10m-3 17 10-3"/></svg>'
const heading = (title, right = '') =>
  `<div class="heading">
<h1>${title}${rays}</h1>${right}</div>`
const empty = (msg, content = '') =>
  `<section class="empty">
<img src="logo.svg" width="68" alt="">
<h3>${msg}</h3>${content}</section>`
function toast(msg) {
  const t = $('#toast')
  t.textContent = msg
  t.classList.add('on')
  clearTimeout(timer)
  timer = setTimeout(() => t.classList.remove('on'), 2400)
}
function dialog(title, html, className = '') {
  modal.className = className
  modal.style.transform = ''
  modal.setAttribute('aria-labelledby', 'dialog-title')
  modal.innerHTML = `<div class="row dialog-head">
<h2 id="dialog-title" tabindex="-1" autofocus>${title}</h2>${action('close', icon('X', 22), 'close')}</div>${html}`
  modal.querySelector('.close').ariaLabel = '关闭'
  if (!modal.open) modal.showModal()
  else modal.querySelector('#dialog-title').focus({ preventScroll: true })
  modal.scrollTop = 0
  dragSheet(modal)
}
function photo(d, lazy = false, personal = true) {
  const src = personal && shot(d)
  if (src) return `<img class="photo" draggable="false" src="${e(src)}" alt="${e(d.name)}实拍"
    ${lazy ? 'loading="lazy"' : ''}>`
  const pending = d.pic < 0
  const file = pending ? 'waiting' : d.pic
  const alt = pending ? '实拍待补' : e(d.name) + '示意图'
  return `<img class="photo${pending ? ' waiting' : ''}" src="images/${file}.webp" alt="${alt}"
    ${lazy ? 'loading="lazy"' : ''} draggable="false">`
}
const where = (d) =>
  `<div class="where">${icon('MapPin', 16)}<span>${e(d.hall)} · ${e(d.stall)}</span></div>`
const price = (d) =>
  d.price === null
    ? ''
    : `<b class="price">
<small>¥</small>${d.price}</b>`
function confirmLog(d, personal = false, reminder) {
  const usePrice = d.price === null ? '' : btn('usePrice', '用参考价 ¥' + d.price, null, 'plain accent')
  const remember = personal
    ? `<label class="line remember"><input id="remember" type="checkbox">用实付金额更新食库参考价</label>
       <small>勾选后用于预算筛选，导出菜单或发起饭局时也会包含此价。</small>`
    : ''
  dialog(
    '确认这顿饭',
    `<div class="record">${photo(d)}<div>
      <strong>${e(d.name)}</strong>${where(d)}
    </div></div>
    ${reminder?.blocked ? '<small class="danger">已设为暂不推荐</small>' : ''}
    ${reminder?.note ? `<p class="order-note">便签 · ${e(reminder.note)}</p>` : ''}
    <div class="row paid-header"><label for="paid">这顿实付（元）</label>${usePrice}</div>
    <input id="paid" type="number" inputmode="decimal" step="0.01" min="0.01" max="999"
      placeholder="留空只记菜品，之后可补">
    ${remember}
    <p>记下这顿后，两天内优先推荐其他菜。</p>
    ${btn('confirm', '记下这顿', 'Check', 'primary full')}`,
  )
  modal.pending = d
}

export {
  $,
  main,
  modal,
  e,
  icon,
  uid,
  options,
  action,
  btn,
  primary,
  heading,
  empty,
  toast,
  dialog,
  photo,
  where,
  price,
  confirmLog,
}
