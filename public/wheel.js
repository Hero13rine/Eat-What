import { $, main, btn, heading, dialog, modal, empty, toast, e, icon, confirmLog, price, where } from './ui.js'
import { searchQuery } from './search.js'
import { places } from './places.js'

const colors = ['#ffab72', '#ffe097', '#a9d6bb', '#ffb6a9', '#b2d9de', '#ffcf85']
const shortNames = new Map(places.map(({ hall, label }) => [hall, label]))

function groupByHall(dishes) {
  const groups = new Map()
  for (const d of dishes) {
    if (!groups.has(d.hall)) groups.set(d.hall, [])
    groups.get(d.hall).push(d)
  }
  return groups
}

// 只在当前页面会话内使用，不写入首页筛选和就餐记录。
let shortlist = null
let unique = false

function showCandidates(dishes, refresh) {
  const rows = dishes.map((d) => {
    const hall = shortNames.get(d.hall) || d.hall
    const stall = d.stall === '位置待核实' ? '' : ' · ' + d.stall.replace(/ *(\d+(?:-\d+)?) 号窗口$/, '$1号')
    return `<li><label title="${e(d.hall)} · ${e(d.stall)}">
      <input type="checkbox" value="${e(d.id)}" ${!shortlist || shortlist.has(d.id) ? 'checked' : ''}>
      <strong>${e(d.name)}</strong>
      <small>${e(hall + stall)}</small>${price(d)}</label></li>`
  })
  dialog('挑选上盘的菜', `
    <div class="wheel-find">
      <input type="search" id="wheel-search" placeholder="搜菜名、档口或食堂" aria-label="搜索候选菜品" maxlength="80">
      <select id="wheel-sort" aria-label="菜品排序">
        <option value="personal">我的偏好</option>
        <option value="hall">按食堂</option>
        ${dishes.some((d) => d.price != null) ? '<option value="price">低价优先</option>' : ''}
      </select>
    </div>
    <div class="wheel-tools">
      <strong role="status"></strong>
      <button type="button" id="wheel-all">全选</button>
      <button type="button" id="wheel-clear">清空</button>
    </div>
    <div class="wheel-options"><ul>${rows.join('')}</ul><p hidden>没找到，换个关键词试试</p></div>
    <div class="row">
      <label class="wheel-rule"><input type="checkbox" ${unique ? 'checked' : ''}>本轮不重复</label>
      ${shortlist ? '<button id="wheel-restore">恢复全部菜品</button>' : ''}
    </div>
    <button type="button" class="primary" id="wheel-apply"></button>`, 'wheel-list')
  const search = $('#wheel-search')
  const options = $('.wheel-options')
  const inputs = [...options.querySelectorAll('input')]
  const byDish = new Map(dishes.map((d, i) => [d, inputs[i].closest('li')]))
  const sort = $('#wheel-sort')
  const apply = $('#wheel-apply')
  const all = $('#wheel-all')
  const clear = $('#wheel-clear')
  let restoring = false
  const checked = () => inputs.filter((input) => input.checked)
  function update() {
    const count = checked().length
    $('.wheel-tools strong').textContent = `已选 ${count} / ${inputs.length}`
    apply.disabled = !count
    apply.textContent = count ? `确定 · ${count} 道菜` : '至少选一道菜'
    if (restoring && count === inputs.length) apply.textContent = '确定恢复全部菜品'
  }
  function selectVisible(value) {
    for (const input of inputs) {
      if (!input.closest('li').hidden) input.checked = value
    }
    update()
  }
  all.onclick = () => selectVisible(true)
  clear.onclick = () => selectVisible(false)
  options.onchange = update
  function filterRows() {
    const query = search.value.trim()
    const matches = searchQuery(query)
    let found = false
    for (const [d, row] of byDish) {
      row.hidden = !matches({ ...d, tags: [] })
      if (!row.hidden) found = true
    }
    for (const section of options.querySelectorAll('section')) {
      section.hidden = !section.querySelector('li:not([hidden])')
    }
    options.querySelector('p').hidden = found
    all.disabled = clear.disabled = !found
    all.textContent = query ? '选中结果' : '全选'
    clear.textContent = query ? '取消结果' : '清空'
    options.scrollTop = 0
  }
  search.oninput = filterRows
  // 移动原有节点，切换排序时保留勾选和搜索结果。
  sort.onchange = () => {
    options.querySelectorAll('ul, section').forEach((node) => node.remove())
    function list(items) {
      const ul = document.createElement('ul')
      for (const d of items) ul.append(byDish.get(d))
      return ul
    }
    if (sort.value === 'hall') {
      for (const [hall, items] of groupByHall(dishes)) {
        const section = document.createElement('section')
        const heading = document.createElement('h3')
        heading.textContent = hall
        section.append(heading, list(items))
        options.append(section)
      }
    } else {
      const items = [...dishes]
      if (sort.value === 'price') items.sort((a, b) => (a.price ?? Infinity) - (b.price ?? Infinity))
      options.append(list(items))
    }
    filterRows()
  }
  const restore = $('#wheel-restore')
  if (restore) restore.onclick = () => {
    restoring = true
    search.value = ''
    filterRows()
    selectVisible(true)
  }
  apply.onclick = () => {
    const selected = checked()
    if (!selected.length) return
    const next = new Set(restoring ? [] : shortlist || [])
    for (const input of inputs) {
      if (input.checked) next.add(input.value)
      else next.delete(input.value)
    }
    const nextUnique = $('.wheel-rule input').checked
    const nextList = (restoring || !shortlist) && selected.length === inputs.length ? null : next
    modal.close()
    if (unique === nextUnique && (nextList === shortlist ||
      (shortlist?.size === nextList?.size && [...next].every((id) => shortlist.has(id))))) return
    shortlist = nextList
    unique = nextUnique
    refresh()
  }
  update()
}

