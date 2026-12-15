import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, additions } from '../public/catalog.js'
import { rank } from '../public/food.js'
import { readFilter, budgetStats, fillPrices, spending, correctPayment } from '../public/prices.js'

test('筛选预览与实际推荐同一预算口径，保留搜索、餐厅和避辣', () => {
  const filter = readFilter(
    { query: '老综', tag: '香辣' },
    { hall: '老综合楼', mild: 'on', max: '12.50' },
  )
  const other = rank(catalog, { ...filter, max: null })
  assert.equal(other.length, 5)
  assert.equal(filter.tag, '')
  assert.equal(filter.query, '老综')
  assert.equal(filter.mild, true)
  assert.deepEqual(budgetStats(other, filter.max), { unknown: 5, eligible: 0, over: 0 })
  const entries = [[other[0].id, '12.50'], [other[1].id, '12.51'], [other[2].id, '']]
  const { menu, count } = fillPrices(catalog, entries)
  assert.equal(count, 2)
  const list = rank(menu, { ...filter, max: null })
  assert.deepEqual(budgetStats(list, filter.max), { unknown: 3, eligible: 1, over: 1 })
  assert.deepEqual(budgetStats(list, null), { unknown: 3, eligible: 5, over: 0 })
  assert.deepEqual(rank(menu, filter).map((d) => d.id), [other[0].id])
  assert.ok(catalog.every((d) => d.price === null))
})

test('批量补价拒绝无效价格、重复 ID、已标价项或不存在的条目，整批不修改', () => {
  const [a, b] = additions
  const menu = [a, { ...b, price: 15 }]
  for (const input of ['-0.01', '0', '0.001', '1.119', '999.01', 'Infinity', '', '十二']) {
    assert.throws(() => fillPrices(menu, [[a.id, input]]))
  }
  for (const key of [a.id, b.id, '不存在']) {
    assert.throws(() => fillPrices(menu, [[a.id, '12'], [key, '9']]))
  }
  assert.equal(fillPrices(menu, [[a.id, '0.01']]).menu[0].price, 0.01)
  assert.equal(fillPrices(menu, [[a.id, '999']]).menu[0].price, 999)
  assert.equal(menu[0].price, null)
  assert.equal(menu[1].price, 15)
})

test('不限预算与单独的收藏、口味条件互不影响，非法预算不静默放宽', () => {
  const filter = readFilter({ tag: '面食', query: '面' }, { max: '', liked: 'on' })
  assert.equal(filter.tag, '面食')
  assert.equal(filter.liked, true)
  assert.equal(filter.max, null)
  assert.throws(() => readFilter({}, { max: '12.345' }))
  assert.throws(() => readFilter({}, { max: '0' }))
})

test('累计实付按分相加，未填金额不当作免费', () => {
  const records = [null, 0.1, 0.2].map((price) => ({ d: { price } }))
  assert.deepEqual(spending(records.slice(0, 1)), { known: 0, missing: 1, total: null })
  assert.deepEqual(spending(records), { known: 2, missing: 1, total: 0.3 })
})

test('补记或清空某一顿的实付不更改食库与其他历史项', () => {
  const dish = { ...catalog[1], price: 11 }
  const original = [{ id: 'a', d: dish, time: 1 }, { id: 'b', d: dish, time: 2 }]
  const edited = correctPayment(original, 'a', '10.5')
  assert.equal(edited[0].time, 1)
  assert.equal(edited[0].d.price, 10.5)
  assert.equal(original[0].d.price, 11)
  assert.equal(edited[1].d.price, 11)
  assert.equal(dish.price, 11)
  assert.equal(correctPayment(edited, 'a', '')[0].d.price, null)
  assert.throws(() => correctPayment(edited, 'a', '-1'))
  assert.throws(() => correctPayment(edited, 'none', '12'))
})
