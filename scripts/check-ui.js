import assert from 'node:assert/strict'
import { catalog } from '../public/catalog.js'
import { withBrowser } from './browser.js'

async function visibleMap(page) {
  await page.visible('.map-dialog[open]')
  const fits = await page.evaluate(() => {
    const dialog = document.querySelector('.map-dialog')
    const frame = document.querySelector('.map-viewport').getBoundingClientRect()
    const labels = [...document.querySelectorAll('.map-tag')]
    const inside = ({ top, bottom, left, right }) =>
      top >= frame.top && bottom <= frame.bottom && left >= frame.left && right <= frame.right
    return (
      dialog.scrollHeight <= dialog.clientHeight + 1 &&
      labels.length === 5 &&
      labels.every((label) => inside(label.getBoundingClientRect()))
    )
  })
  assert.ok(fits, '地图有标签被裁切，或需要滚动弹窗才能确认地点')
}

async function firstScreen(page) {
  const blocked = await page.evaluate((count) => {
    const $ = (s) => document.querySelector(s)
    const issues = []
    for (let i = 0; i < count; i++) {
      const bottom = $('[data-a=eat]').getBoundingClientRect().bottom
      if (bottom + 12 > $('nav').getBoundingClientRect().top || document.body.scrollWidth > innerWidth)
        issues.push($('.title h2').textContent)
      $('[data-a=next]').click()
    }
    return issues
  }, catalog.length)
  assert.deepEqual(blocked, [])
  const y = await page.evaluate(() => {
    const box = document.querySelector('.cover').getBoundingClientRect()
    return box.top + box.height / 2
  })
  await page.touch(225, y, -110)
  assert.equal(await page.text('.position'), '2 / ' + catalog.length)
  await page.touch(97, y, 110)
  await page.visible('#paid')
  assert.equal(await page.text('dialog .record strong'), await page.text('.title h2'))
  await page.tap('dialog .close')
  assert.equal(await page.text('.position'), '2 / ' + catalog.length)
  assert.equal(await page.evaluate(() => localStorage.getItem('eat-what:v4')), null)
  await page.tap('.cover [data-a=why]')
  await page.visible('.reasons')
  await page.tap('dialog .primary')
  await page.tap('.districts .around')
  await visibleMap(page)
  await page.tap('.map-tag[data-hall="竹园餐厅"]')
  await page.tap('.picked [data-a=visit]')
  assert.match(await page.text('.details .where'), /竹园餐厅/)
}

// 模拟键盘只改变可见视口的情况。在真实 Safari 上仍需复核键盘和安全区。
function fakeViewport() {
  const viewport = Object.assign(new EventTarget(), { height: innerHeight, scale: 1, offsetTop: 0 })
  Object.defineProperty(window, 'visualViewport', { value: viewport })
}

async function keyboard(page) {
  await page.tap('a[href="#menu"]')
  await page.tap('.tools [data-a=batchPrice]')
  await page.evaluate(() => {
    document.querySelector('.price-row:nth-child(4) input').focus()
    visualViewport.height = innerHeight - 286
    visualViewport.dispatchEvent(new Event('resize'))
  })
  await page.until(() => {
    const input = document.activeElement.getBoundingClientRect()
    const list = document.querySelector('.price-list').getBoundingClientRect()
    const save = document.querySelector('#prices .primary').getBoundingClientRect()
    return input.top >= list.top && input.bottom <= list.bottom && save.bottom <= visualViewport.height
  })
  await page.evaluate(() => {
    document.activeElement.blur()
    visualViewport.height = innerHeight
    visualViewport.dispatchEvent(new Event('resize'))
  })
  await page.tap('dialog .close')
  await page.tap('a[href="#home"]')
}