function controls(filter, mode) {
  const modes = [['hall', '抽食堂', 'MapPin'], ['dish', '抽菜品', 'Utensils']]
  const tabs = modes.map(([id, name, symbol]) =>
    `<button type="button" data-a="wheelMode" data-id="${id}" aria-pressed="${id === mode}">
      ${icon(symbol)}${name}</button>`,
  )
  const byHall = mode === 'hall'
  const tags = byHall ? {} : {
    query: filter.query?.trim(),
    tag: filter.tag,
    max: filter.max && '¥' + filter.max + ' 以内',
    avoid: filter.avoid?.length && '不吃' + filter.avoid.join('、'),
    mild: filter.mild && '避开香辣',
    liked: filter.liked && '只看收藏',
  }
  const chips = Object.entries(tags)
    .filter(([, text]) => text)
    .map(([key, text]) => btn('removeFilter', e(text), 'X', 'accent', key))
  return `<div class="wheel-controls">
    ${heading('随机转盘', byHall ? '' : btn('filters', '筛选', 'SlidersHorizontal', 'soft'))}
    <div class="wheel-modes" role="group" aria-label="抽选方式">${tabs.join('')}</div>
    ${chips.length ? `<div class="filters">${chips.join('')}</div>` : ''}
  </div>`
}

function showRange(menu, selected = []) {
  const groups = groupByHall(menu)
  const options = [...groups].map(([hall, items]) =>
    `<label><input type="checkbox" name="halls" value="${e(hall)}" ${selected.includes(hall) ? 'checked' : ''}>
      <span>${e(hall)}</span><small>${items.length} 道</small></label>`,
  )
  dialog('选择参与抽选的食堂', `<form id="wheel-range">
    <div class="wheel-halls">${options.join('')}</div>
    <div class="row">
      <label class="wheel-rule"><input type="checkbox" ${unique ? 'checked' : ''}>本轮不重复</label>
      <button type="button" class="accent">不限食堂</button>
    </div>
    <button class="primary"></button>
  </form>`)
  const form = $('#wheel-range')
  const inputs = [...form.querySelectorAll('[name=halls]')]
  function update() {
    const count = inputs.filter((input) => input.checked).length
    form.querySelector('.primary').textContent = count ? `确定 · ${count} 家食堂` : '确定 · 全部食堂'
  }
  form.querySelector('.accent').onclick = () => {
    for (const input of inputs) input.checked = false
    update()
  }
  form.onchange = update
  form.onsubmit = () => { unique = form.querySelector('.wheel-rule input').checked }
  update()
}

