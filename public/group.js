import {
  $,
  main,
  modal,
  e,
  uid,
  options,
  btn,
  primary,
  heading,
  empty,
  toast,
  dialog,
  photo,
  price,
  confirmLog,
} from './ui.js'
import { compareDialog } from './exchange.js'
import { traits, match, rank } from './food.js'
let room, poll

// 本地存储不可用时仍能参与当前饭局。临时凭证只留在当前页面生命周期内。
const temporary = new Map()
function roomStorage(key, value) {
  if (value !== undefined) temporary.set(key, value)
  try {
    if (value === null) localStorage.removeItem(key)
    else if (value !== undefined) localStorage.setItem(key, value)
    else if (!temporary.has(key)) return localStorage.getItem(key)
  } catch {
    // 浏览器可能禁用存储或超出额度。
  }
  return temporary.get(key)
}
async function api(id = '', body) {
  const res = await fetch(
    'api/rooms' + (id ? '/' + id : ''),
    body
      ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
      : {},
  )
  const payload = await res.json()
  if (!res.ok) throw Error(payload.error || '请求失败')
  return payload
}
function groupPage() {
  const recent = roomStorage('eat:lastRoom')
  main.innerHTML =
    heading('饭搭子') +
    '<div class="empty"><img src="logo.svg" width="88" alt=""><h2>一起去吃，各点各的</h2><p>分享链接，大家填好预算和口味，就能匹配共同的餐厅和各自的菜。</p><p>饭局共享含参考价的菜单、昵称和偏好。同分同价时优先发起人常去的餐厅。有效期 2 小时，最多 20 人。</p><div class="inline">' +
    (recent ? btn('resume', '上次的饭局', 'History') : '') +
    btn('create', '发起饭局', 'UsersRound', 'primary') +
    '</div></div>'
}
let network = [],
  member = {}
async function loadRoom(id) {
  main.innerHTML = '<p>正在加入饭局…</p>'
  const valid = () => location.hash === '#group/' + id
  try {
    const [r, net] = await Promise.all([api(id), fetch('api/network').then((x) => x.json())])
    if (!valid()) return
    room = r

    network = net.ips
    roomStorage('eat:lastRoom', id)
    member = JSON.parse(roomStorage('eat:member:' + id) || 'null') || { token: uid() }
    main.innerHTML =
      heading('一起吃饭', btn('invite', '邀请饭搭子', 'Share2', 'primary')) +
      '<div class="columns"><section class="panel"><h2>我的偏好</h2><form id="member"><label>昵称<input required name="name" maxlength="12" value="' +
      e(member.name || '') +
      '" placeholder="大家怎么称呼你"></label><label>预算上限（元）<input name="max" type="number" placeholder="不限 · 含未标价菜品" min="0.01" step=".01" max="999" value="' +
      e(member.max ?? '') +
      '"></label><label>最想吃<select name="tag"><option value="">都可以</option>' +
      options(traits, member.tag) +
      '</select></label><label class="line"><input name="mild" type="checkbox" ' +
      (member.mild ? 'checked' : '') +
      '>避开标记为香辣的菜</label><div id="memberActions"></div></form></section><section class="panel" id="plans"></section></div>' +
      '<div class="room-tools">' + btn('roomMenu', '从饭局补充食库', 'BookOpen', 'plain') + '</div>' +
      '<footer>按预算和辣味筛选，再按口味匹配人数、总价排序 · 使用创建时的菜单快照' +
      '</footer>'
    plans()
    poll = setInterval(async () => {
      if (!valid() || document.hidden) return
      try {
        const updated = await api(id)
        if (valid() && room && updated.version > room.version) {
          room = updated

          plans()
        }
      } catch (err) {
        if (valid()) roomError(err)
      }
    }, 2400)
  } catch (err) {
    if (valid()) roomError(err)
  }
}
function roomError(err) {
  clearInterval(poll)
  modal.close()
  if (err.message.includes('过期')) roomStorage('eat:lastRoom', null)
  main.innerHTML = empty(e(err.message), btn('back', '返回饭搭子', 'ArrowLeft'))
}
function plans() {
  $('#memberActions').innerHTML =
    `<div class="actions">${member.name ? btn('leave', '退出', null) : ''}${primary(member.name ? '更新偏好' : '加入选餐')}</div>`
  const list = match(room.menu, room.people)
  const choice = list[room.index] || list[0]
  $('#plans').innerHTML = `<div class="row">
<h2>推荐方案</h2>
<span class="muted">${room.people.length} 人已加入</span>
</div>${
    choice
      ? `<h3 class="hall">${e(choice.hall)}</h3>
<p>${choice.hits} 人口味匹配 · ${choice.total === null ? '部分价格待确认' : '合计 ¥' + choice.total}</p>${choice.picks
          .map(
            ({ p, d, ok }) =>
              `<div class="record">${photo(d)}<div>
<strong>${e(p.name)} · ${e(d.name)}</strong>
<p>${e(d.stall)}${ok ? '' : ' · 备选口味'}</p>
</div>${price(d)}</div>`,
          )
          .join(
            '',
          )}<div class="actions">${list.length > 1 && member.name ? btn('plan', '换个餐厅', 'RefreshCw') : ''}${member.name ? btn('mine', '记下我的菜', 'Check', 'primary') : ''}</div>`
      : room.people.length
        ? '<h3>没有满足所有人条件的餐厅</h3><p>设预算后只选已标价的菜。可以清空预算，或补上价格后重新发起。</p>' +
          room.people
            .map(
              (p) =>
                `<p>${e(p.name)}${p.max === null ? ' · 不限预算' : ' · ¥' + p.max}${p.mild ? ' · 避开香辣' : ''}</p>`,
            )
            .join('')
        : '<p>先填写自己的偏好，再邀请朋友一起选。有人加入时，这里会自动更新。</p>'
  }`
}
function invite() {
  const urls = (network.length ? network : [location.origin]).map(
    (ip) => ip + location.pathname + '#group/' + room.id,
  )
  dialog(
    '邀请饭搭子',
    `<p>${
      location.protocol === 'https:'
        ? '把链接发给朋友，打开就能参加。'
        : network.length
          ? '分享给同一局域网内的朋友。电脑保持开机并允许本地网络访问。'
          : '当前仅本机可用。用「局域网启动.command」启动，在新页面重新创建饭局，即可分享给同一 Wi-Fi 下的朋友。'
    }</p>${urls
      .map(
        (url) =>
          `<div class="inline">
<input readonly aria-label="饭局链接" value="${e(url)}">${btn('copy', '复制', 'Copy', 'primary')}</div>`,
      )
      .join('')}<p>持有链接的人可以查看本次菜单和成员偏好。</p>`,
  )
}
async function participate(x) {
  const updated = await api(room.id, x)
  if (updated.id !== room?.id) return
  if (updated.version >= room.version) room = updated
  member = x.leave ? { token: x.token } : x
  roomStorage('eat:member:' + room.id, JSON.stringify(member))

  plans()
}

