import { $, main, modal, e, uid, btn, empty, toast, confirmLog } from './ui.js'
import { compareDialog } from './exchange.js'
import { menuKey, roomSnapshot } from './menu-merge.js'
import { match } from './food.js'
import { lobby, roomPage, showMember, showPlans, drawBallot, invite } from './group-view.js'

let active
const lastRoom = 'eat:lastRoom'
const memberKey = (id) => 'eat:member:' + id
const isId = (id) => typeof id === 'string' && /^[a-f0-9]{32}$/.test(id)

// 禁用存储时也能参与当前饭局，临时身份只保留到关闭页面。
const temporary = new Map()
function roomStorage(key, value) {
  if (value === undefined && temporary.has(key)) return temporary.get(key)
  try {
    if (value === undefined) return localStorage.getItem(key)
    if (value === null) localStorage.removeItem(key)
    else localStorage.setItem(key, value)
    temporary.delete(key)
  } catch {
    if (value !== undefined) temporary.set(key, value)
  }
}

function getMember(room) {
  try {
    const stored = JSON.parse(roomStorage(memberKey(room.id)) || 'null')
    if (isId(stored?.token)) {
      const person = room.people.find((p) => p.name === stored.name)
      return { token: stored.token, ...person }
    }
  } catch {
    // 损坏的临时身份不影响重新加入。
  }
  return { token: uid() }
}

async function api(id = '', body, signal) {
  const request = { signal }
  if (body) {
    request.method = 'POST'
    request.headers = { 'Content-Type': 'application/json' }
    request.body = JSON.stringify(body)
  }
  const res = await fetch('api/rooms' + (id ? '/' + id : ''), request)
  const payload = await res.json()
  if (!res.ok) {
    const error = Error(payload.error || '请求失败')
    error.status = res.status
    throw error
  }
  return payload
}

export function groupPage(menu) {
  lobby(menu, isId(roomStorage(lastRoom)))
}

export function stopRoom() {
  if (!active) return
  clearTimeout(active.timer)
  active.controller.abort()
  active = null
}

function current(session) {
  return active === session && location.hash === '#group/' + session.id
}

function roomError(session, error) {
  if (!current(session)) return
  stopRoom()
  modal.close()
  if (error.status === 404) {
    if (roomStorage(lastRoom) === session.id) roomStorage(lastRoom, null)
    roomStorage(memberKey(session.id), null)
  }
  const message = error.status ? e(error.message) : '暂时无法连接饭局，请检查网络后重试'
  const retry = error.status ? '' : btn('retryRoom', '重新连接', 'RefreshCw', 'primary', session.id)
  main.innerHTML = empty(message, retry + btn('back', '返回饭搭子', 'ArrowLeft'))
}

// 页面可见时才同步。网络暂时不可用时保留最后的方案，重试间隔最长 30 秒。
function followRoom(session) {
  const { signal } = session.controller
  let busy = false
  let delay = 2400
  async function refresh() {
    clearTimeout(session.timer)
    if (!current(session) || busy || document.hidden) return
    busy = true
    try {
      const next = await api(session.id, null, signal)
      if (!current(session)) return
      $('#sync').textContent = ''
      delay = 2400
      if (next.version > session.room.version) {
        session.room = next
        showPlans(next, session.member)
      }
    } catch (err) {
      if (!current(session)) return
      if (err.status === 404) return roomError(session, err)
      $('#sync').textContent = '正在重新连接，暂时显示上一次的方案。'
      delay = Math.min(30000, delay * 2)
    } finally {
      busy = false
      if (current(session) && !document.hidden) session.timer = setTimeout(refresh, delay)
    }
  }
  document.addEventListener('visibilitychange', refresh, { signal })
  window.addEventListener('online', refresh, { signal })
  session.timer = setTimeout(refresh, delay)
}

