import { appLink, mobileApp, showApp } from './offline.js'
import { bindPhoto, openPhotos, storeShots } from './photos.js'
import {
  $,
  main,
  modal,
  e,
  icon,
  uid,
  options,
  btn,
  primary,
  heading,
  empty,
  toast,
  dialog,
  confirmLog,
} from './ui.js'
import { rank, recommend, alternatives, traits, dish } from './food.js'
import { catalog, isBuiltin } from './catalog.js'
import { places } from './places.js'
import { quickPlaces, preferences } from './location.js'
import { locationDialog } from './map.js'
import { editPrice, provenance } from './reference.js'
import { card, hero } from './cards.js'
import { wheelPage } from './wheel.js'
import { followKeyboard, pop, reveal, swipe } from './motion.js'
import { budgetPreview, correctPayment, fillPrices, readFilter } from './prices.js'
import { showFilter, priceSheet } from './filters.js'
import { editPayment, historyPage, showMonth } from './history.js'
import { exportMenu, importMenu, manageMenu } from './exchange.js'
import { menuKey, mergeMenu } from './menu-merge.js'
import { hasProfile, openProfile, publicMenu } from './store.js'
import { groupPage, loadRoom, stopRoom, join, roomAction } from './group.js'
const pages = {
  home: ['House', '今天吃啥'],
  wheel: ['Dices', '转盘'],
  group: ['UsersRound', '饭搭子'],
  menu: ['BookOpen', '食库'],
  history: ['History', '干饭记录'],
}
const initialMenu = navigator.onLine ? publicMenu() : Promise.resolve(catalog)
const photosReady = openPhotos()
const { data, save, warning } = hasProfile() ? openProfile() : openProfile(undefined, await initialMenu)
if (warning) $('#storage-warning').textContent = warning
let page,
  filter = {},
  selected,
  offset = 0,
  term = '',
  onlyLikes = false,
  searchOpen = false
const current = () => data.menu.find((x) => x.id === selected)
const liked = (id) => data.likes.includes(id)
const halls = () => [...new Set(data.menu.map((d) => d.hall))]
function pruneHalls() {
  const available = halls()
  filter.halls = filter.halls?.filter((hall) => available.includes(hall))
}
// 个人偏好只放在本机快照里，菜单、饭局和历史记录不携带便签。
const personal = (id) => data.reminders?.find((item) => item.id === id)
const blocked = () => new Set(data.reminders?.filter((item) => item.blocked).map((item) => item.id))
const picks = (criteria = filter) =>
  recommend(
    data.menu,
    { ...criteria, blocked: blocked(), daily: true, explore: true, preferred: data.preferred },
    data.history,
    data.likes,
  )
const pools = (criteria) => picks(criteria).list
let wheelMode = 'hall'
let previousRange

function renderWheel() {
  const oldGrid = $('.wheel-places')
  const scrollTop = oldGrid?.scrollTop || 0
  const focused = oldGrid?.contains(document.activeElement) ? document.activeElement.dataset.id : null
  // 挑菜按偏好稳定排序，同分保持食库顺序，不插入首页的尝鲜位。
  const criteria = wheelMode === 'hall' ? { halls: filter.halls } : filter
  const skipped = blocked()
  const menu = data.menu.filter((d) => !skipped.has(d.id))
  const dishes = rank(menu, { ...criteria, preferred: data.preferred }, data.history, data.likes)
  wheelPage({ dishes, personal, menu, filter, noMatches, mode: wheelMode, refresh: renderWheel })
  const grid = $('.wheel-page .wheel-places')
  if (!grid) return
  grid.scrollTop = scrollTop
  if (focused != null) {
    const button = [...grid.children].find((item) => item.dataset.id === focused)
    button?.focus({ preventScroll: true })
  }
}

function searchBox(value) {
  return `<label class="search">${icon('Search')}
    <input type="search" autocomplete="off" enterkeyhint="search" aria-label="搜索菜品" maxlength="80" placeholder="搜老综排骨" value="${e(value)}">
    <span class="count" role="status"></span></label>`
}