async function chooseMeal(page) {
  await page.tap('.search-toggle')
  await page.fill('.search input', '3号')
  assert.equal(await page.text('.count'), '1 项')
  await page.fill('.search input', '老综排骨')
  await page.tap('.empty [data-a=removeFilter]')
  await page.visible('.title h2')
  assert.equal(await page.text('.title h2'), '排骨饭')
  await page.tap('[data-a=filters]')
  await page.tap('[data-a=budget][data-id="10"]')
  await page.tap('#filter .primary')
  await page.visible('#prices')
  await page.fill('.price-row input', '9.5')
  await page.tap('#prices .primary')
  await page.tap('[data-a=eat]')
  await page.visible('#paid')
  assert.equal(await page.evaluate(() => document.querySelector('#paid').value), '')
  await page.fill('#paid', '8.8')
  await page.tap('[data-a=confirm]')
  await page.tap('a[href="#history"]')
  await page.visible('.payment')
  assert.match(await page.text('.spending'), /8\.80/)
  await page.tap('.month-entry')
  await page.visible('.calendar')
  assert.match(await page.text('.month-summary'), /实付 ¥8\.80/)
  await page.tap('.calendar button')
  await page.until(() => !document.querySelector('dialog').open)
  const reference = await page.evaluate(() => {
    const { menu, history } = JSON.parse(localStorage.getItem('eat-what:v4'))
    return menu.find((d) => d.id === history[0].d.id).price
  })
  assert.equal(reference, 9.5)
}

async function chooseLocations(page) {
  const halls = ['竹园餐厅', '老综合楼']
  const expected = catalog.filter((d) => halls.includes(d.hall)).length
  await page.tap('[data-a=toggleHall][data-id=""]')
  await page.tap('[data-a=filters]')
  for (const hall of halls) await page.tap(`.hall-filter label:has([value="${hall}"])`)
  assert.match(await page.text('#filter-stats'), new RegExp(`共 ${expected} 项`))
  await page.tap('#filter .primary')
  assert.equal(await page.text('.position'), `1 / ${expected}`)
  const results = await page.evaluate((count) => {
    const locations = new Set()
    for (let i = 0; i < count; i++) {
      locations.add(document.querySelector('.details .where').textContent.trim().split(' · ')[0])
      document.querySelector('[data-a=next]').click()
    }
    return [...locations].sort()
  }, expected)
  assert.deepEqual(results, [...halls].sort())
  await page.tap('a[href="#history"]')
  await page.visible('nav a[href="#history"][aria-current="page"]')
  await page.tap('a[href="#home"]')
  await page.visible('nav a[href="#home"][aria-current="page"]')
  await page.tap('[data-a=filters]')
  await page.visible('#filter')
  const checked = await page.evaluate(() => new FormData(document.querySelector('#filter')).getAll('halls'))
  assert.deepEqual(checked.sort(), [...halls].sort())
  await page.tap('dialog .close')
  await page.tap(`[data-a=toggleHall][data-id="${halls[0]}"]`)
  assert.equal(await page.text('.position'), `1 / ${catalog.filter((d) => d.hall === halls[1]).length}`)
  await page.tap('[data-a=toggleHall][data-id=""]')
  assert.equal(await page.text('.position'), `1 / ${catalog.length}`)
}

