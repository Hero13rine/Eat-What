import { $, btn, dialog, icon, toast } from './ui.js'

const standalone = matchMedia('(display-mode: standalone)').matches || !!navigator.standalone
const version = $('meta[name=application-version]').content
let registration
let prompt
let status = ''
function workerContainer() {
  try {
    return navigator.serviceWorker
  } catch {
    return null
  }
}

const workers = workerContainer()
let controller = workers?.controller
let updated = false
const ready = () => registration?.active?.state === 'activated'
const pending = () => registration?.installing || registration?.waiting

function description() {
  if (updated) return '新版已就绪，更新后会重新打开页面'
  if (registration?.waiting) return '新版正在准备，稍后可重新打开'
  if (registration?.installing) return '正在下载离线资源'
  return status || (ready() ? '可离线使用' : '正在准备离线资源')
}

export function appLink() {
  const title = updated ? '新版已就绪' : standalone ? '离线与更新' : '添加到主屏幕'
  return btn('appInfo', title, updated ? 'RefreshCw' : 'House', 'app-link')
}

function refresh() {
  document.body.classList.toggle('offline', !navigator.onLine)
  if (updated) {
    for (const link of document.querySelectorAll('.app-link')) link.outerHTML = appLink()
  }
  const create = $('[data-a=create]')
  if (create) create.disabled = !navigator.onLine
  if (!$('#app-info')) return
  $('#app-state').textContent = (navigator.onLine ? '' : '已断网 · ') + description()
  $('#app-info').classList.toggle('ready', ready())
  const action = $('#check-update')
  action.textContent = updated ? '更新并重新打开' : '检查更新'
  action.disabled = !updated && (pending() || !navigator.onLine || !workers)
  $('#install-app').hidden = standalone || !prompt
}

export function showApp() {
  const steps = standalone
    ? '<p>当前已从主屏幕打开。</p>'
    : `<h3>在 iPhone 上安装</h3>
      <p>用 Safari 打开本页，点「分享」，选择「添加到主屏幕」，再点「添加」。</p>
      <small>主屏幕应用和浏览器可能分别保存记录。建议固定从同一个入口使用。</small>`
  dialog(
    '随身食库',
    `<div id="app-info">
      <div class="app-card">
        <img src="logo.svg" alt="" width="54" height="54">
        <div><strong>Eat What <small>v${version}</small></strong>
          <div id="app-state" role="status"></div>
        </div>
      </div>
      <p>离线时可以选菜、看地图、记账和保存照片。好友饭局、公共菜单更新需要联网。</p>
      ${steps}
      <div class="actions">
        <button type="button" id="install-app" class="primary" hidden>${icon('House')}安装</button>
        <button type="button" id="check-update" class="soft"></button>
      </div>
    </div>`,
  )
  $('#install-app').onclick = async () => {
    const event = prompt
    prompt = null
    refresh()
    try {
      await event.prompt()
    } catch {
      if ($('#app-state')) $('#app-state').textContent = '请通过浏览器菜单安装'
    }
  }
  $('#check-update').onclick = checkUpdate
  refresh()
}

async function checkUpdate() {
  if (updated) return location.reload()
  const state = $('#app-state')
  state.textContent = '正在检查…'
  $('#check-update').disabled = true
  try {
    if (!registration) await register()
    else await registration.update()
    refresh()
    if (!updated && ready() && !pending()) state.textContent = '可离线使用 · 已是最新版本'
  } catch {
    refresh()
    state.textContent = '检查失败，请联网后重试'
  }
}

function watch(worker) {
  if (!worker) return
  worker.addEventListener('statechange', () => {
    if (worker.state === 'activated') status = ''
    if (worker.state === 'redundant' && !updated)
      status = ready() ? '更新未完成，仍可使用原版' : '离线资源未就绪，请联网重试'
    refresh()
  })
}

async function register() {
  registration = await workers.register('./sw.js', { scope: './', updateViaCache: 'none' })
  registration.onupdatefound = () => watch(registration.installing)
  watch(pending() || registration.active)
  refresh()
}

export function mobileApp() {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    prompt = event
    refresh()
  })
  window.addEventListener('online', () => {
    refresh()
    toast('网络已恢复')
    registration?.update().catch(() => {})
  })
  window.addEventListener('offline', () => {
    refresh()
    toast('已离线，仍可选餐和记账')
  })
  refresh()
  if (!workers) {
    status = '当前浏览器或连接不支持离线使用'
    return
  }
  workers.addEventListener('controllerchange', () => {
    const next = workers.controller
    if (controller && next && controller !== next) {
      updated = true
      toast('有新版本，可在「食库 → 管理」更新')
    }
    controller = next
    refresh()
  })
  register().catch(() => {
    status = '离线资源未就绪，请联网重试'
    refresh()
  })
}