function bindSearch(onInput) {
  const input = $('.search input')
  let previous = input.value
  input.oninput = input.oncompositionend = (ev) => {
    if (ev.isComposing || previous === input.value) return
    previous = input.value
    onInput(input.value)
  }
  input.onkeydown = (ev) => {
    if (ev.key === 'Enter' && !ev.isComposing) input.blur()
  }
}

function updateCount(count) {
  $('.search .count').textContent = count + ' 项'
}

const appliedFilters = () => ({
  halls:
    filter.halls?.length > 1
      ? `${filter.halls.length} 个地点`
      : !places.some((p) => p.hall === filter.halls?.[0]) && filter.halls?.[0],
  max: filter.max && '¥' + filter.max + ' 以内',
  avoid: filter.avoid?.length && '不吃' + filter.avoid.join('、'),
  mild: filter.mild && '避开香辣',
  liked: filter.liked && '只看收藏',
})

function mealTime() {
  const hour = new Date().getHours()
  if (hour >= 5 && hour < 10) return ['morning', '早上吃啥呢？']
  if (hour >= 10 && hour < 15) return ['noon', '中午吃啥呢？']
  if (hour >= 16 && hour < 21) return ['evening', '晚上吃啥呢？']
  return ['anytime', '今天吃啥呢？']
}

function home() {
  const [period, title] = mealTime()
  const applied = Object.entries(appliedFilters()).filter(([, value]) => value)
  const chips = [
    ['', 'Sparkles', '随便'],
    ['清淡', 'Leaf'],
    ['香辣', 'Flame'],
    ['高蛋白', 'Beef'],
    ['面食', 'Wheat'],
  ]
  const toggle = `<button type="button" class="search-toggle" data-a="search"
    aria-label="${searchOpen ? '清空并收起搜索' : '搜索菜品'}" aria-expanded="${searchOpen}">
    ${icon(searchOpen ? 'X' : 'Search', 20)}</button>`
  const buttons = chips.map(([v, i, t]) => {
    const chosen = (filter.tag || '') === v
    return `<button type="button" data-a="tag" data-id="${v}" aria-pressed="${chosen}"
      class="${chosen ? 'active' : ''}">${icon(i)}${t || v}</button>`
  })
  const filters = btn('filters', '筛选', 'SlidersHorizontal', applied.length ? 'active soft' : 'soft')
  let html = `<div data-period="${period}" class="home-controls${searchOpen ? ' expanded' : ''}">
    ${heading(title, `<div class="tools-head">${toggle}${filters}</div>`)}
    <div class="chips">${buttons.join('')}</div>
    ${searchBox(filter.query || '')}
    ${quickPlaces(data.preferred, filter.halls)}
  </div>`
  if (applied.length) {
    const selectedFilters = applied.map(([key, text]) => btn('removeFilter', e(text), 'X', 'accent', key))
    html += `<div class="filters">${selectedFilters.join('')}</div>`
  }
  main.innerHTML = html + '<div id="recommendations"></div>'
  bindSearch((query) => {
    filter.query = query
    if (query && !searchOpen) {
      searchOpen = true
      $('.home-controls').classList.add('expanded')
      $('.search-toggle').ariaExpanded = 'true'
      $('.search-toggle').ariaLabel = '清空并收起搜索'
      $('.search-toggle').innerHTML = icon('X', 20)
    }
    offset = 0
    selected = null
    recommendations()
  })
  recommendations()
}