async function spinMeal(page, reduced = false) {
  await page.tap('[data-a="toggleHall"][data-id="竹园餐厅"]')
  await page.tap('[data-a="toggleHall"][data-id="老综合楼"]')
  const poolSize = catalog.filter((d) => ['竹园餐厅', '老综合楼'].includes(d.hall)).length
  assert.equal(await page.evaluate(() => document.querySelectorAll('.hero .actions button').length), 2)
  await page.tap('nav a[href="#wheel"]')
  await page.visible('.wheel-page')
  assert.ok(await page.evaluate(() =>
    !document.querySelector('.wheel-page :is(.wheel-places, .wheel-pool, [data-a=filters])'),
  ))
  assert.equal(await page.evaluate(() => document.querySelectorAll('.wheel-disc span').length), 2)
  await page.tap('.wheel-range')
  await page.until(() => !document.querySelector('dialog').getAnimations().length)
  assert.equal(await page.evaluate(() => document.querySelectorAll('#wheel-range [name=halls]:checked').length), 2)
  await page.tap('#wheel-range .primary')
  await page.tap('.wheel-modes [data-id=dish]')
  assert.match(await page.text('.wheel-pool'), new RegExp(`挑菜 · ${poolSize} 道`))
  await page.tap('.wheel-pool')
  await page.visible('.wheel-list')
  await page.until(() => !document.querySelector('dialog').getAnimations().length)
  assert.equal(await page.evaluate(() => document.querySelectorAll('.wheel-list li').length), poolSize)
  assert.ok(await page.evaluate(() => {
    const cards = document.querySelectorAll('.wheel-list li')
    const cols = innerWidth >= 620 ? 3 : 2
    return cards[0].offsetTop === cards[cols - 1].offsetTop && cards[0].offsetTop < cards[cols].offsetTop
  }))
  await page.tap('dialog .close')
  await page.tap('.wheel-modes [data-id=hall]')
  await page.evaluate(() => {
    Math.random = () => 0.999999
  })
  await page.tap('#spin')
  if (reduced) await page.visible('#accept-wheel')
  else await page.visible('#spin[aria-disabled=true]')
  await page.visible('#accept-wheel')
  const hall = await page.text('.wheel-result strong')
  assert.ok(['竹园餐厅', '老综合楼'].includes(hall))
  const pointed = await page.evaluate(() => {
    const labels = [...document.querySelectorAll('.wheel-disc span')]
    labels.sort((a, b) => a.getBoundingClientRect().top - b.getBoundingClientRect().top)
    return labels[0].textContent
  })
  assert.equal(pointed, hall === '竹园餐厅' ? '竹园' : '老综')
  await page.tap('#accept-wheel')
  await page.visible('.wheel-places button')
  assert.equal(await page.text('.wheel-result strong'), hall)
  assert.deepEqual(await page.evaluate(() =>
    [...document.querySelectorAll('.wheel-places button')].map((b) => b.dataset.id).sort(),
  ), catalog.filter((d) => d.hall === hall).map((d) => d.id).sort())
  const before = await page.evaluate(() => document.querySelector('#spin').getBoundingClientRect().bottom)
  await page.tap('.wheel-places button')
  assert.equal(await page.evaluate(() => document.querySelectorAll('.wheel-places [aria-pressed=false]').length), 1)
  await page.tap('.wheel-places button')
  assert.match(await page.text('.wheel-pool'), /挑菜/)
  await page.tap('#spin')
  await page.visible('.wheel-result .where')
  assert.ok((await page.text('.wheel-result .where')).startsWith(hall))
  const fits = await page.evaluate((before) => {
    const button = document.querySelector('#accept-wheel').getBoundingClientRect()
    const bottom = innerWidth <= 740 ? document.querySelector('nav').getBoundingClientRect().top : innerHeight
    return (
      document.body.scrollWidth <= innerWidth &&
      Math.abs(button.bottom - before) < 2 &&
      button.bottom <= bottom - 8
    )
  }, before)
  assert.ok(fits, '转盘结果按钮移位或被底栏遮挡')
  await page.tap('.wheel-modes [data-id=hall]')
  assert.equal(await page.evaluate(() => document.querySelectorAll('.wheel-disc span').length), 2)
  await page.tap('.wheel-modes [data-id=dish]')
  assert.match(await page.text('.wheel-pool'), /每轮随机上盘 10 道/)
  await page.evaluate(() => {
    Math.random = () => 0
  })
  await page.tap('.wheel-hub')
  await finishSpin(page)
  await page.visible('.wheel-result .where')
  assert.match(await page.text('.wheel-result .where'), /^(竹园餐厅|老综合楼)/)
  await page.tap('#spin')
  await finishSpin(page)
  await page.visible('#accept-wheel')
  const chosen = await page.text('.wheel-result strong')
  assert.equal(chosen, await page.text('.wheel-disc span'))
  await page.tap('#accept-wheel')
  await page.visible('#paid')
  assert.equal(await page.text('dialog .record strong'), chosen)
  assert.equal(await page.evaluate(() => localStorage.getItem('eat-what:v4')), null)
  await page.until(() => !document.querySelector('dialog').getAnimations().length)
  await page.tap('dialog .close')
  await changeWheelHall(page, '竹园餐厅')
  await page.tap('nav a[href="#home"]')
  await page.visible('.hero')
  assert.equal(await page.text('.position'), `1 / ${catalog.filter((d) => d.hall === '老综合楼').length}`)
  if (await page.evaluate(() => !!document.querySelector('.search-toggle').offsetHeight))
    await page.tap('.search-toggle')
  await page.fill('.search input', '老综排骨')
  await page.tap('nav a[href="#wheel"]')
  await page.visible('.wheel-result strong')
  assert.equal(await page.text('.wheel-result strong'), '排骨饭')
  assert.ok(await page.evaluate(() => document.querySelector('#spin').hidden))
  await page.tap('.wheel-controls [data-a=filters]')
  await page.visible('#filter')
  await page.until(() => !document.querySelector('dialog').getAnimations().length)
  await page.tap('#filter input[name=liked]')
  await page.tap('#filter .primary')
  await page.visible('.wheel-page .empty')
  assert.ok(await page.evaluate(() => document.querySelector('#spin').hidden))
  await page.tap('.wheel-modes [data-id=hall]')
  assert.equal(await page.text('.wheel-result strong'), '老综合楼')
  await page.tap('.wheel-modes [data-id=dish]')
  await page.visible('.wheel-page .empty')
  await page.tap('.wheel-page [data-a=reset]')
  await page.visible('#spin')
  await page.tap('.wheel-modes [data-id=hall]')
  assert.equal(await page.evaluate(() => document.querySelectorAll('.wheel-disc span').length), 5)
  await customizeWheel(page)
}

