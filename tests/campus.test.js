import assert from 'node:assert/strict'
import test from 'node:test'
import { catalog, additions, attribution, sources, guide } from '../public/catalog.js'
import { usual, nearest, places, project } from '../public/places.js'
import { dish, rank, match } from '../public/food.js'
import { upgrade } from '../public/store.js'

test('新增 20 项逐条有出处，改名后不再标原始出处', () => {
  assert.equal(catalog.length, 39)
  assert.equal(new Set(catalog.map((d) => d.id)).size, 39)
  assert.deepEqual(usual.map((hall) => catalog.filter((d) => d.hall === hall).length), [12, 5, 8])
  for (const d of additions) {
    assert.deepEqual(dish(d), d)
    assert.equal(d.price, null)
    assert.ok(sources[attribution(d)][1].startsWith('https://'))
    assert.equal(attribution({ ...d, name: '已改名' }), null)
  }
})

test('增量补菜不恢复删除项、不覆盖改价、不重复添加、尊重清空', () => {
  const menu = [{ ...guide[0], price: 12 }, { ...additions[0], id: 'mine', price: 9 }]
  const old = { menu, likes: ['mine'], history: [{ d: menu[0] }] }
  const next = upgrade(old)
  assert.equal(next.menu.length, 21)
  assert.deepEqual(next.menu.slice(0, 2), menu)
  assert.deepEqual(next.likes, old.likes)
  assert.deepEqual(next.history, old.history)
  assert.deepEqual(upgrade(next), next)
  assert.deepEqual(upgrade({ ...old, menu: [] }).menu, [])
  assert.equal(old.menu.length, 2)
})

test('常去地点软排序，收藏和近期优先级更高，不放宽预算', () => {
  const [other] = guide
  const [local] = additions
  const pair = [other, local]
  const filter = { preferred: usual }
  assert.equal(rank(pair, filter)[0], local)
  assert.equal(rank(pair, filter, [], [other.id])[0], other)
  assert.equal(rank(pair, filter, [{ d: local, time: 1 }], [], 2)[0], other)
  assert.deepEqual(rank(pair, { ...filter, max: 10 }), [])
  assert.equal(rank(pair, { ...filter, hall: other.hall })[0], other)
})

test('五个楼中心可区分，拒绝低精度或远离校园的坐标', () => {
  for (const { lat, lon, hall } of places) {
    const point = { latitude: lat, longitude: lon, accuracy: 12 }
    assert.deepEqual(nearest(point)[0], { hall, meters: 0 })
    assert.throws(() => nearest({ ...point, accuracy: 300 }), /精度/)
    assert.throws(() => nearest({ ...point, latitude: 0 }), /较远/)
  }
})

test('饭局同分时常去餐厅在前，不越过成员偏好、预算或低价方案', () => {
  const member = { tag: '', mild: false, max: null }
  const menu = rank([guide[0], additions[0]], { preferred: usual })
  assert.equal(match(menu, [member])[0].hall, '竹园餐厅')
  assert.equal(match(menu, [{ ...member, tag: '面食' }])[0].hall, '海棠餐厅')
  assert.deepEqual(match(menu, [{ ...member, max: 10 }]), [])
  const priced = menu.map((d, i) => ({ ...d, price: 12 - i }))
  assert.equal(match(priced, [member])[0].hall, '海棠餐厅')
})

test('五个餐厅的投影中心与手绘底图相合，东北方向映射正确', () => {
  const expected = {
    竹园: [836, 525],
    老综: [779, 436],
    新综: [690, 388],
    海棠: [520, 240],
    丁香: [144, 822],
  }
  for (const { lat, lon, label } of places) {
    assert.deepEqual(project(lat, lon).map(Math.round), expected[label])
  }
  assert.deepEqual(project(34.1303084, 108.8327917).map(Math.round), [783, 322])
  assert.deepEqual(project(34.13365, 108.823), [0, 0])
})
