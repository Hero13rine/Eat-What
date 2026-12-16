// 用 Chrome DevTools 管道跑少量交互回归，测试进程独占浏览器，不开放调试端口。
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { app } from '../server.js'

function launch(dir) {
  const chrome =
    process.env.CHROME_BIN ||
    (process.platform === 'darwin'
      ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
      : 'google-chrome')
  const flags = [
    '--headless=new',
    '--remote-debugging-pipe',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--no-pings',
    '--disable-default-apps',
    '--disable-extensions',
    '--use-mock-keychain',
    '--disable-breakpad',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
    '--user-data-dir=' + join(dir, 'profile'),
    '--disk-cache-dir=' + join(dir, 'cache'),
    'about:blank',
  ]
  return spawn(chrome, flags, {
    stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'],
    env: { ...process.env, HOME: dir, XDG_CONFIG_HOME: dir, XDG_CACHE_HOME: dir, TMPDIR: dir },
  })
}

function connect(browser, errors) {
  const pending = new Map()
  let serial = 0
  let buffer = ''
  const [input, output] = browser.stdio.slice(3)
  const fail = () => {
    for (const finish of pending.values()) finish({ error: { message: 'Chrome 连接已断开' } })
  }
  input.on('error', fail)
  output.on('error', fail)
  browser.on('exit', fail)
  // 管道以 NUL 分隔消息，一个数据块可能含半条或多条消息。
  output.setEncoding('utf8').on('data', (chunk) => {
    const messages = (buffer + chunk).split('\0')
    buffer = messages.pop()
    for (const message of messages) {
      const { id, method, params, ...reply } = JSON.parse(message)
      if (id) pending.get(id)?.(reply)
      if (method === 'Runtime.exceptionThrown') errors.push(params.exceptionDetails.text)
      if (method === 'Log.entryAdded' && params.entry.level === 'error') errors.push(params.entry.text)
    }
  })
  return function send(method, params = {}, sessionId) {
    return new Promise((resolve, reject) => {
      if (input.destroyed) return reject(Error('Chrome 已退出'))
      const id = ++serial
      function finish({ result, error }) {
        pending.delete(id)
        clearTimeout(timer)
        if (error) reject(Error(method + ' ' + error.message))
        else resolve(result)
      }
      const timer = setTimeout(() => finish({ error: { message: '超时' } }), 10000)
      pending.set(id, finish)
      input.write(JSON.stringify({ id, method, params, sessionId }) + '\0')
    })
  }
}