async function changeWheelHall(page, hall) {
  await page.tap('.wheel-controls [data-a=filters]')
  await page.until(() => !document.querySelector('dialog').getAnimations().length)
  await page.tap(`#filter input[name=halls][value="${hall}"]`)
  await page.tap('#filter .primary')
}

async function checkWheelOrder(open) {
  const page = await open(390, 844, {
    hash: '#wheel',
    init: () => {
      const item = (id, name, hall, price) => ({ id, name, hall, price, tags: ['面食'], stall: '一楼', pic: 1 })
      const menu = [
        item('a', '肉夹馍', '海棠餐厅', 8),
        item('b', '牛肉面', '竹园餐厅', null),
        item('c', '凉面', '海棠餐厅', 10),
        item('d', '炒面', '竹园餐厅', 6),
        item('e', '羊肉面', '竹园餐厅', 12),
      ]
      const history = [{ id: 'meal', d: menu[3], time: Date.now() - 3600000 }]
      localStorage.setItem('eat-what:v4', JSON.stringify({
        campus: '测试', menu, history, preferred: ['竹园餐厅'], likes: ['c', 'd'],
      }))
    },
  })
  await page.tap('.wheel-modes [data-id=dish]')
  await page.tap('.wheel-pool')
  const order = () => page.evaluate(() =>
    [...document.querySelectorAll('.wheel-options li:not([hidden]) input')].map((input) => input.value),
  )
  const sort = (value) => page.evaluate((choice) => {
    const select = document.querySelector('#wheel-sort')
    select.value = choice
    select.dispatchEvent(new Event('change'))
  }, value)
  assert.deepEqual(await order(), ['c', 'b', 'e', 'a', 'd'])
  await page.tap('#wheel-clear')
  await page.fill('#wheel-search', '面')
  await page.tap('#wheel-all')
  await sort('price')
  assert.deepEqual(await order(), ['d', 'c', 'e', 'b'])
  await sort('hall')
  assert.equal(await page.evaluate(() => document.querySelectorAll('.wheel-options section').length), 2)
  await sort('personal')
  await page.fill('#wheel-search', '')
  assert.deepEqual(await order(), ['c', 'b', 'e', 'a', 'd'])
  assert.equal(await page.text('.wheel-tools strong'), '已选 4 / 5')
  await page.tap('#wheel-apply')
  await page.tap('.wheel-modes [data-id=dish]')
  assert.equal(await page.evaluate(() => document.querySelectorAll('.wheel-disc span').length), 4)
  await page.close()
}