function dishGrid(items, hall) {
  const options = items.map((d) => {
    const location = hall ? d.stall : shortNames.get(d.hall) || d.hall
    return `<button type="button" data-id="${e(d.id)}" title="${e(d.name)} · ${e(d.hall)} · ${e(d.stall)}"
      aria-pressed="${!shortlist || shortlist.has(d.id)}">
      <span>${e(d.name)}</span><small>${e(location)}${d.price == null ? '' : ' · ¥' + d.price}</small>
      ${icon('Check', 13)}</button>`
  })
  return `<div class="wheel-places" role="group" aria-label="参与抽选的菜品，可多选">${options.join('')}</div>`
}

// 每轮先无放回地抽取盘面，避免菜单过长时标签挤在一起。
const maxLabels = 12
const roundSize = 10

function sample(items) {
  if (items.length <= maxLabels) return items
  const copy = [...items]
  const round = []
  while (round.length < roundSize) {
    const index = Math.floor(Math.random() * copy.length)
    round.push(copy.splice(index, 1)[0])
  }
  return round
}

function drawDisc(disc, items, byHall) {
  const step = 360 / items.length
  const stops = []
  disc.replaceChildren()
  for (const [i, item] of items.entries()) {
    const repeat = i > 0 && i === items.length - 1 && i % colors.length === 0
    const color = repeat ? '#c9c1ea' : colors[i % colors.length]
    stops.push(`${color} ${i * step}deg ${(i + 1) * step}deg`)
    const label = document.createElement('span')
    label.textContent = byHall ? shortNames.get(item) || item : item.name
    const radians = (i * step * Math.PI) / 180
    label.style.left = 50 + 32 * Math.sin(radians) + '%'
    label.style.top = 50 - 32 * Math.cos(radians) + '%'
    if (items.length > 7) label.className = 'dense'
    disc.append(label)
  }
  disc.style.backgroundImage = `conic-gradient(from ${-step / 2}deg, ${stops.join(',')})`
}

