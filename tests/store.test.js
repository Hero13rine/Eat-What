import assert from 'node:assert/strict'
import test from 'node:test'
import { openProfile } from '../public/store.js'
import { guide } from '../public/catalog.js'

function memory() {
  const values = new Map()
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  }
}

test('迁移只在首次保存后写入新键，旧菜单、收藏和带价格的历史快照均保留', () => {
  const storage = memory()
  const item = { ...guide[0], price: 15.35 }
  const record = { id: 'log-1', d: item, time: 12345 }
  const old = JSON.stringify({ menu: [item], campus: '校区', likes: [item.id], history: [record] })
  storage.setItem('eat-what:v2', old)
  const { data, save } = openProfile(() => storage)
  assert.equal(storage.getItem('eat-what:v4'), null)
  assert.equal(data.menu.length, 21)
  assert.equal(data.menu[0].price, 15.35)
  save({ menu: [{ ...item, price: 8.5 }] })
  assert.equal(storage.getItem('eat-what:v2'), old)
  const current = openProfile(() => storage).data
  assert.equal(current.menu[0].price, 8.5)
  assert.deepEqual(current.history, [record])
  assert.deepEqual(current.likes, [item.id])
})

test('两个标签页依次写入时，过时快照不能覆盖先保存的数据', () => {
  const storage = memory()
  const a = openProfile(() => storage)
  const b = openProfile(() => storage)
  a.save({ likes: [a.data.menu[0].id] })
  assert.throws(() => b.save({ menu: [] }), /刷新/)
  assert.deepEqual(openProfile(() => storage).data, a.data)
  assert.equal(b.data.menu.length, 39)
})

test('超出额度后页面状态不变，重试只写入一次', () => {
  const storage = memory()
  const { data, save } = openProfile(() => storage)
  const original = storage.setItem
  storage.setItem = () => {
    throw Error('QuotaExceededError')
  }
  const next = { menu: [], likes: [], history: [] }
  assert.throws(() => save(next), /保存失败/)
  assert.equal(data.menu.length, 39)
  storage.setItem = original
  save(next)
  assert.equal(openProfile(() => storage).data.menu.length, 0)
})

test('无法读取或记录损坏时展示只读食库，不覆盖原始数据', () => {
  const blocked = openProfile(() => {
    throw Error('SecurityError')
  })
  assert.equal(blocked.data.menu.length, 39)
  assert.throws(() => blocked.save({ menu: [] }), /无法读取/)
  const storage = memory()
  for (const raw of ['{', '{}', '', '{"menu":null}']) {
    storage.setItem('eat-what:v4', raw)
    const profile = openProfile(() => storage)
    assert.ok(profile.warning)
    assert.throws(() => profile.save({ menu: [] }))
    assert.equal(storage.getItem('eat-what:v4'), raw)
  }
})

test('异常日期或重复编号不能导致记录页面崩溃或误删多条，原快照保留', () => {
  const storage = memory()
  const data = openProfile(() => storage).data
  const record = { id: 'r1', time: 1000, d: guide[0] }
  for (const history of [[{ ...record, time: 1e45 }], [record, { ...record, time: 2000 }]]) {
    const raw = JSON.stringify({ ...data, history })
    storage.setItem('eat-what:v4', raw)
    const profile = openProfile(() => storage)
    assert.ok(profile.warning)
    assert.deepEqual(profile.data.history, [])
    assert.throws(() => profile.save({ history: [] }))
    assert.equal(storage.getItem('eat-what:v4'), raw)
  }
})

test('只给新用户加载公开食库，异常或重复数据回退，不能恢复本机主动删除的菜', async () => {
  const { publicMenu } = await import('../public/store.js')
  const { catalog } = await import('../public/catalog.js')
  const menu = [{ ...guide[0], price: 12 }]
  const read = (items) => publicMenu(async () => Response.json(items))
  assert.deepEqual(await read(menu), menu)
  for (const invalid of [[], [...menu, ...menu], [{}]]) assert.deepEqual(await read(invalid), catalog)
  assert.deepEqual(await publicMenu(async () => Promise.reject(Error('断网'))), catalog)
  const storage = memory()
  const fresh = openProfile(() => storage, menu)
  assert.deepEqual(fresh.data.menu, menu)
  fresh.save({ menu: [] })
  assert.deepEqual(openProfile(() => storage, menu).data.menu, [])
})

test('旧快照可补存便签，损坏的偏好只读回退且不覆盖原始内容', () => {
  const storage = memory()
  const { data, save } = openProfile(() => storage)
  const item = { id: data.menu[0].id, note: '少油', blocked: true }
  save({ reminders: [item] })
  assert.deepEqual(openProfile(() => storage).data.reminders, [item])
  for (const reminders of [{}, [null], [{ ...item, blocked: 'false' }], [{ ...item, note: 1 }]]) {
    const raw = JSON.stringify({ ...data, reminders })
    storage.setItem('eat-what:v4', raw)
    const profile = openProfile(() => storage)
    assert.ok(profile.warning)
    assert.throws(() => profile.save({ reminders: [] }), /无法读取/)
    assert.equal(storage.getItem('eat-what:v4'), raw)
  }
})