async function customizeWheel(page) {
  await page.tap('.wheel-modes [data-id=dish]')
  const edit = async () => {
    await page.tap('.wheel-pool')
    await page.until(() => !document.querySelector('dialog').getAnimations().length)
  }
  await edit()
  await page.tap('#wheel-clear')
  assert.ok(await page.evaluate(() => document.querySelector('#wheel-apply').disabled))
  await page.fill('#wheel-search', '找不到的菜')
  assert.ok(await page.evaluate(() => document.querySelector('#wheel-all').disabled))
  await page.fill('#wheel-search', '排骨饭')
  await page.tap('#wheel-all')
  await page.fill('#wheel-search', '羊杂面')
  await page.tap('.wheel-options li:not([hidden]) label')
  await page.tap('.wheel-rule')
  await page.tap('#wheel-apply')
  assert.match(await page.text('.wheel-pool'), /已挑 · 2 道/)
  await edit()
  await page.tap('#wheel-clear')
  await page.tap('dialog .close')
  await page.tap('#spin')
  await finishSpin(page)
  await page.visible('#accept-wheel')
  const first = await page.text('.wheel-result strong')
  await page.tap('#spin')
  const second = await page.text('.wheel-result strong')
  assert.deepEqual([first, second].sort(), ['排骨饭', '羊杂面'])
  assert.equal(await page.text('#spin'), '新一轮')
  await page.tap('#spin')
  await finishSpin(page)
  await page.visible('#accept-wheel')
  assert.equal(await page.evaluate(() => document.querySelectorAll('.wheel-disc span').length), 2)
  await changeWheelHall(page, '海棠餐厅')
  await page.visible('#wheel-reset')
  await page.tap('#wheel-reset')
  await page.visible('#spin')
  await changeWheelHall(page, '海棠餐厅')
  await edit()
  await page.tap('.wheel-rule')
  await page.tap('#wheel-apply')
  assert.match(await page.text('.wheel-pool'), /每轮随机上盘/)
}

// 前一次抽食堂已完整播放，后续重抽直接检查结束帧。
async function finishSpin(page) {
  await page.evaluate(() => {
    const disc = document.querySelector('.wheel-disc')
    for (const animation of disc.getAnimations({ subtree: true })) animation.finish()
  })
}

async function personalPhoto(page) {
  await page.tap('a[href="#menu"]')
  await page.tap('[data-a=edit]')
  await page.evaluate(async () => {
    const input = document.querySelector('#dish [type=file]')
    const image = await (await fetch('images/2.webp')).blob()
    const files = new DataTransfer()
    files.items.add(new File([image], 'sample.webp', { type: 'image/webp' }))
    input.files = files.files
    input.dispatchEvent(new Event('change'))
  })
  await page.until(() => document.querySelector('.photo-editor img').src.startsWith('blob:'))
  await page.tap('#dish .primary')
  await page.until(() => document.querySelector('.tile img')?.src.startsWith('blob:'))
  await page.tap('[data-a=edit]')
  await page.tap('.remove-shot')
  await page.tap('#dish .primary')
  await page.until(() => !document.querySelector('.tile img').src.startsWith('blob:'))
}

async function join(page, name) {
  await page.visible('#member')
  await page.fill('#member [name=name]', name)
  await page.tap('#member .primary')
  await page.visible('#plans .hall')
}

