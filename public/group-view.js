import { tally } from './votes.js'
import { $, main, e, heading, btn, primary, photo, price, options, icon, dialog } from './ui.js'
import { traits, match } from './food.js'
import { places } from './places.js'
import { reveal } from './motion.js'

function coverage(menu) {
  const known = menu.filter((d) => d.price !== null).length
  return `${menu.length} 项 · ${known} 项已标价`
}

export function lobby(menu, recent) {
  const resume = recent ? btn('resume', '上次的饭局', 'History') : ''
  const fill = menu.some((d) => d.price === null) ? btn('batchPrice', '补价格', 'Pencil', 'plain') : ''
  main.innerHTML =
    heading('饭搭子') +
    `<section class="party panel">
      <img class="pair" src="images/pair.svg" alt="">
      <h2>一起吃，各点各的</h2>
      <p>填口味和预算，再投票决定去哪吃。</p>
      <div class="menu-coverage">${coverage(menu)}${fill}</div>
      <p class="offline-tip">已离线，联网后可发起或加入饭局。</p>
      <div class="inline">${resume}${btn('create', '发起饭局', 'UsersRound', 'primary')}</div>
      <footer>拿到链接的朋友可以查看本次菜单、参考价、昵称、偏好和投票。<br>最多 20 人，2 小时后自动结束。</footer>
    </section>`
  $('[data-a=create]').disabled = !navigator.onLine
}

export function roomPage(room) {
  const deadline = new Date(room.expires).toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' })
  main.innerHTML =
    heading('一起吃饭', btn('invite', '邀请饭搭子', 'Share2', 'primary')) +
    `<div id="sync" role="status"></div>
    <div class="columns room">
      <section class="panel" id="profile"></section>
      <section class="panel" id="plans"></section>
    </div>
    <div class="room-tools">${btn('roomMenu', '从饭局补充食库', 'BookOpen', 'plain')}</div>
    <footer>${coverage(room.menu)} · ${e(deadline)} 结束<br>使用发起时的菜单，先满足预算和避辣，再比较口味和总价。</footer>`
}

function preference(p) {
  const values = [p.max == null ? '不限预算' : '¥' + p.max + ' 以内', p.tag || '都可以']
  if (p.mild) values.push('避开香辣')
  return e(values.join(' · '))
}

export function showMember(member, menu, editing = false) {
  const panel = $('#profile')
  const joined = !!member.name
  panel.classList.toggle('joined', joined)
  panel.classList.toggle('editing', editing)
  const actions = joined
    ? btn('editMember', editing ? '取消' : '修改', null, 'plain') + btn('leave', '退出', null, 'plain')
    : ''
  panel.innerHTML = `<div class="row member-header">
    <div>
      <h2>${joined ? e(member.name) : '我的偏好'}</h2>
      ${joined ? `<span class="muted">${preference(member)}</span>` : ''}
    </div>
    ${actions}
  </div>
  <form id="member">
    <label>昵称<input required name="name" maxlength="12" autocomplete="off"
      value="${e(member.name || '')}" placeholder="大家怎么称呼你"></label>
    <div class="room-fields">
      <label>预算上限（元）
        <input name="max" type="number" inputmode="decimal" placeholder="不限"
          min="0.01" step="0.01" max="999" value="${e(member.max ?? '')}">
      </label>
      <label>最想吃
        <select name="tag"><option value="">都可以</option>${options(traits, member.tag)}</select>
      </label>
    </div>
    <label class="line">
      <input name="mild" type="checkbox" ${member.mild ? 'checked' : ''}>避开标记为香辣的菜
    </label>
    <output id="member-hint"></output>
    ${primary(joined ? '更新偏好' : '加入选餐')}
  </form>`
  const form = $('#member')
  const hint = $('#member-hint')
  const priced = menu.some((d) => d.price !== null)
  function update() {
    const hasLimit = !!form.elements.max.value
    const conflict = form.elements.mild.checked && form.elements.tag.value === '香辣'
    const warn = !priced && hasLimit
    hint.classList.toggle('warn', conflict || warn)
    if (conflict) hint.textContent = '想吃香辣和避开香辣有冲突'
    else if (warn) hint.textContent = '本局没有标价，设预算后将没有合适的餐厅。'
    else hint.textContent = priced ? '设预算后只选有参考价的菜。' : '本局还没有参考价，建议预算留空。'
  }
  form.oninput = update
  update()
}

function noPlan(people) {
  if (!people.length) return '<p class="waiting-people">填好偏好就能看到推荐，有人加入会自动更新。</p>'
  const list = people.map((p) => `<li><strong>${e(p.name)}</strong> · ${preference(p)}</li>`)
  return `<div class="no-plan">
    <h3>没有满足所有人条件的餐厅</h3>
    <p>设预算后只选已标价的菜。可以调整偏好，或补上价格后重新发起。</p>
    <ul>${list.join('')}</ul>
  </div>`
}

function pickRow({ p, d, ok }, name) {
  const owner = p.name === name ? '我' : e(p.name)
  return `<div class="record">
    ${photo(d, true, false)}
    <div><strong>${owner} · ${e(d.name)}</strong><p>${e(d.stall)}${ok ? '' : ' · 备选口味'}</p></div>
    ${price(d)}
  </div>`
}