function noMatches() {
  if (!data.menu.length) return empty('先往食库加道菜吧', btn('add', '添加菜品', 'Plus', 'primary'))
  const skipped = blocked()
  if (data.menu.every((d) => skipped.has(d.id))) {
    return empty('所有菜都已设为暂不推荐', btn('toMenu', '去食库恢复', 'BookOpen', 'primary'))
  }
  if (filter.max) {
    const options = pools({ ...filter, max: null })
    const unknown = options.filter((d) => d.price === null).length
    if (options.length) {
      const message = unknown ? '暂时没有预算内的菜' : '符合其他条件的菜都超预算了'
      const fill = unknown ? btn('batchPrice', '补参考价', 'Pencil', 'primary') : ''
      const remove = btn('removeFilter', '只取消预算', 'X', 'soft', 'max')
      const tip = unknown ? `<p>${unknown} 项未标价，已按预算排除</p>` : ''
      return empty(message, tip + `<div class="inline">${remove}${fill}</div>`)
    }
  }
  if (filter.halls?.length && filter.query) {
    const other = pools({ ...filter, halls: [] })
    if (other.length) {
      const scope = filter.halls.length === 1 ? e(filter.halls[0]) : '所选地点'
      return empty(
        `${scope}里没找到，其他地点有 ${other.length} 项`,
        btn('removeFilter', '搜全部地点', 'MapPin', 'soft', 'halls'),
      )
    }
  }
  return empty('没有符合条件的菜品', btn('reset', '清空筛选', 'RefreshCw'))
}

function recommendations(direction = 0) {
  const { list, reasons, last } = picks()
  const d = list.find((x) => x.id === selected) || list[0]
  selected = d?.id
  const target = $('#recommendations')
  updateCount(list.length)
  if (!d) {
    target.innerHTML = noMatches()
    return
  }
  const suggestions = alternatives(list, d, offset)
  const index = list.indexOf(d)
  let html = hero(d, {
    liked: liked(d.id),
    last: last.get(d.id),
    reason: reasons.get(d.id)[0]?.[0],
    index,
    count: list.length,
  })
  if (suggestions.length)
    html += `<div class="row sub">
<h2>也可以试试</h2>${list.length > 5 ? btn('more', '换一批', 'RefreshCw', 'plain') : ''}</div>
<div class="grid">${suggestions.map((d) => card(d, liked(d.id))).join('')}</div>`
  const focused = document.activeElement?.matches('[data-a=next]')
  target.innerHTML = html + notice()
  swipe($('.cover'), list.length > 1, (direction) => {
    if (direction > 0) cycle(1)
    else confirmLog(d, true, personal(d.id))
  })
  if (direction) {
    reveal($('.hero'), direction)
    $('#announcement').textContent = `${d.name}，${d.hall}，第 ${index + 1} 项，共 ${list.length} 项`
  }
  if (focused) $('[data-a=next]')?.focus({ preventScroll: true })
}

function cycle(direction) {
  const pool = pools()
  if (pool.length < 2) return
  selected = pool[(pool.indexOf(current()) + direction + pool.length) % pool.length].id
  offset = 0
  recommendations(direction)
}

const notice = () =>
  `<footer>校方指南与校园分享 · 未标实拍的配图仅供参考 · 供应和价格以现场为准<br>${appLink()}</footer>`
function library() {
  main.innerHTML =
    heading('我的食库', btn('add', '添加菜品', 'Plus', 'primary')) +
    '<section class="tools">' +
    searchBox(term) +
    btn('favorites', '我的收藏', 'Heart', onlyLikes ? 'active' : 'soft') +
    btn('batchPrice', '补价格', 'Coins') +
    btn('manage', '管理', 'Settings2') +
    '</section><div id="results"></div>' +
    notice()
  bindSearch((query) => {
    term = query
    results()
  })
  results()
}
function libraryItems() {
  return rank(
    data.menu,
    { query: term, liked: onlyLikes, preferred: data.preferred },
    [],
    onlyLikes ? data.likes : [],
  )
}

function results() {
  const items = libraryItems()
  updateCount(items.length)
  const missing = items.filter((d) => d.price === null).length
  const priceButton = $('.tools [data-a=batchPrice]')
  priceButton.disabled = !missing
  priceButton.ariaLabel = missing ? '给 ' + missing + ' 项补价格' : '当前没有需要补价的菜'
  $('#results').innerHTML = items.length
    ? `<div class="menu-list">${items.map((d) => card(d, liked(d.id), true, personal(d.id))).join('')}</div>`
    : empty('没有找到菜品', btn('clearSearch', '查看全部', 'BookOpen'))
}
async function updatePhotos(changes) {
  try {
    if (await photosReady) await storeShots(changes)
    else throw Error()
    return true
  } catch {
    return false
  }
}