async function openPage(send, base, width, height, { hash = '', init, reducedMotion = true } = {}) {
  const mobile = width <= 740
  const { browserContextId } = await send('Target.createBrowserContext')
  const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId })
  const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true })
  const cmd = (name, params) => send(name, params, sessionId)
  for (const domain of ['Page', 'Runtime', 'Log', 'Network']) await cmd(domain + '.enable')
  await cmd('Network.setBlockedURLs', { urls: ['https://*'] })
  await cmd('Emulation.setDeviceMetricsOverride', { width, height, mobile, deviceScaleFactor: 1 })
  if (mobile) await cmd('Emulation.setTouchEmulationEnabled', { enabled: true })
  await cmd('Emulation.setEmulatedMedia', {
    features: [{ name: 'prefers-reduced-motion', value: reducedMotion ? 'reduce' : 'no-preference' }],
  })
  if (init) await cmd('Page.addScriptToEvaluateOnNewDocument', { source: '(' + init + ')()' })

  async function evaluate(fn, ...args) {
    const expression = '(' + fn + ')(...' + JSON.stringify(args) + ')'
    const reply = await cmd('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
    if (reply.exceptionDetails) throw Error(reply.exceptionDetails.exception?.description || '页面脚本出错')
    return reply.result.value
  }

  async function until(condition, ...args) {
    const end = Date.now() + 6500
    do {
      if (await evaluate(condition, ...args)) return
      await wait(40)
    } while (Date.now() < end)
    throw Error('页面未达到预期状态 ' + condition + ' ' + args.join(', '))
  }

  const visible = (selector) => until((s) => document.querySelector(s)?.offsetHeight, selector)
  const text = (selector) => evaluate((s) => document.querySelector(s)?.textContent.trim(), selector)
  const fill = (selector, value) =>
    evaluate(
      (s, v) => {
        const input = document.querySelector(s)
        input.focus()
        input.value = v
        input.dispatchEvent(new Event('input', { bubbles: true }))
        input.dispatchEvent(new Event('change', { bubbles: true }))
        input.blur()
      },
      selector,
      value,
    )

  async function touch(x, y, dx = 0) {
    const point = (x) => [{ x, y }]
    const dispatch = (type, touchPoints) => cmd('Input.dispatchTouchEvent', { type, touchPoints })
    await dispatch('touchStart', point(x))
    if (dx) {
      for (let i = 1; i <= 8; i++) await dispatch('touchMove', point(x + (dx * i) / 8))
    }
    await dispatch('touchEnd', [])
  }

  async function tap(selector) {
    await visible(selector)
    const point = await evaluate((s) => {
      const element = document.querySelector(s)
      function center() {
        const { left, top, width, height } = element.getBoundingClientRect()
        const x = left + width / 2
        const y = top + height / 2
        if (element.contains(document.elementFromPoint(x, y))) return { x, y }
      }
      const hit = center()
      if (hit) return hit
      element.scrollIntoView({ block: 'center' })
      return center()
    }, selector)
    assert.ok(point, selector + ' 被遮挡')
    if (mobile) await touch(point.x, point.y)
    else {
      for (const type of ['mousePressed', 'mouseReleased'])
        await cmd('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 })
    }
  }

  const close = () => send('Target.disposeBrowserContext', { browserContextId })
  const navigation = await cmd('Page.navigate', { url: base + hash })
  assert.ok(!navigation.errorText)
  await visible('main h1')
  const offline = (value) =>
    cmd('Network.emulateNetworkConditions', {
      offline: value,
      latency: 0,
      downloadThroughput: value ? 0 : -1,
      uploadThroughput: value ? 0 : -1,
    })
  async function reload() {
    await cmd('Network.setCacheDisabled', { cacheDisabled: true })
    await evaluate(() => document.querySelector('main').replaceChildren())
    await cmd('Page.reload')
    await visible('main h1')
  }
  return { evaluate, until, visible, text, fill, touch, tap, close, offline, reload }
}

export async function withBrowser(run) {
  const dir = await mkdtemp(join(process.cwd(), '.eat-browser-'))
  const server = app()
  const errors = []
  // 模拟部署时的路径剥离，根目录请求会失败，防止绝对资源路径混入。
  server.prependListener('request', (req) => {
    req.url = req.url.startsWith('/eat/') ? req.url.slice('/eat'.length) : '/missing'
  })
  try {
    server.listen(0, '127.0.0.1')
    await once(server, 'listening')
    const base = 'http://127.0.0.1:' + server.address().port + '/eat/'
    const browser = launch(dir)
    try {
      await once(browser, 'spawn')
    } catch (error) {
      throw Error('无法启动 Chrome。可用 CHROME_BIN 指定浏览器可执行文件。', { cause: error })
    }
    const exit = once(browser, 'exit')
    const send = connect(browser, errors)
    try {
      await run((...args) => openPage(send, base, ...args), base)
      assert.deepEqual(errors, [])
    } finally {
      if (browser.exitCode === null && browser.signalCode === null) {
        const timer = setTimeout(() => browser.kill(), 3000)
        await send('Browser.close').catch(() => browser.kill())
        await exit
        clearTimeout(timer)
      }
    }
  } finally {
    server.close()
    server.closeAllConnections()
    await rm(dir, { recursive: true, force: true, maxRetries: 4 })
  }
}