export async function loadRoom(id) {
  main.innerHTML = '<p role="status">正在加入饭局…</p>'
  const session = { id, controller: new AbortController() }
  active = session
  const { signal } = session.controller
  try {
    if (!navigator.onLine) throw Error('已离线')
    const [room, network] = await Promise.all([
      api(id, null, signal),
      fetch('api/network', { signal }).then((res) => res.json()),
    ])
    if (!current(session)) return
    session.room = room
    session.network = network.ips
    session.member = getMember(room)
    roomStorage(lastRoom, id)
    roomPage(room)
    showMember(session.member, room.menu)
    showPlans(room, session.member)
    followRoom(session)
  } catch (err) {
    roomError(session, err)
  }
}

async function participate(values) {
  const session = active
  if (!session || session.saving) return
  session.saving = true
  const { token } = session.member
  try {
    const updated = await api(session.id, { ...values, token }, session.controller.signal)
    if (!current(session)) return
    if (updated.version >= session.room.version) session.room = updated
    if (!values.cycle && !Object.hasOwn(values, 'vote')) {
      session.member = values.leave ? { token } : { ...values, token }
      roomStorage(memberKey(session.id), JSON.stringify(session.member))
      showMember(session.member, session.room.menu)
      if (matchMedia('(max-width: 740px)').matches) window.scrollTo(0, 0)
    }
    showPlans(session.room, session.member)
    $('#sync').textContent = ''
    if (values.leave) toast('已退出选餐')
  } catch (error) {
    if (!current(session)) return
    if (error.status === 404) return roomError(session, error)
    throw error.status ? error : Error('网络异常，请稍后重试')
  } finally {
    session.saving = false
  }
}

export async function join(x) {
  if (x.mild && x.tag === '香辣') return alert('想吃香辣和避开香辣有冲突')
  await participate({
    name: x.name.trim(),
    tag: x.tag,
    mild: !!x.mild,
    max: x.max ? Number(x.max) : null,
  })
}

async function copy(input) {
  input.focus()
  input.select()
  try {
    if (navigator.clipboard) await navigator.clipboard.writeText(input.value)
    else if (!document.execCommand('copy')) throw Error()
  } catch {
    if (input.isConnected) alert('请长按选中的链接复制')
    return
  }
  if (!input.isConnected) return
  modal.close()
  toast('已复制饭局链接')
}

function logMine(room, member, menu) {
  const choice = match(room.menu, room.people)[room.index]
  const mine = choice?.picks.find((it) => it.p.name === member.name)
  if (!mine) return toast('选餐方案已变化，请重新确认')
  // 其他人的菜品 ID 不代表本机身份。只给同一窗口的同名菜记近期降权。
  const key = menuKey(mine.d)
  const same = menu.filter((d) => menuKey(d) === key)
  const id = same.length === 1 ? same[0].id : uid()
  confirmLog({ ...mine.d, id })
}

export async function roomAction(a, b, menu, preferred) {
  switch (a) {
    case 'create': {
      if (!menu.length) return toast('先去食库加道菜吧')
      b.disabled = true
      const result = await api('', { menu: roomSnapshot(menu, preferred) })
      if (b.isConnected) location.hash = 'group/' + result.id
      return
    }
    case 'roomMenu':
      return compareDialog(menu, active.room.menu, true)
    case 'invite':
      return invite(active.room, active.network)
    case 'shareRoom':
      try {
        await navigator.share({
          title: 'Eat What · 一起吃饭',
          url: location.origin + location.pathname + location.hash,
        })
      } catch (err) {
        if (err.name !== 'AbortError') alert('未能打开分享，请复制链接')
      }
      return
    case 'copy':
      return copy(b.previousElementSibling)
    case 'editMember':
      return showMember(active.member, active.room.menu, !$('#profile').classList.contains('editing'))
    case 'leave':
      return participate({ leave: true })
    case 'ballot':
      return drawBallot(active.room, active.member)
    case 'vote': {
      const vote = b.getAttribute('aria-pressed') === 'true' ? null : b.dataset.id
      b.disabled = true
      try {
        await participate({ vote })
      } finally {
        b.disabled = false
      }
      return
    }
    case 'plan':
      return participate({ cycle: true })
    case 'mine':
      return logMine(active.room, active.member, menu)
    case 'retryRoom':
      return loadRoom(b.dataset.id)
    case 'back':
      location.hash = 'group'
      return
    case 'resume':
      location.hash = 'group/' + roomStorage(lastRoom)
      return
  }
}
