const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const phone = matchMedia('(max-width: 740px)')

function play(element, frames, duration = 220) {
  if (!element?.animate || reduced.matches) return
  element.animate(frames, { duration, easing: 'cubic-bezier(.2,.8,.26,1)' })
}

export function reveal(element, direction = 0) {
  const start = direction
    ? `translateX(${direction * 32}px) rotate(${direction * 1.5}deg) scale(.97)`
    : 'translateY(7px)'
  play(element, [{ opacity: 0.35, transform: start }, { opacity: 1, transform: 'none' }])
}

export function pop(element) {
  play(element, [{ transform: 'scale(.8)' }, { transform: 'scale(1.24)' }, { transform: 'none' }], 280)
}

// 保留原生上下滚动、捏合和屏幕边缘返回手势。只在松手时换菜或打开确认框。
export function swipe(cover, canSkip, change) {
  let drag = null
  const image = cover.querySelector('img')
  const hint = cover.querySelector('.gesture')
  const idle = hint.textContent
  const threshold = 54
  const reset = () => {
    drag = null
    image.style.transform = ''
    hint.textContent = idle
    delete hint.dataset.intent
  }
  cover.classList.add('swipeable')
  cover.onpointerdown = (ev) => {
    if (!ev.isPrimary) return reset()
    if (ev.pointerType === 'mouse') return
    if (ev.clientX < 22 || ev.clientX > innerWidth - 22) return
    drag = { id: ev.pointerId, x: ev.clientX, y: ev.clientY }
  }
  cover.onpointermove = (ev) => {
    if (drag?.id !== ev.pointerId) return
    const dx = ev.clientX - drag.x
    const dy = ev.clientY - drag.y
    if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) return reset()
    if (Math.abs(dx) < 6 || (dx < 0 && !canSkip)) {
      hint.textContent = idle
      delete hint.dataset.intent
      image.style.transform = ''
      return
    }
    // 轻点仍交给收藏和理由按钮。横拖时再由整张图接管，避免误点。
    cover.setPointerCapture(ev.pointerId)
    const ready = Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * 1.5
    hint.textContent = ready ? (dx < 0 ? '松手换菜' : '松手去确认') : idle
    hint.dataset.intent = ready ? (dx < 0 ? 'skip' : 'pick') : ''
    if (reduced.matches) return
    const shift = Math.min(27, Math.max(-27, dx * 0.17))
    image.style.transform = `translateX(${shift}px) scale(1.035)`
  }
  cover.onpointercancel = reset
  cover.onlostpointercapture = (ev) => {
    if (ev.target === cover) reset()
  }
  cover.onpointerup = (ev) => {
    if (drag?.id !== ev.pointerId) return
    const dx = ev.clientX - drag.x
    const dy = ev.clientY - drag.y
    const start = image.style.transform
    reset()
    if ((dx > 0 || canSkip) && Math.abs(dx) >= threshold && Math.abs(dx) > Math.abs(dy) * 1.5)
      change(dx < 0 ? 1 : -1)
    else if (start) play(image, [{ transform: start }, { transform: 'none' }], 170)
  }
}

export function dragSheet(modal) {
  const head = modal.querySelector('.dialog-head')
  let start
  function reset() {
    start = undefined
    modal.style.transform = ''
  }
  head.onpointerdown = (ev) => {
    if (!phone.matches || !ev.isPrimary || ev.target.closest('button, a')) return
    start = ev.clientY
    head.setPointerCapture(ev.pointerId)
  }
  head.onpointermove = (ev) => {
    if (start === undefined || reduced.matches) return
    modal.style.transform = `translateY(${Math.max(0, ev.clientY - start)}px)`
  }
  head.onpointerup = (ev) => {
    if (start === undefined) return
    const close = ev.clientY - start > Math.min(86, modal.clientHeight * 0.28)
    const from = modal.style.transform
    reset()
    if (close) modal.close()
    else if (from) play(modal, [{ transform: from }, { transform: 'none' }], 200)
  }
  head.onlostpointercapture = head.onpointercancel = reset
}

// 键盘打开后，浏览器可能只平移了页面，补价列表自身仍停留在原处。
function revealField(field, viewport) {
  if (document.activeElement !== field) return
  const scroller = field.closest('.price-list, dialog')
  const box = scroller?.getBoundingClientRect()
  const top = Math.max(box?.top ?? 0, viewport.offsetTop)
  const bottom = Math.min(box?.bottom ?? Infinity, viewport.offsetTop + viewport.height)
  const rect = field.getBoundingClientRect()
  if (rect.top >= top + 6 && rect.bottom <= bottom - 6) return
  const offset = (rect.top + rect.bottom - top - bottom) / 2
  if (scroller) scroller.scrollTop += offset
  else window.scrollBy(0, offset)
}

// iOS 键盘有时只缩小 visualViewport，布局视口和 dvh 仍保持不变。
export function followKeyboard() {
  const viewport = window.visualViewport
  if (!viewport) return
  let frame
  function update(event) {
    const field = document.activeElement
    const typing = field?.matches('input, select, textarea')
    const gap = innerHeight - viewport.height - viewport.offsetTop
    const inset = typing && viewport.scale === 1 && gap > 100 ? gap : 0
    const style = document.documentElement.style
    style.setProperty('--keyboard', inset + 'px')
    style.setProperty('--visible-height', viewport.height + 'px')
    document.body.classList.toggle('typing', inset > 0)
    // 只在键盘改变可见高度或切换输入框时纠偏，允许手动滚到其他内容。
    if (event?.type === 'scroll') return
    cancelAnimationFrame(frame)
    if (inset) frame = requestAnimationFrame(() => revealField(field, viewport))
  }
  viewport.addEventListener('resize', update)
  viewport.addEventListener('scroll', update)
  document.addEventListener('focusin', update)
  document.addEventListener('focusout', () => requestAnimationFrame(() => update()))
}
