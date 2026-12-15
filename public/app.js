import {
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
} from './ui.js'
import { rank, alternatives, traits, dish } from './food.js'
import { catalog, isBuiltin } from './catalog.js'
import { places } from './places.js'
import { quickPlaces, preferences } from './location.js'
import { locationDialog } from './map.js'
import { editPrice, reference, provenance } from './reference.js'
import { load, save as persist } from './store.js'
import { groupPage, loadRoom, stopRoom, join, roomAction } from './group.js'
const pages = {
  home: ['House', '今天吃啥'],
  group: ['UsersRound', '饭搭子'],
  menu: ['BookOpen', '食库'],
  history: ['History', '干饭记录'],
}
const data = load()
const save = () => persist(data)
let page,
  filter = {},
  selected,
  offset = 0,
  term = '',
  onlyLikes = false
const current = () => data.menu.find((x) => x.id === selected)
const liked = (id) => data.likes.includes(id)
const halls = () => [...new Set(data.menu.map((d) => d.hall))]
const heart = (d) =>
  `<button type="button" aria-label="${liked(d.id) ? '取消收藏' : '收藏'}${e(d.name)}" aria-pressed="${liked(d.id)}" class="heart" data-a="like" data-id="${e(d.id)}">${icon('Heart', 21)}</button>`
function card(d, edit = false) {
  return `<article class="card">${action(
    edit ? 'edit' : 'pick',
    photo(d) +
      '<div class="info"><div class="row"><strong>' +
      e(d.name) +
      '</strong>' +
      price(d) +
      '</div><div class="muted">' +
      e(d.hall) +
      ' · ' +
      e(d.stall) +
      '</div></div>',
    'tile',
    d.id,
  )}${heart(d)}${
    edit
      ? `<div class="editbar">${btn('edit', '编辑', 'Pencil', '', d.id)}${btn('log', '记一顿', 'Plus', 'accent', d.id)}</div>`
      : ''
  }</article>`
}
const pools = (criteria = filter) =>
  rank(data.menu, { ...criteria, daily: true, preferred: data.preferred }, data.history, data.likes)

function searchBox(value) {
  return `<label class="search">${icon('Search')}
    <input type="search" aria-label="搜索菜品" maxlength="80" placeholder="试试「老综 排骨」" value="${e(value)}">
    <span class="count" role="status"></span></label>`
}

function updateCount(count) {
  $('.search .count').textContent = count + ' 项'
}

const appliedFilters = () => ({
  hall: !places.some((p) => p.hall === filter.hall) && filter.hall,
  max: filter.max && '¥' + filter.max + ' 以内',
  mild: filter.mild && '避开香辣',
  liked: filter.liked && '只看收藏',
})

function home() {
  const applied = Object.entries(appliedFilters()).filter(([, value]) => value)
  const chips = [
    ['', 'Sparkles', '随便'],
    ['清淡', 'Leaf'],
    ['香辣', 'Flame'],
    ['高蛋白', 'Beef'],
    ['面食', 'Wheat'],
  ]
  let html = heading(
    '今天吃啥呢？',
    `<div class="chips">${chips
      .map(([v, i, t]) =>
        btn('tag', t || v, i, (!filter.tag && !v) || filter.tag === v ? 'active' : '', v),
      )
      .join('')}${btn('filters', '筛选', 'SlidersHorizontal', applied.length ? 'active' : '')}</div>`,
  )
  html += searchBox(filter.query || '') + quickPlaces(data.preferred, filter.hall)
  if (applied.length) {
    const chips = applied.map(([key, text]) => btn('removeFilter', e(text), 'X', 'accent', key))
    html += `<div class="filters">${chips.join('')}</div>`
  }
  main.innerHTML = html + '<div id="recommendations"></div>'
  $('.search input').oninput = (ev) => {
    filter.query = ev.target.value
    offset = 0
    selected = null
    recommendations()
  }
  recommendations()
}

function noMatches() {
  if (!data.menu.length) return empty('先往食库加道菜吧', btn('add', '添加菜品', 'Plus', 'primary'))
  if (filter.max) {
    const options = pools({ ...filter, max: null })
    const unknown = options.filter((d) => d.price === null).length
    if (options.length) {
      const message = unknown ? `${unknown} 项未标价，已按预算排除` : '符合其他条件的菜都超预算了'
      return empty(message, btn('removeFilter', '只取消预算', 'X', 'soft', 'max'))
    }
  }
  return empty('没有符合条件的菜品', btn('reset', '清空筛选', 'RefreshCw'))
}

