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
  await page.tap('[data-a=eat]')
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

await withBrowser(async (open, base) => {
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
  await short.tap('[data-a=filters]')
  await short.visible('#filter')
  const fits = await short.evaluate(() => {
    const button = document.querySelector('#filter .primary').getBoundingClientRect()
    return button.bottom <= innerHeight - 8
  })
  assert.ok(fits, '短屏的筛选确认按钮被工具栏挡住')
  await short.tap('dialog .close')
  await personalPhoto(short)
  await short.close()
  const map = await open(375, 667, { hash: '#map' })
  await visibleMap(map)
  await map.close()
  const phone = await open(390, 844)
  await firstScreen(phone)
  await chooseMeal(phone)
  console.log('通过 320 / 375 / 390 手机首屏、滑动、地图、模拟键盘、搜索、预算和实付')
  await mealTogether(phone, open, base)
  console.log('通过 /eat/ 双会话邀请、同步、换餐厅、投票、补参考价和退出')
})