export function wheelPage({ dishes: eligible, personal, menu, filter, noMatches, mode, refresh }) {
  const byHall = mode === 'hall'
  const dishes = !byHall && shortlist ? eligible.filter((d) => shortlist.has(d.id)) : eligible
  const groups = groupByHall(dishes)
  const choices = byHall ? [...groups.keys()] : dishes
  const sampled = choices.length > maxLabels
  const sampleHint = sampled ? `每轮随机上盘 ${roundSize} ${byHall ? '家' : '道'}` : ''
  const hint = unique ? (sampled ? `不重复 · 上盘 ${roundSize}` : '本轮不重复') : sampleHint
  const hall = filter.halls?.length === 1 ? filter.halls[0] : ''
  const scope = hall || (filter.halls?.length ? `${filter.halls.length} 家食堂` : '全部食堂')
  const tip = byHall
    ? (filter.halls?.length ? '参与抽选' : `共 ${choices.length} 家`)
    : (eligible.length > 4 ? '滑动挑菜' : '点选菜品')
  const grid = !byHall && eligible.length ? dishGrid(eligible, hall) : ''
  const picked = dishes.length !== eligible.length
  const label = byHall ? '选食堂' : `${picked ? '已挑' : '挑菜'} · ${dishes.length} 道`
  const unavailable = byHall && menu.length ? empty('没有可抽的食堂', btn('removeFilter', '恢复全部食堂', 'MapPin', 'soft', 'halls')) : ''
  const noSelection = () => empty('这里没有选中的菜', '<button class="soft" id="wheel-reset">恢复全部候选菜</button>')
  const stage = dishes.length ? `<div class="wheel-stage">
    <div class="wheel-face" aria-hidden="true"><div class="wheel-disc"></div></div>
    <button type="button" class="wheel-hub" aria-label="转一下"><img src="logo.svg" alt=""></button>
    <div class="wheel-pointer"></div>
  </div>` : eligible.length ? noSelection() : unavailable || noMatches()
  main.innerHTML = `<section class="wheel-page ${byHall ? 'by-hall' : 'by-dish'}">
    ${controls(filter, mode)}
    ${stage}
    <div class="wheel-panel">
      <div class="wheel-summary">
        <div class="wheel-result" role="status" aria-atomic="true">
          <strong>${e(scope)}</strong><small>${tip}</small>
        </div>
        <button type="button" class="${byHall ? 'wheel-range' : 'wheel-pool'}" aria-haspopup="dialog" ${(byHall ? menu : eligible).length ? '' : 'disabled'}>
          <span>${label}${hint ? `<small>${hint}</small>` : ''}</span>
          ${icon('ChevronRight', 16)}</button>
      </div>
      ${grid}
      <div class="wheel-actions">
        <button type="button" class="primary" id="spin">${icon('Dices', 21)}${byHall ? '随机抽食堂' : '随机抽菜品'}</button>
        <button type="button" class="primary" id="accept-wheel" hidden></button>
      </div>
    </div>
  </section>`

  const spin = $('#spin')
  const accept = $('#accept-wheel')
  const result = $('.wheel-result')
  if (byHall) $('.wheel-range').onclick = () => showRange(menu, filter.halls)
  else $('.wheel-pool').onclick = () => showCandidates(eligible, refresh)
  const tiles = $('.wheel-page .wheel-places')
  if (tiles) tiles.onclick = (event) => {
    const button = event.target.closest('button')
    if (!button) return
    const id = button.dataset.id
    if (button.ariaPressed === 'true' && dishes.length === 1) return toast('至少保留一道菜')
    // 快捷取消只排除点到的菜，切换食堂后其他菜仍然可用。
    if (!shortlist) shortlist = new Set(menu.map((d) => d.id))
    if (shortlist.has(id)) shortlist.delete(id)
    else shortlist.add(id)
    if (menu.every((d) => shortlist.has(d.id))) shortlist = null
    refresh()
  }
  const reset = $('#wheel-reset')
  if (reset) reset.onclick = () => {
    shortlist = null
    refresh()
  }
  if (!dishes.length) {
    spin.hidden = true
    return
  }
  const disc = $('.wheel-disc')
  const hub = $('.wheel-hub')
  const drawn = new Set()
  let angle = 0
  let round = sample(choices)
  drawDisc(disc, round, byHall)

  function showResult(item) {
    if (byHall) {
      result.innerHTML = `<strong>${e(item)}</strong><small>${groups.get(item).length} 道菜可选</small>`
      accept.dataset.a = 'drawHere'
      accept.dataset.id = item
      accept.innerHTML = '去这家选菜' + icon('ArrowRight', 16)
    } else {
      result.innerHTML = `<div class="wheel-dish"><strong>${e(item.name)}</strong>${price(item)}</div>${where(item)}`
      result.title = `${item.name} · ${item.hall} · ${item.stall}`
      accept.innerHTML = icon('Utensils') + '就吃这道'
      accept.onclick = () => confirmLog(item, true, personal(item.id))
    }
    if (unique) drawn.add(item)
    const remaining = choices.length - drawn.size
    const again = remaining ? '再抽一次' : '新一轮'
    spin.innerHTML = icon('RotateCw') + again
    if (unique && choices.length > 1) {
      $('.wheel-summary button small').textContent = remaining ? `不重复 · 剩 ${remaining} ${byHall ? '家' : '道'}` : '本轮已抽完'
    }
    spin.className = 'soft'
    accept.hidden = false
  }

  if (choices.length === 1) {
    spin.hidden = true
    hub.disabled = true
    showResult(choices[0])
    return
  }
  hub.onclick = () => spin.click()
  spin.onclick = async () => {
    if (spin.hasAttribute('aria-disabled')) return
    if ((sampled || unique) && !accept.hidden) {
      if (drawn.size === choices.length) drawn.clear()
      round = sample(choices.filter((item) => !drawn.has(item)))
      drawDisc(disc, round, byHall)
    }
    const index = Math.floor(Math.random() * round.length)
    const previous = angle
    angle = -index * 360 / round.length
    const end = angle + 4 * 360
    disc.style.rotate = angle + 'deg'
    const animate = round.length > 1 && disc.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches
    const motion = { duration: 1750, easing: 'cubic-bezier(.15,.64,.18,1)' }
    for (const label of disc.children) {
      label.style.rotate = -angle + 'deg'
      if (animate) label.animate({ rotate: [-previous + 'deg', -end + 'deg'] }, motion)
    }
    if (animate) {
      spin.setAttribute('aria-disabled', 'true')
      accept.hidden = true
      spin.textContent = '正在抽选…'
      result.textContent = byHall ? '正在抽食堂…' : '正在抽菜品…'
      const turn = disc.animate({ rotate: [previous + 'deg', end + 'deg'] }, motion)
      await turn.finished
      if (!disc.isConnected) return
      spin.removeAttribute('aria-disabled')
    }
    showResult(round[index])
  }
}