function stopRoom() {
  clearInterval(poll)
  room = null
}
async function join(x) {
  if (x.mild && x.tag === '香辣') return alert('想吃香辣和避开香辣有冲突')
  await participate({
    name: x.name.trim(),
    tag: x.tag,
    token: member.token,
    mild: !!x.mild,
    max: x.max ? Number(x.max) : null,
  })
  toast('偏好已更新')
}
async function roomAction(a, b, menu, preferred) {
  switch (a) {
    case 'create': {
      if (!menu.length) return toast('先去食库加道菜吧')
      b.disabled = true
      // 通过菜单顺序处理平分，不发送个人收藏、就餐史或坐标。
      const r = await api('', { menu: rank(menu, { preferred }) })
      location.hash = 'group/' + r.id
      return
    }
    case 'roomMenu':
      return compareDialog(menu, room.menu, true)
    case 'invite':
      return invite()
    case 'copy': {
      const input = b.previousElementSibling
      input.select()
      if (navigator.clipboard) await navigator.clipboard.writeText(input.value)
      else if (!document.execCommand('copy')) return alert('请长按选中的链接复制')
      modal.close()
      return toast('已复制饭局链接')
    }
    case 'leave':
      await participate({ token: member.token, leave: true })
      return toast('已退出选餐')
    case 'plan': {
      const r = await api(room.id, { token: member.token, cycle: true })
      if (r.id === room?.id && r.version >= room.version) {
        room = r

        plans()
      }
      return
    }
    case 'mine':
      return confirmLog(
        match(room.menu, room.people)[room.index].picks.find((it) => it.p.name === member.name).d,
      )
    case 'back':
      location.hash = 'group'
      return
    case 'resume':
      location.hash = 'group/' + roomStorage('eat:lastRoom')
      return
  }
}

export { groupPage, loadRoom, stopRoom, join, roomAction }
