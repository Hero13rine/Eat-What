import test from 'node:test'
import assert from 'node:assert/strict'
import { recommend, rank } from '../public/food.js'
import { samples } from '../public/legacy.js'

const day = 86400000
const now = 100 * day
const item = (id, tags = [], hall = '甲', price = null) => ({ ...samples[0], id, tags, hall, price })
const meals = [11, 12, 90].map((price, i) => ({
  time: now - (i + 3) * day,
  d: item('past' + i, ['面食'], '乙', price),
}))
const plain = item('a')
const priced = item('b', [], '甲', 14)
const nearby = item('c', [], '乙')
const noodles = item('d', ['面食'])
const menu = [plain, priced, nearby, noodles]

test('三顿后按常吃标签、餐厅和实付中位数排序，解释与分数来自同一批记录', () => {
  const { list, reasons } = recommend(menu, {}, meals, [], now)
  assert.deepEqual(list, [noodles, nearby, priced, plain])
  assert.match(reasons.get('d')[0][1], /3 顿带「面食」/)
  assert.match(reasons.get('b')[0][1], /3 笔实付/)
  assert.deepEqual(reasons.get('a'), [])
  assert.deepEqual(rank(menu, {}, meals.slice(1), [], now), menu)
  assert.deepEqual(rank(menu, {}, meals, ['a'], now), [plain, noodles, nearby, priced])
})

test('未来和满 30 天的记录不参与偏好，未填实付不计入典型花费', () => {
  for (const time of [now + 1, now - 30 * day]) {
    const history = [...meals.slice(1), { ...meals[0], time }]
    assert.deepEqual(rank(menu, {}, history, [], now), menu)
  }
  const history = [...meals.slice(1), { time: now, d: item('unknown') }]
  assert.deepEqual(rank(menu, {}, history, [], now), [noodles, nearby, plain, priced])
})

test('近期惩罚压过全部加分，乱序记录取最近一次，预算和避辣仍是硬条件', () => {
  const best = item('e', ['面食', '香辣'], '乙', 12)
  const history = [{ time: now, d: best }, ...meals, { time: now - 4 * day, d: best }]
  const filter = { preferred: ['乙'], explore: true }
  const { list, last } = recommend([best, ...menu], filter, history, ['e'], now)
  assert.equal(list.at(-1), best)
  assert.equal(last.get('e').time, now)
  assert.deepEqual(rank(list, { ...filter, mild: true, max: 14 }, history, ['e'], now), [priced])
  assert.deepEqual(rank(list, { ...filter, max: 10 }, history, ['e'], now), [])
})

test('尝鲜只调第四位，保留前三、所有候选和搜索顺序，不越过收藏或拉回吃过的菜', () => {
  const regular = ['a', 'b', 'c', 'd'].map((id) => item(id))
  const fresh = item('new', [], '丙')
  const input = [...regular, fresh]
  const filter = { preferred: ['甲'], explore: true }
  const { list, reasons } = recommend(input, filter, meals, [], now)
  assert.deepEqual(list, [...regular.slice(0, 3), fresh, regular[3]])
  assert.equal(reasons.get('new')[0][0], '换个口味')
  assert.deepEqual(rank(input, { ...filter, query: '鸡腿' }, meals, [], now), input)
  assert.deepEqual(rank(input, filter, meals, ['a', 'b', 'c', 'd'], now), input)
  const seen = [...meals, { time: now - 31 * day, d: fresh }]
  assert.deepEqual(rank(input, filter, seen, [], now), input)
})