function recommendations() {
  const list = pools(),
    d = list.find((x) => x.id === selected) || list[0]
  selected = d?.id
  const target = $('#recommendations')
  updateCount(list.length)
  if (!d) {
    target.innerHTML = noMatches()
    return
  }
  const suggestions = alternatives(list, d, offset)
  const last = data.history.find((h) => h.d.id === d.id)
  const hint = last
    ? '上次吃是 ' + new Date(last.time).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })
    : liked(d.id)
      ? '来自你的收藏'
      : ''
  let html = `<section class="hero">
<div class="cover">${photo(d)}${heart(d)}</div>
<div class="details">
<div class="label">${icon('Sparkles', 17)} 本餐推荐</div>
<div class="title">
<h2>${e(d.name)}</h2>${price(d)}</div>${where(d)}<div class="tags">${d.tags.map((t) => `<span>${e(t)}</span>`).join('')}${d.price != null && d.price <= 12 ? '<span>经济实惠</span>' : ''}${hint ? `<small>${hint}</small>` : ''}</div>
${reference(d)}
<div class="actions">${list.length > 1 ? btn('next', '换一个', 'Dices', 'soft shuffle') : ''}${btn('eat', '就吃这个', 'Utensils', 'primary')}</div>
</div>
</section>`
  if (suggestions.length)
    html += `<div class="row sub">
<h2>也可以试试</h2>${list.length > 5 ? btn('more', '换一批', 'RefreshCw', 'plain') : ''}</div>
<div class="grid">${suggestions.map((d) => card(d)).join('')}</div>`
  target.innerHTML = html + notice()
}
const notice = () =>
  '<footer>校方指南与校园分享 · 图片为示意 · 供应和价格以现场为准</footer>'
