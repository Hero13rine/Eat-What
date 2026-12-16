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

test('手机连写餐厅简称、楼层和菜名，顺序和全半角不影响结果', () => {
  const names = (query) => rank(catalog, { query }).map((d) => d.name)
  assert.deepEqual(names('老综排骨'), ['排骨饭'])
  assert.deepEqual(names('排骨老综合楼２层'), ['排骨饭'])
  assert.deepEqual(names('竹园3楼牛肉拉面'), ['牛肉拉面'])
  assert.deepEqual(names('竹园食堂2F 28号'), ['羊杂面'])
  assert.deepEqual(names('竹园食堂2F28号'), ['羊杂面'])
  const upstairs = { ...beef, stall: '12楼 13号' }
  assert.deepEqual(rank([upstairs], { query: '2楼' }), [])
  assert.deepEqual(rank([upstairs], { query: '12楼' }), [upstairs])
  assert.deepEqual(names('海棠餐厅二楼１３号窗口'), ['兰州牛肉拉面'])
  assert.deepEqual(names('竹园二楼牛肉拉面'), [])
  assert.deepEqual(names('老综新综'), [])
})

test('查窗口号不会匹配尾号，范围窗口包含两端及中间号', () => {
  const hits = (query) => rank(catalog, { query })
  assert.deepEqual(hits('3号').map((d) => d.stall), ['三楼 3 号窗口'])
  assert.deepEqual(hits('13 号'), [beef])
  assert.deepEqual(hits('海棠一楼3号'), [])
  for (const number of [6, 7, 8, 9]) {
    assert.deepEqual(hits('竹园' + number + '号').map((d) => d.name), ['明厨优选'])
  }
  assert.deepEqual(hits('竹园10号').map((d) => d.name), ['石锅菜'])
  assert.deepEqual(hits('丁香 一楼 9号').map((d) => d.name), ['快餐套餐'])
  assert.deepEqual(hits('丁香一楼20号窗口').map((d) => d.name), ['广东肠粉', '广东粿条', '米粉'])
  assert.deepEqual(hits('丁香二楼20号窗口').map((d) => d.name), ['牛肉拉面'])
  assert.deepEqual(hits('丁香二楼19号'), [])
})

test('连写搜索可以与预算、收藏、地点和避辣叠加，未知价仍然排除', () => {
  const price = { ...spicy, price: 11 }
  const filter = { query: '海棠2楼4号大盘鸡', liked: true, max: 11 }
  assert.deepEqual(rank([price], filter, [], [price.id]), [price])
  assert.deepEqual(rank([spicy], filter, [], [price.id]), [])
  assert.deepEqual(rank([price], { ...filter, mild: true }, [], [price.id]), [])
  assert.deepEqual(rank([price], { ...filter, hall: '竹园餐厅' }, [], [price.id]), [])
})