function suggestion(choice, member, count, winner) {
  const { hall, total, hits, picks } = choice
  const place = places.find((p) => p.hall === hall)
  const stamp = place
    ? `<span aria-hidden="true" class="stamp" data-label="${place.label}"></span>`
    : icon('MapPin', 25)
  const mine = picks.find((pick) => pick.p.name === member.name)
  const rows = mine ? [mine, ...picks.filter((pick) => pick !== mine)] : picks
  const plan = count > 1 && !winner ? btn('plan', '换个餐厅', 'RefreshCw') : ''
  const log = btn('mine', '记下我的菜', 'Check', 'primary')
  const cost = total === null ? '价格待确认' : '合计 ¥' + total.toFixed(2)
  return `<div class="shared-hall">
      ${stamp}<div><h3 class="hall">${e(hall)}</h3><p>${hits} 人口味匹配 · ${cost}</p></div>
    </div>
    <div class="picks">${rows.map((item) => pickRow(item, member.name)).join('')}</div>
    ${mine ? `<div class="actions">${plan}${log}</div>` : ''}`
}

export function showPlans(room, member) {
  const options = match(room.menu, room.people)
  const choice = options[room.index] || options[0]
  const { winner, voted } = tally(room.people, options)
  const canVote = member.name && choice && room.people.length >= 2
  const status = winner ? '已过半 · 查看投票' : `投票选餐厅 · ${voted}/${room.people.length}`
  const vote = canVote ? btn('ballot', status, winner ? 'CircleCheck' : 'UsersRound', 'vote-entry') : ''
  const current = $('#plans .hall')?.textContent
  $('#plans').innerHTML = `<div class="row">
    <h2>${winner ? '就去这家' : '推荐方案'}</h2>
    ${vote || `<span class="muted">${room.people.length} 人已加入</span>`}
    </div>${choice ? suggestion(choice, member, options.length, winner) : noPlan(room.people)}`
  if ($('dialog[open] #ballot')) drawBallot(room, member)
  if (choice && choice.hall !== current) {
    reveal($('.shared-hall'))
    $('#announcement').textContent = '推荐餐厅 ' + choice.hall
  }
}

export function invite(room, network) {
  const urls = (network.length ? network : [location.origin]).map(
    (ip) => ip + location.pathname + '#group/' + room.id,
  )
  const links = urls.map(
    (url) => `<div class="inline">
      <input readonly aria-label="饭局链接" value="${e(url)}">${btn('copy', '复制', 'Copy', 'primary')}
    </div>`,
  )
  const online = location.protocol === 'https:'
  let tip = '把链接发给朋友，打开就能参加。'
  if (!online) {
    tip = network.length
      ? '分享给同一局域网内的朋友，保持电脑开机。'
      : '当前仅本机可用。同一 Wi-Fi 的朋友要一起用，可通过「局域网启动.command」重新发起饭局。'
  }
  const share = online && navigator.share ? btn('shareRoom', '分享邀请', 'Share2', 'soft full') : ''
  dialog(
    '邀请饭搭子',
    `<p>${tip}</p>${share}${links.join('')}<p>持有链接的人可以查看本次菜单、参考价、偏好和投票。</p>`,
  )
}

export function drawBallot(room, member) {
  const options = match(room.menu, room.people)
  const { counts, needed, voted, winner } = tally(room.people, options)
  const mine = room.people.find((p) => p.name === member.name)
  let status = `${voted} 人已投 · 满 ${needed} 票确定`
  if (winner) status = `${e(winner)}已过半`
  else if (room.people.length < 2) status = '等朋友加入后再投票'
  else if (voted === room.people.length) {
    const totals = [...counts.values()].sort((a, b) => b - a)
    const tie = totals[0] === totals[1] ? '平票' : '未过半'
    status = `${voted} 人已投 · ${tie}，可以改投`
  }
  const rows = options.map(({ hall, picks, hits, total }) => {
    const selected = mine?.vote === hall
    const pick = picks.find(({ p }) => p === mine)
    const voters = room.people.filter((p) => p.vote === hall).map((p) => e(p.name))
    const cost = total === null ? '总价待确认' : '合计 ¥' + total.toFixed(2)
    const note = pick ? `我的菜 · ${e(pick.d.name)}` : ''
    return `<button type="button" class="ballot-option" aria-pressed="${selected}"
      data-a="vote" data-id="${e(hall)}" ${mine && room.people.length >= 2 ? '' : 'disabled'}>
      <span><strong>${e(hall)}</strong><small>${hits} 人口味匹配 · ${cost}</small>
        <small>${note}</small>
        ${voters.length ? `<small class="voters">${voters.join('、')}</small>` : ''}
      </span>
      <span class="vote-count">${counts.get(hall)} 票<small>${selected ? '撤回' : '投这家'}</small></span>
    </button>`
  })
  const html = `<div role="status" class="ballot-status">${status}</div>
    <small>每人一票，大家可见。点另一家改投，条件不符的票自动取消。</small>
    <div class="ballot-list">${rows.join('') || '<p>暂时没有符合全员条件的餐厅。</p>'}</div>
    ${btn('close', '返回方案', 'ArrowLeft', 'soft full')}`
  if (!$('dialog[open] #ballot')) return dialog('投票选餐厅', `<div id="ballot">${html}</div>`, 'ballot-sheet')
  const scroll = $('.ballot-list').scrollTop
  const focused = document.activeElement?.dataset.id
  $('#ballot').innerHTML = html
  $('.ballot-list').scrollTop = scroll
  if (focused) {
    const buttons = [...document.querySelectorAll('.ballot-option')]
    buttons.find((b) => b.dataset.id === focused)?.focus({ preventScroll: true })
  }
}