function showFilter() {
  dialog(
    '筛选菜品',
    `<form id="filter">
<label>就餐地点<select name="hall">
<option value="">全部地点</option>${options(halls(), filter.hall)}</select>
</label>
<label>预算上限（元）<input name="max" type="number" min="0.01" max="999" step=".01" placeholder="不限 · 设预算后只选已标价的菜" value="${filter.max || ''}">
</label>
<label class="line">
<input type="checkbox" name="mild" ${filter.mild ? 'checked' : ''}>避开标有「香辣」的菜</label>
<label class="line">
<input type="checkbox" name="liked" ${filter.liked ? 'checked' : ''}>只看我的收藏</label>
<div class="actions">${btn('reset', '重置', 'RotateCw')}${primary('查看结果')}</div>
</form>`,
  )
}
function library() {
  main.innerHTML =
    heading('我的食库', btn('add', '添加菜品', 'Plus', 'primary')) +
    '<section class="tools">' +
    searchBox(term) +
    btn('favorites', '我的收藏', 'Heart', onlyLikes ? 'active' : 'soft') +
    btn('manage', '管理', 'Settings2') +
    '</section><div id="results"></div>' +
    notice()
  $('.search input').oninput = (ev) => {
    term = ev.target.value
    results()
  }
  results()
}
function results() {
  const items = rank(
    data.menu,
    { query: term, liked: onlyLikes, preferred: data.preferred },
    [],
    onlyLikes ? data.likes : [],
  )
  updateCount(items.length)
  $('#results').innerHTML = items.length
    ? `<div class="grid">${items.map((d) => card(d, true)).join('')}</div>`
    : empty('没有找到菜品', btn('clearSearch', '查看全部', 'BookOpen'))
}
function editor(d = {}) {
  dialog(
    d.id ? '编辑菜品' : '添加菜品',
    `<form id="dish" data-id="${d.id || ''}">${d.id ? '<small>' + provenance(d) + '</small>' : ''}${[
      ['name', '菜名', '例如 香菇鸡肉饭'],
      ['price', '参考价（元，可不填）', '未标价'],
      ['hall', '餐厅', '例如 一食堂'],
      ['stall', '位置', '例如 二楼 03 窗口'],
    ]
      .map(
        ([k, t, p]) =>
          `<label>${t}<input name="${k}" ${k === 'price' ? '' : 'required'} maxlength="28" placeholder="${p}" value="${e(d[k] ?? '')}" ${
            k === 'price'
              ? 'type="number" min="0.01" max="999" step=".01"'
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
<div class="actions">${d.id ? btn('delete', '删除', 'Trash2', 'danger', d.id) : ''}${primary('保存菜品')}</div>
</form>`,
  )
}
function historyPage() {
  const h = data.history
  main.innerHTML =
    heading('干饭记录', btn('toMenu', '补记一顿', 'Plus', 'primary')) +
    (h.length
      ? `<div class="summary">已记录 ${h.length} 顿 · 其中 ${h.filter((x) => x.d.price !== null).length} 顿已记价 · ¥${h.reduce((n, x) => n + (x.d.price ?? 0), 0).toFixed(2)}</div>
<section class="panel">${h
          .map(
            ({ id, d, time }) =>
              `<div class="record">${photo(d)}<div>
<strong>${e(d.name)}</strong>
<p>${new Date(time).toLocaleString('zh-CN', {
                month: 'long',
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              })} · ${e(d.hall)}</p>
</div>${price(d)}${btn('undo', '撤销', null, 'plain', id)}</div>`,
          )
          .join('')}</section>`
      : empty('还没记过饭', btn('go', '去选今天这顿', 'Utensils', 'primary')))
}
function renderPlace() {
  $('#place').innerHTML = icon('MapPin') + e(data.campus) + icon('ChevronDown', 15)
}

function render() {
  $('nav').innerHTML = Object.entries(pages)
    .map(([k, [i, t]]) => `<a href="#${k}" class="${page === k ? 'active' : ''}">${icon(i, 19)}${t}</a>`)
    .join('')
  renderPlace()
  ;({ home, menu: library, history: historyPage, group: groupPage })[page]()
}
function showMap() {
  const active = filter.hall || current()?.hall || data.preferred[0]
  locationDialog(active, pools({ ...filter, hall: '' }))
}

function route() {
  stopRoom()
  modal.close()
  const [k, id] = location.hash.slice(1).split('/')
  page = Object.hasOwn(pages, k) ? k : 'home'

  render()
  window.scrollTo(0, 0)
  if (k === 'map') {
    window.history.replaceState(null, '', '#home')
    showMap()
  }
  if (page === 'group' && /^[a-f0-9]{32}$/.test(id)) loadRoom(id)
}
modal.onclose = () => {
  if (!modal.open) {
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
    if (f.id === 'filter') {
      filter = { ...x, max: x.max ? Number(x.max) : null, tag: filter.tag, query: filter.query }
      if (filter.mild && filter.tag === '香辣') filter.tag = ''
      offset = 0
      selected = null
    }
    if (f.id === 'campus') {
      if (!x.campus.trim()) return toast('请输入地点名称')
      data.campus = x.campus.trim()
      data.preferred = fd.getAll('preferred')
      selected = null
      save()
      modal.close()
      if (page === 'group') return renderPlace()
    }
    if (f.id === 'reference') {
      const item = data.menu.find((d) => d.id === f.dataset.id)
      item.price = dish({ ...item, price: x.price ? Number(x.price) : null }).price
      save()
      toast(item.price === null ? '已清空参考价' : '参考价已更新')
    }
    if (f.id === 'dish') {
      const old = data.menu.find((d) => d.id === f.dataset.id)
      const d = dish({
        ...x,
        price: x.price ? Number(x.price) : null,
        tags: fd.getAll('tags'),
        id: old?.id || uid(),
        pic: old && old.name === x.name.trim() ? old.pic : -1,
      })
      if (old) Object.assign(old, d)
      else data.menu.unshift(d)
      selected = d.id
      filter = {}
      term = ''
      onlyLikes = false
      save()
      toast('已保存')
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
      case 'location':
        return showMap()
      case 'preferences':
        return preferences(data)
      case 'visit':
        modal.close()
        filter.hall = id
        selected = null
        offset = 0
        if (page !== 'home') {
          location.hash = 'home'
          return
        }
        break
      case 'setPrice':
        return editPrice(data.menu.find((d) => d.id === id))
      case 'tag': {
        const repeat = (filter.tag || '') === id
        if (id === '香辣' && filter.mild) return toast('请先取消「避开香辣」')
        filter.tag = id
        offset = 0
        const items = pools().filter((d) => d.id !== selected)
        selected = repeat ? items[Math.floor(Math.random() * items.length)]?.id : null
        break
      }
      case 'filters':
        return showFilter()
      case 'removeFilter':
        delete filter[id]
        offset = 0
        selected = null
        break
      case 'reset':
        modal.close()
        filter = {}
        offset = 0
        selected = null
        break
      case 'next': {
        const pool = pools()
        if (pool.length < 2) return toast('只有一道符合条件的菜，试试放宽筛选')
        selected = pool[(pool.indexOf(current()) + 1) % pool.length].id
        offset = 0
        break
      }
      case 'pick':
        selected = id
        offset = 0
        window.scrollTo({ top: 0, behavior: 'smooth' })
        break
      case 'more':
        offset += 4
        break
      case 'like': {
        data.likes = liked(id) ? data.likes.filter((v) => v !== id) : [...data.likes, id]
        save()
        toast(liked(id) ? '已收藏到食库' : '已取消收藏')
        if (page === 'menu' && !onlyLikes) {
          b.setAttribute('aria-pressed', liked(id))
          b.ariaLabel = (liked(id) ? '取消收藏' : '收藏') + data.menu.find((d) => d.id === id).name
          return
        }
        break
      }
      case 'eat':
        return confirmLog(current(), true)
      case 'log':
        return confirmLog(data.menu.find((d) => d.id === id), true)
      case 'confirm': {
        const paid = $('#paid')
        paid.required = !!$('#remember')?.checked
        if (!paid.reportValidity()) return
        const d = { ...modal.pending, price: paid.value ? paid.valueAsNumber : null }
        if (paid.required) modal.pending.price = d.price
        data.history.unshift({ id: uid(), d, time: Date.now() })
        save()
        modal.close()
        selected = null
        toast('已记下这顿饭')
        if (page === 'group') return
        break
      }
      case 'undo':
        if (!confirm('撤销这条干饭记录？')) return
        data.history = data.history.filter((x) => x.id !== id)
        save()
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
        return dialog(
          '管理食库',
          `<p>导出菜单分享给朋友，或在局域网版导入。只包含菜品，不包含个人记录。</p>
<div class="actions">${btn('export', '导出菜单', 'Share2')}${btn('import', '导入菜单', 'Plus')}</div>
<input type="file" id="pack" accept=".json" hidden>
<p>移除内置食库会同时移除修改过的内置菜品。自己添加的菜和历史记录会保留。</p>
<div class="actions">${btn('removeCatalog', '移除内置', 'Trash2', 'danger')}${btn('restore', '补回内置菜', 'Plus')}</div>`,
        )
      case 'export': {
        const url = URL.createObjectURL(
          new Blob(
            [
              JSON.stringify(
                data.menu.map(({ name, hall, stall, price, tags }) => ({
                  name,
                  hall,
                  stall,
                  price,
                  tags,
                })),
                null,
                2,
              ),
            ],
            { type: 'application/json' },
          ),
        )
        const a = document.createElement('a')
        a.href = url
        a.download = 'Eat-What.json'
        a.click()
        setTimeout(() => URL.revokeObjectURL(url), 10000)
        return
      }
      case 'import': {
        const input = $('#pack')
        input.onchange = async () => {
          try {
            const file = input.files[0]
            if (!file) return
            if (file.size > 200000) throw Error()
            const raw = JSON.parse(await file.text())
            if (!Array.isArray(raw) || !raw.length || raw.length > 300) throw Error()
            const items = raw.map((x) => dish({ ...x, pic: -1, id: uid() }))
            const key = (d) => JSON.stringify([d.hall, d.stall, d.name])
            const seen = new Set(data.menu.map(key))
            const fresh = items.filter((d) => !seen.has(key(d)) && seen.add(key(d)))
            if (!fresh.length) return alert('这些菜品都已存在')
            if (!confirm('添加 ' + fresh.length + ' 道新菜？同餐厅、位置和菜名相同的条目会跳过。'))
              return
            data.menu.unshift(...fresh)
            term = ''
            onlyLikes = false
            save()
            modal.close()
            render()
          } catch {
            alert('菜单格式有误，请参考导出的 JSON 文件，单次最多 300 道菜。')
          } finally {
            input.value = ''
          }
        }
        input.click()
        return
      }
      case 'removeCatalog':
      case 'delete':
        if (!confirm(a === 'delete' ? '删除这道菜？' : '移除全部内置菜品？')) return
        data.menu = data.menu.filter((d) => (a === 'delete' ? d.id !== id : !isBuiltin(d)))
        data.likes = data.likes.filter((k) => data.menu.some((d) => d.id === k))
        filter = {}
        save()
        modal.close()
        break
      case 'restore':
        data.menu.push(...structuredClone(catalog.filter((s) => !data.menu.some((d) => d.id === s.id))))
        save()
        modal.close()
        break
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
route()
