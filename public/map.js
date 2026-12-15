import { $, modal, btn, dialog, icon, e } from './ui.js'
import { places, project } from './places.js'
import { requestLocation } from './location.js'

// 挪开名称以留足触控面积。圆点与连线的起点始终是实际楼中心。
const labels = {
  竹园: [817, 653],
  老综: [850, 241],
  新综: [488, 389],
  海棠: [504, 110],
  丁香: [193, 694],
}
const landmarks = [
  ['北操场', 258, 151],
  ['北门', 691, 301],
  ['礼仪广场', 633, 566],
  ['图书馆', 403, 700],
  ['信远楼', 927, 750],
]

function position(element, [x, y]) {
  element.style.left = (x / 1000) * 100 + '%'
  element.style.top = (y / 960) * 100 + '%'
}

function stamp(label) {
  return `<span class="stamp" data-label="${label}" aria-hidden="true"></span>`
}

function draw(paper) {
  const lines = places.map(
    ({ lat, lon, label }) => `<path data-label="${label}" d="M${project(lat, lon)}L${labels[label]}"/>`,
  )
  paper.innerHTML = `<svg viewBox="0 0 1000 960" aria-hidden="true">${lines.join('')}</svg>`
  function add(tag, className, coords) {
    const node = document.createElement(tag)
    node.className = className
    position(node, coords)
    paper.append(node)
    return node
  }
  for (const [name, x, y] of landmarks) add('span', 'landmark', [x, y]).textContent = name
  for (const { hall, label, lat, lon } of places) {
    const dot = add('span', 'map-dot', project(lat, lon))
    dot.dataset.hall = hall
    const mark = add('button', 'map-tag', labels[label])
    mark.type = 'button'
    mark.ariaLabel = hall
    mark.dataset.hall = hall
    mark.innerHTML = stamp(label) + `<span>${label}<small></small></span>`
  }
  const point = add('span', 'map-gps', [0, 0])
  point.hidden = true
  point.ariaLabel = '我的位置'
  return point
}

function setupZoom(viewport, paper, selected) {
  const zoom = $('.zoom')
  function center() {
    if (!paper.classList.contains('zoomed')) return
    const [x, y] = project(selected().lat, selected().lon)
    viewport.scrollLeft = (x / 1000) * paper.offsetWidth - viewport.clientWidth / 2
    viewport.scrollTop = (y / 960) * paper.offsetHeight - viewport.clientHeight / 2
  }
  zoom.onclick = () => {
    const large = paper.classList.toggle('zoomed')
    zoom.ariaLabel = large ? '显示全图' : '放大地图'
    zoom.innerHTML = icon(large ? 'Minus' : 'Plus', 22)
    center()
  }
  viewport.onpointerdown = (ev) => {
    if (ev.pointerType !== 'mouse' || ev.button || !paper.classList.contains('zoomed')) return
    if (ev.target.closest('[data-hall]')) return
    viewport.setPointerCapture(ev.pointerId)
    const start = [ev.clientX + viewport.scrollLeft, ev.clientY + viewport.scrollTop]
    viewport.onpointermove = (move) => {
      viewport.scrollLeft = start[0] - move.clientX
      viewport.scrollTop = start[1] - move.clientY
    }
    viewport.onlostpointercapture = () => {
      viewport.onpointermove = null
    }
  }
  return center
}

function preview(place, items, meters) {
  const { hall, label } = place
  const names = items.slice(0, 3).map((d) => e(d.name)).join(' · ')
  const distance = meters == null ? '' : `<small>直线${meters < 10 ? '不足 10' : '约 ' + meters} 米</small>`
  const text = items.length ? `去${label}吃 · ${items.length} 项` : '去' + label + '调整筛选'
  return `<div class="pick-info">${stamp(label)}
    <div><strong>${hall}</strong>${distance}
    <p>${names || '当前没有符合条件的选项'}</p></div></div>
    ${btn('visit', text, 'ArrowRight', 'primary full', hall)}`
}

export function locationDialog(active, menu) {
  dialog(
    '校园美食地图',
    `<div class="map-layout">
      <div class="atlas">
        <div class="map-frame">
          <div class="map-viewport" role="group" aria-label="西电南校区，北向上。点餐厅名称选位置">
            <div class="paper"></div>
          </div>
          <button type="button" class="zoom" aria-label="放大地图">${icon('Plus', 22)}</button>
        </div>
        <footer>南校区示意图 · 非导航 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a></footer>
      </div>
      <div class="map-panel">
        <div class="row map-actions">
          ${btn('locate', '定位一次', 'Locate', 'soft')}${btn('preferences', '常去设置', 'Settings2', 'plain')}
        </div>
        <p id="nearby" role="status">点餐厅名称选位置。定位只算直线距离，不保存。</p>
        <div class="distances"></div>
        <div class="picked" aria-live="polite"></div>
      </div>
    </div>`,
    'map-dialog',
  )
  const paper = $('.paper')
  const point = draw(paper)
  const locate = $('[data-a=locate]')
  const status = $('#nearby')
  const rows = $('.distances')
  const picked = $('.picked')
  const byHall = (hall) => places.find((p) => p.hall === hall)
  const choices = (hall) => menu.filter((d) => d.hall === hall)
  let selected = byHall(active) || places[0]
  let distances = places
  let manual = false
  const center = setupZoom($('.map-viewport'), paper, () => selected)

  function choose(place) {
    selected = place
    const { hall, label } = place
    for (const node of modal.querySelectorAll('[data-hall]')) {
      node.classList.toggle('selected', node.dataset.hall === hall)
      if (node.tagName === 'BUTTON') node.setAttribute('aria-pressed', node.dataset.hall === hall)
    }
    for (const path of paper.querySelectorAll('path')) {
      path.classList.toggle('selected', path.dataset.label === label)
    }
    const meters = distances.find((item) => item.hall === hall).meters
    picked.innerHTML = preview(place, choices(hall), meters)
  }

  function render() {
    rows.innerHTML = distances
      .map(({ hall, meters }) => {
        const { label } = byHall(hall)
        const count = choices(hall).length + ' 项'
        const value = meters == null ? count : (meters < 10 ? '不足 10' : '约 ' + meters) + ' 米'
        const marker = paper.querySelector(`.map-tag[data-hall="${hall}"]`)
        marker.querySelector('small').textContent = meters == null ? '' : meters < 10 ? '<10 m' : meters + ' m'
        marker.ariaLabel = hall + ' · ' + value
        return `<button type="button" data-hall="${hall}">${stamp(label)}${hall}<small>${value}</small></button>`
      })
      .join('')
    choose(selected)
  }

  rows.onclick = paper.onclick = (ev) => {
    const target = ev.target.closest('[data-hall]')
    if (target) {
      manual = true
      choose(byHall(target.dataset.hall))
      if (rows.contains(target)) center()
    }
  }
  locate.onclick = () => {
    manual = false
    locate.disabled = true
    status.textContent = '正在定位…'
    requestLocation((message, list, coords) => {
      if (!modal.open || !paper.isConnected) return
      locate.disabled = false
      distances = list || places
      point.hidden = true
      if (coords) {
        const [x, y] = project(coords.latitude, coords.longitude)
        if (x >= 0 && x <= 1000 && y >= 0 && y <= 960) {
          position(point, [x, y])
          point.hidden = false
        } else message += ' · 当前位置在图外'
        if (!manual) selected = byHall(list[0].hall)
      }
      status.textContent = message
      render()
      if (!manual) center()
    })
  }
  render()
}