function editor(d = {}) {
  const reminder = personal(d.id)
  dialog(
    d.id ? '编辑菜品' : '添加菜品',
    `<form id="dish" data-id="${d.id || ''}">
      <div class="photo-editor">
        <img hidden alt="实拍预览">
        <div>
          <input type="file" accept="image/*" hidden>
          <button type="button" class="choose-shot">${icon('Plus')}添加或更换实拍</button>
          <button type="button" class="remove-shot" hidden>移除</button>
          <output role="status">照片仅存本机，不随菜单分享</output>
        </div>
      </div>${d.id ? '<small>' + provenance(d) + '</small>' : ''}${[
      ['name', '菜名', '例如 香菇鸡肉饭'],
      ['price', '参考价（元，可不填）', '未标价'],
      ['hall', '餐厅', '例如 一食堂'],
      ['stall', '位置', '例如 二楼 03 窗口'],
    ]
      .map(
        ([k, t, p]) =>
          `<label>${t}<input name="${k}" ${k === 'price' ? '' : 'required'} maxlength="28" placeholder="${p}" value="${e(d[k] ?? '')}" ${
            k === 'price'
              ? 'type="number" inputmode="decimal" min="0.01" max="999" step=".01"'
              : k === 'hall'
                ? 'list="halls"'
                : ''
          }>
</label>`,
      )
      .join('')}<datalist id="halls">${options(halls())}</datalist>
<div>标签（可多选）</div>
<div class="choices">${traits
      .map(
        (t) =>
          `<label>
<input type="checkbox" name="tags" value="${t}" ${d.tags?.includes(t) ? 'checked' : ''}>${t}</label>`,
      )
      .join('')}</div>
<label>点单便签（仅本机）<input name="note" maxlength="48" placeholder="例如 少油，11:40 前不用排队"
  value="${e(reminder?.note ?? '')}"></label>
<label class="line"><input name="blocked" type="checkbox" ${reminder?.blocked ? 'checked' : ''}>
  暂不推荐，保留在食库</label>
<div class="actions">${d.id ? btn('delete', '删除', 'Trash2', 'danger', d.id) : ''}${primary('保存菜品')}</div>
</form>`,
  )
  bindPhoto($('#dish'), d)
}
function renderPlace() {
  $('#place').innerHTML = icon('MapPin') + e(data.campus) + icon('ChevronDown', 15)
}

function render() {
  const nav = $('nav')
  if (!nav.children.length) {
    nav.innerHTML = Object.entries(pages)
      .map(([key, [i, text]]) => `<a href="#${key}">${icon(i, 19)}${text}</a>`)
      .join('')
  }
  for (const a of nav.children) {
    const chosen = a.hash === '#' + page
    a.classList.toggle('active', chosen)
    if (chosen) a.setAttribute('aria-current', 'page')
    else a.removeAttribute('aria-current')
  }
  nav.style.setProperty('--tab', Object.keys(pages).indexOf(page))
  renderPlace()
  const renderPage = {
    home,
    wheel: renderWheel,
    menu: library,
    history: () => historyPage(data.history),
    group: () => groupPage(data.menu),
  }
  renderPage[page]()
}
function showMap() {
  const active = current()?.hall || filter.halls?.[0] || data.preferred[0]
  locationDialog(active, pools({ ...filter, halls: [] }))
}