async function mealTogether(host, open, base) {
  await host.tap('a[href="#group"]')
  await host.tap('[data-a=create]')
  await join(host, '小橘')
  await host.tap('[data-a=invite]')
  await host.visible('dialog input[readonly]')
  const link = await host.evaluate(() => document.querySelector('dialog input[readonly]').value)
  assert.ok(link.startsWith(base + '#group/'))
  await host.tap('dialog .close')
  const guest = await open(1280, 850, { hash: new URL(link).hash })
  await join(guest, '小葱')
  await host.until(() => document.querySelectorAll('#plans .record').length === 2)
  const first = await host.text('#plans .hall')
  await guest.tap('[data-a=plan]')
  await host.until((hall) => document.querySelector('#plans .hall').textContent !== hall, first)
  assert.equal(await host.text('#plans .hall'), await guest.text('#plans .hall'))
  await host.tap('.vote-entry')
  await guest.tap('.vote-entry')
  await host.tap('.ballot-option')
  await guest.until(() => document.querySelector('.ballot-status').textContent.includes('1 人已投'))
  await guest.tap('.ballot-option')
  await host.until(() => document.querySelector('.ballot-status').textContent.includes('已过半'))
  await host.tap('dialog .close')
  await guest.tap('dialog .close')
  assert.equal(await host.text('#plans .hall'), first)
  assert.equal(await guest.text('#plans .hall'), first)
  await guest.tap('[data-a=roomMenu]')
  await guest.tap('#merge .primary')
  await guest.until(() => !document.querySelector('dialog').open)
  const saved = await guest.evaluate(() => JSON.parse(localStorage.getItem('eat-what:v4')))
  assert.equal(saved.menu.find((d) => d.name === '排骨饭').price, 9.5)
  assert.equal(saved.history.length, 0)
  await guest.tap('[data-a=leave]')
  await host.until(() => document.querySelectorAll('#plans .record').length === 1)
}

async function offlineMeals(page, base) {
  await page.until(() => !!navigator.serviceWorker.controller)
  const files = await page.evaluate(async (base) => {
    const keys = await caches.keys()
    const key = keys.find((name) => name.startsWith('eat-what:static:' + base))
    return (await (await caches.open(key)).keys()).map((req) => req.url)
  }, base)
  assert.ok(files.includes(base + 'index.html'))
  assert.ok(files.includes(base + 'images/campus.svg'))
  assert.ok(files.every((url) => url.startsWith(base) && !url.includes('/api/')))
  await page.tap('.hero .heart')
  await page.offline(true)
  await page.reload()
  await page.until(() => !navigator.onLine && document.querySelector('.cover img')?.naturalWidth > 0)
  assert.equal(await page.evaluate(() => document.querySelector('.hero .heart').ariaPressed), 'true')
  await page.tap('.around')
  await visibleMap(page)
  await page.tap('dialog .close')
  await page.tap('nav a[href="#wheel"]')
  await page.visible('#spin')
  await page.reload()
  await page.tap('#spin')
  await page.tap('#accept-wheel')
  await page.tap('#spin')
  await page.visible('.wheel-result .where')
  await page.tap('#accept-wheel')
  await page.fill('#paid', '10.5')
  await page.tap('[data-a=confirm]')
  await page.tap('a[href="#history"]')
  await page.visible('.payment')
  await page.reload()
  assert.match(await page.text('.spending'), /10\.50/)
  await page.tap('a[href="#group"]')
  await page.visible('.offline-tip')
  await page.offline(false)
  await page.visible('[data-a=create]')
  await page.tap('a[href="#menu"]')
  await page.tap('[data-a=manage]')
  await page.tap('dialog .app-link')
  await page.until(() => document.querySelector('#app-state')?.textContent.includes('可离线使用'))
  await page.close()
}

