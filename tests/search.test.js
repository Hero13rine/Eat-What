import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog } from '../public/catalog.js'
import { alternatives, rank } from '../public/food.js'

const [beef, rice, bun, rolls, spicy] = catalog

test('关键词跨菜名、餐厅、窗口和标签，顺序不限且必须全中', () => {
  assert.equal(rank(catalog, { query: ' 面　牛肉  ' }).length, 3)
  assert.deepEqual(rank(catalog, { query: '高蛋白，１３号 海棠 牛肉' }), [beef])
  assert.deepEqual(rank(catalog, { query: '竹园 牛肉 二楼' }), [])
  assert.equal(rank([{ ...rice, name: 'BBQ 烤肉饭' }], { query: 'ｂbQ' }).length, 1)
  assert.deepEqual(rank(catalog, { query: '  ' }), catalog)
})

test('关键词、预算、收藏、地点和避开香辣同时生效，不把未知价算作免费', () => {
  const known = { ...beef, price: 12 }
  const filter = { query: '高蛋白', hall: beef.hall, max: 12, liked: true, mild: true }
  const likes = [beef.id, spicy.id, rice.id]
  const menu = [known, { ...spicy, price: 10 }, { ...rice, price: 9 }]
  assert.deepEqual(rank(menu, filter, [], likes), [known])
  assert.deepEqual(rank(menu, filter), [])
  assert.deepEqual(rank(catalog, filter, [], likes), [])
  assert.deepEqual(rank(menu, { ...filter, max: 11.99 }, [], likes), [])
})

test('按天轮换只改变同分组，收藏在前，最近吃过排后', () => {
  const menu = [beef, rice, bun, rolls, spicy]
  const today = new Date(2026, 10, 1, 12).getTime()
  const history = [{ time: today, d: beef }]
  const pick = (day) => rank(menu, { daily: true }, history, [rice.id, beef.id], day)
  const first = pick(today)
  assert.deepEqual(pick(today + 1000), first)
  const tomorrow = pick(today + 86400000)
  assert.notEqual(first[1], tomorrow[1])
  for (const list of [first, tomorrow]) {
    assert.equal(list[0], rice)
    assert.equal(list.at(-1), beef)
    assert.deepEqual(new Set(list), new Set(menu))
  }
  assert.deepEqual(rank([], { daily: true }), [])
})

test('候选卡优先展示不同菜，同一道菜仍能找到其他窗口', () => {
  const noodles = rank(catalog, { query: '牛肉 面' })
  assert.deepEqual(alternatives(noodles, beef), noodles.slice(1))
  assert.deepEqual(alternatives([...noodles, rice, bun, rolls, spicy], beef), [rice, bun, rolls, spicy])
  assert.deepEqual(alternatives([beef], beef), [])
  assert.deepEqual(alternatives([beef, rice, bun], beef, 1), [bun, rice])
})