function route() {
  stopRoom()
  modal.close()
  const [k, id] = location.hash.slice(1).split('/')
  page = Object.hasOwn(pages, k) ? k : 'home'

  render()
  // 标题提示切页，快速搜索时可直接操作下方列表。
  reveal($('main h1'))
  window.scrollTo(0, 0)
  if (k === 'app') {
    window.history.replaceState(null, '', '#home')
    showApp()
  }
  if (k === 'map') {
    window.history.replaceState(null, '', '#home')
    showMap()
  }
  if (page === 'group' && /^[a-f0-9]{32}$/.test(id)) loadRoom(id)
}
modal.onclose = () => {
  if (!modal.open) {
    $('#dish')?.release()
    modal.replaceChildren()
    modal.pending = null
  }
}
window.onhashchange = route

document.addEventListener('submit', async (ev) => {
  ev.preventDefault()
  const f = ev.target,
    fd = new FormData(f),
    x = Object.fromEntries(fd)
  try {
    if (f.id === 'wheel-range') {
      filter.halls = fd.getAll('halls')
      selected = null
      offset = 0
    }
    if (f.id === 'filter') {
      filter = readFilter(filter, { ...x, avoid: fd.getAll('avoid'), halls: fd.getAll('halls') })
      offset = 0
      selected = null
      const { items, needsPrices } = budgetPreview(filter, pools)
      if (needsPrices) {
        modal.close()
        render()
        return priceSheet(items, filter.max, data.history)
      }
    }
    if (f.id === 'campus') {
      if (!x.campus.trim()) return toast('请输入地点名称')
      save({ campus: x.campus.trim(), preferred: fd.getAll('preferred') })
      selected = null
      modal.close()
      if (page === 'group') return renderPlace()
    }
    if (f.id === 'merge') {
      const result = mergeMenu(data.menu, f.changes, fd.getAll('choice').map(Number), uid)
      save({ menu: result.menu })
      modal.close()
      const message = []
      if (result.added) message.push(`新增 ${result.added} 项`)
      if (result.priced) message.push(`更新 ${result.priced} 项参考价`)
      toast(message.join(' · '))
      if (page === 'group') return
      term = ''
      onlyLikes = false
    }
    if (f.id === 'payment') {
      save({ history: correctPayment(data.history, f.dataset.id, x.paid) })
      toast(x.paid ? '实付金额已更新' : '这顿只记菜品')
    }
    if (f.id === 'prices') {
      const { menu, count } = fillPrices(data.menu, fd)
      save({ menu })
      toast(`已补 ${count} 项参考价`)
    }
    if (f.id === 'reference') {
      const item = data.menu.find((d) => d.id === f.dataset.id)
      const updated = dish({ ...item, price: x.price ? Number(x.price) : null })
      save({ menu: data.menu.map((d) => (d === item ? updated : d)) })
      toast(updated.price === null ? '已清空参考价' : '参考价已更新')
    }
    if (f.id === 'dish') {
      if (f.querySelector('.primary').disabled) return
      const old = data.menu.find((d) => d.id === f.dataset.id)
      const d = dish({
        ...x,
        price: x.price ? Number(x.price) : null,
        tags: fd.getAll('tags'),
        id: old?.id || uid(),
        pic: old && old.name === x.name.trim() ? old.pic : -1,
      })
      const reminders = (data.reminders || []).filter((item) => item.id !== d.id)
      const note = x.note.trim()
      if (note || x.blocked) reminders.push({ id: d.id, note, blocked: !!x.blocked })
      save({ reminders, menu: old ? data.menu.map((item) => (item === old ? d : item)) : [d, ...data.menu] })
      selected = d.id
      pruneHalls()
      term = ''
      onlyLikes = false
      const changed = f.picture !== undefined || (old && old.name !== d.name)
      const picture = f.picture
      modal.close()
      render()
      const ok = !changed || await updatePhotos([{ id: d.id, name: d.name, blob: picture }])
      if (ok && changed && page === 'menu') results()
      toast(ok ? '已保存' : '菜品已存，照片未更新，请检查浏览器存储')
      return
    }
    if (f.id === 'member') return await join(x)
    modal.close()
    render()
  } catch (err) {
    alert(err.message)
  }
})
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('button[data-a]')
  if (!b) return
  const { a, id } = b.dataset
  try {
    switch (a) {
      case 'appInfo':
        return showApp()
      case 'location':
        return showMap()
      case 'preferences':
        return preferences(data)
      case 'wheelMode':
        if (wheelMode === id) return
        if (previousRange && filter.halls?.length === 1 && filter.halls[0] === previousRange.hall) {
          filter.halls = previousRange.halls
        }
        previousRange = null
        wheelMode = id
        renderWheel()
        $('.wheel-modes [aria-pressed=true]').focus({ preventScroll: true })
        return
      case 'drawHere': {
        previousRange = { halls: filter.halls, hall: id }
        filter.halls = [id]
        selected = null
        offset = 0
        wheelMode = 'dish'
        renderWheel()
        $('.wheel-pool')?.focus({ preventScroll: true })
        return
      }
      case 'toggleHall': {
        const selectedHalls = filter.halls || []
        if (!id) filter.halls = []
        else if (selectedHalls.includes(id)) filter.halls = selectedHalls.filter((hall) => hall !== id)
        else filter.halls = [...selectedHalls, id]
        selected = null
        offset = 0
        break
      }
      case 'visit':
        modal.close()
        filter.halls = [id]
        selected = null
        offset = 0
        if (page !== 'home' && page !== 'wheel') {
          location.hash = 'home'
          return
        }
        break
      case 'batchPrice':
        if (page === 'menu') return priceSheet(libraryItems(), null, data.history)
        if (page === 'group') return priceSheet(data.menu, null, data.history)
        return priceSheet(pools({ ...filter, max: null }), filter.max, data.history)
      case 'setPrice':
        return editPrice(data.menu.find((d) => d.id === id), data.history)
      case 'tag': {
        const repeat = (filter.tag || '') === id
        if (filter.avoid?.includes(id)) return toast('请先取消「不吃' + id + '」')
        if (id === '香辣' && filter.mild) return toast('请先取消「避开香辣」')
        filter.tag = id
        offset = 0
        const items = pools().filter((d) => d.id !== selected)
        selected = repeat ? items[Math.floor(Math.random() * items.length)]?.id : null
        break
      }
      case 'search':
        searchOpen = !searchOpen
        if (!searchOpen && filter.query) {
          delete filter.query
          selected = null
          offset = 0
        }
        home()
        if (searchOpen) {
          reveal($('.search'))
          $('.search input').focus({ preventScroll: true })
        } else $('.search-toggle').focus({ preventScroll: true })
        return
      case 'filters':
        return showFilter(filter, halls(), pools)
      case 'removeFilter':
        delete filter[id]
        offset = 0
        selected = null
        break
      case 'reset':
        modal.close()
        filter = {}
        searchOpen = false
        offset = 0
        selected = null
        break
      case 'next':
        return cycle(1)
      case 'pick':
        selected = id
        offset = 0
        window.scrollTo({
          top: 0,
          behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
        })
        recommendations()
        reveal($('.hero'))
        return
      case 'more':
        offset += 4
        recommendations()
        reveal($('.grid'))
        return
      case 'like': {
        save({ likes: liked(id) ? data.likes.filter((v) => v !== id) : [...data.likes, id] })
        toast(liked(id) ? '已收藏到食库' : '已取消收藏')
        if (page === 'home' && !filter.liked) {
          recommendations()
          const heart = $(`[data-a=like][data-id="${id}"]`)
          heart?.focus({ preventScroll: true })
          pop(heart?.querySelector('svg'))
          return
        }
        if (page === 'menu' && !onlyLikes) {
          b.setAttribute('aria-pressed', liked(id))
          pop(b.querySelector('svg'))
          b.ariaLabel = (liked(id) ? '取消收藏' : '收藏') + data.menu.find((d) => d.id === id).name
          return
        }
        break
      }
      case 'why': {
        const d = current()
        const why = picks().reasons.get(d.id)
        const explanation = why.map(([, text]) => `<li>${e(text)}</li>`).join('')
        return dialog(
          '为什么推荐这道？',
          `<strong>${e(d.name)}</strong>
          <ul class="reasons">${explanation || '<li>符合当前条件，同分的菜每天轮换。</li>'}</ul>
          <p>近 30 天记满 3 顿后，会参考常吃的口味和餐厅。记满 3 笔实付后，也会参考花费。</p>
          <small>只在本机计算。滑动、浏览和取消确认都不会记为吃过。</small>
          ${btn('close', '知道了', 'Check', 'primary full')}`,
        )
      }
      case 'eat':
        return confirmLog(current(), true, personal(selected))
      case 'log':
        return confirmLog(data.menu.find((d) => d.id === id), true, personal(id))
      case 'usePrice':
        $('#paid').value = modal.pending.price
        pop(b)
        return
      case 'confirm': {
        const paid = $('#paid')
        paid.required = !!$('#remember')?.checked
        if (!paid.reportValidity()) return
        const d = { ...modal.pending, price: paid.value ? paid.valueAsNumber : null }
        const changes = { history: [{ id: uid(), d, time: Date.now() }, ...data.history] }
        if (paid.required) changes.menu = data.menu.map((item) => (item === modal.pending ? d : item))
        save(changes)
        if (page !== 'group') delete filter.avoid
        modal.close()
        selected = null
        toast('已记下这顿饭')
        if (page === 'group') return
        break
      }
      case 'month':
        return showMonth(data.history, Number(id))
      case 'day':
        modal.close()
        document.getElementById('day-' + id)?.scrollIntoView({ block: 'start' })
        return
      case 'payment':
        return editPayment(data.history.find((x) => x.id === id))
      case 'undo':
        if (!confirm('撤销这条干饭记录？')) return
        save({ history: data.history.filter((x) => x.id !== id) })
        modal.close()
        toast('已撤销这条记录')
        break
      case 'go':
        location.hash = 'home'
        return
      case 'toMenu':
        modal.close()
        location.hash = 'menu'
        return
      case 'favorites':
        onlyLikes = !onlyLikes
        break
      case 'clearSearch':
        term = ''
        onlyLikes = false
        break
      case 'add':
        return editor()
      case 'edit':
        return editor(data.menu.find((d) => d.id === id))
      case 'manage':
        return manageMenu()
      case 'export':
        return exportMenu(data.menu)
      case 'import':
        return importMenu(data.menu)
      case 'removeCatalog':
      case 'delete': {
        if (!confirm(a === 'delete' ? '删除这道菜？' : '移除全部内置菜品？')) return
        const menu = data.menu.filter((d) => (a === 'delete' ? d.id !== id : !isBuiltin(d)))
        const removed = data.menu.filter((d) => !menu.includes(d)).map(({ id }) => ({ id }))
        const kept = new Set(menu.map((d) => d.id))
        save({
          menu,
          likes: data.likes.filter((k) => kept.has(k)),
          reminders: data.reminders?.filter((item) => kept.has(item.id)),
        })
        pruneHalls()
        modal.close()
        render()
        if (!(await updatePhotos(removed))) toast('已移除菜品，照片清理失败')
        return
      }
      case 'restore': {
        b.disabled = true
        const catalog = await initialMenu
        if (!modal.open || !b.isConnected) return
        const missing = catalog.filter(
          (s) => !data.menu.some((d) => d.id === s.id || menuKey(d) === menuKey(s)),
        )
        save({ menu: [...data.menu, ...structuredClone(missing)] })
        modal.close()
        break
      }
      case 'close':
        modal.close()
        return
      default:
        return await roomAction(a, b, data.menu, data.preferred)
    }
    render()
  } catch (err) {
    b.disabled = false
    alert(err.message)
  }
})
document.addEventListener('visibilitychange', () => {
  const controls = $('.home-controls')
  if (!document.hidden && controls) {
    const [period, title] = mealTime()
    controls.dataset.period = period
    controls.querySelector('h1').firstChild.textContent = title
  }
})
followKeyboard()
await photosReady
mobileApp()
route()