async function avoidMeal(page) {
  await page.tap('a[href="#menu"]')
  await page.tap('[data-a=edit]')
  const id = await page.evaluate(() => document.querySelector('#dish').dataset.id)
  const note = '少油 <b>11:40</b>'
  await page.fill('#dish [name=note]', note)
  await page.tap('#dish [name=blocked]')
  await page.tap('#dish .primary')
  await page.reload()
  const tile = `[data-a=edit][data-id="${id}"]`
  assert.match(await page.text(tile), /暂不推荐/)
  await page.tap(`[data-a=log][data-id="${id}"]`)
  assert.equal(await page.text('.order-note'), '便签 · ' + note)
  await page.tap('dialog .close')
  await page.tap('a[href="#home"]')
  await page.visible('.position')
  assert.equal(await page.text('.position'), '1 / ' + (catalog.length - 1))
  await page.tap('a[href="#menu"]')
  await page.tap(tile)
  await page.tap('#dish [name=blocked]')
  await page.tap('#dish .primary')
  await page.tap('a[href="#home"]')
  await page.visible('.position')
  assert.match(await page.text('.position'), new RegExp('/ ' + catalog.length + '$'))
  await page.tap('[data-a=filters]')
  await page.tap('.avoid summary')
  await page.until(() => document.querySelector('#filter .primary').getBoundingClientRect().bottom <= innerHeight)
  await page.tap('[name=avoid][value=面食]')
  await page.tap('[name=avoid][value=汤粉]')
  assert.equal(await page.evaluate(() => document.querySelectorAll('[name=avoid]:disabled').length), 4)
  await page.tap('#filter .primary')
  await page.tap('[data-a=next]')
  assert.match(await page.text('.filters'), /面食、汤粉/)
  await page.tap('a[href="#menu"]')
  await page.tap(tile)
  await page.fill('#dish [name=note]', '少油少盐')
  await page.tap('#dish .primary')
  await page.tap('a[href="#home"]')
  await page.visible('.position')
  assert.match(await page.text('.filters'), /面食、汤粉/)
  await page.tap('[data-a=eat]')
  await page.tap('[data-a=confirm]')
  await page.until(() => !document.querySelector('[data-id=avoid]'))
  await page.close()
}

await withBrowser(async (open, base) => {
  await avoidMeal(await open(320, 568))
  await avoidMeal(await open(1280, 800))
  const blockedPage = await open(375, 667)
  await blockedPage.evaluate(() => {
    const dish = { id: 'only', name: '测试饭', hall: '食堂', stall: '一楼', tags: [], price: null, pic: -1 }
    localStorage.setItem('eat-what:v4', JSON.stringify({
      menu: [dish], campus: '校园', preferred: [], history: [], likes: [dish.id],
      reminders: [{ id: dish.id, blocked: true, note: '' }],
    }))
  })
  await blockedPage.reload()
  await blockedPage.visible('[data-a=toMenu]')
  await blockedPage.tap('a[href="#wheel"]')
  await blockedPage.visible('.wheel-page [data-a=toMenu]')
  await blockedPage.tap('[data-a=toMenu]')
  await blockedPage.visible('[data-a=edit]')
  await blockedPage.close()
  await checkWheelOrder(open)
  await offlineMeals(await open(375, 500), base)
  console.log('通过 /eat/ 离线刷新、收藏、地图、记账和恢复联网')
  const small = await open(320, 568, { init: fakeViewport })
  await firstScreen(small)
  await keyboard(small)
  await chooseMeal(small)
  await small.close()
  // 浏览器工具栏展开后，只剩下较矮的可见区域。
  const short = await open(375, 500)
  await firstScreen(short)
  await chooseLocations(short)
  await personalPhoto(short)
  await short.close()
  const wheelPhone = await open(320, 568, { reducedMotion: false })
  await spinMeal(wheelPhone)
  await wheelPhone.close()
  const map = await open(375, 667, { hash: '#map' })
  await visibleMap(map)
  await map.close()
  const phone = await open(390, 844)
  await chooseLocations(phone)
  await firstScreen(phone)
  await chooseMeal(phone)
  const desktop = await open(1200, 800)
  await chooseLocations(desktop)
  await spinMeal(desktop, true)
  await desktop.close()
  console.log('通过手机首屏、滑动、地图、模拟键盘、搜索、预算和实付，手机及桌面的地点多选与转盘')
  await mealTogether(phone, open, base)
  console.log('通过 /eat/ 双会话邀请、同步、换餐厅、投票、补参考价和退出')
})
