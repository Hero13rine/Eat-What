import assert from 'node:assert/strict'
import test from 'node:test'
import { guide } from '../public/catalog.js'
import { exportItems, compareMenus, mergeMenu } from '../public/menu-merge.js'

const [a, b, c] = guide
const menu = [a, { ...b, price: 11.5 }]
const guest = [
  { ...a, price: 9.9, tags: ['小吃'], pic: 2 },
  { ...b, price: 12 },
  { ...c, id: a.id, extra: '忽略', price: 15 },
]
const uid = () => 'fresh-id'

test('同餐厅同窗口同名才比价，外部 ID、图片与额外字段不进入本地', () => {
  const { changes, ambiguous } = compareMenus(menu, guest)
  assert.deepEqual(changes.map((x) => x.kind), ['fill', 'replace', 'add'])
  assert.equal(ambiguous, 0)
  const result = mergeMenu(menu, changes, [0, 2], uid)
  assert.equal(result.added, 1)
  assert.equal(result.priced, 1)
  const [added, filled, existing] = result.menu
  assert.deepEqual(added, { ...c, id: uid(), pic: -1, price: 15 })
  assert.deepEqual(filled, { ...a, price: 9.9 })
  assert.equal(existing, menu[1])
  assert.equal(menu[0].price, null)
  assert.equal(menu[1].price, 11.5)
  assert.deepEqual(compareMenus(result.menu, guest).changes.map((x) => x.kind), ['replace'])
})

test('全半角与大小写可统一，楼层、窗口或菜名不同不能混入同一条', () => {
  const local = [{ ...a, name: 'A 套餐', stall: '２号' }]
  const changed = { ...a, name: 'ａ   套餐', stall: '2号', price: 15 }
  const { changes } = compareMenus(local, [
    changed,
    { ...changed, hall: '新综合楼' },
    { ...changed, stall: '3号' },
    { ...changed, name: 'B 套餐' },
  ])
  assert.deepEqual(changes.map((x) => x.kind), ['fill', 'add', 'add', 'add'])
})

test('已有价格只按明确选择更新，空价不清空本地，重复导入无新变化', () => {
  const { changes } = compareMenus(menu, guest)
  const result = mergeMenu(menu, changes, [0, 1, 2], uid)
  assert.equal(result.menu[2].price, 12)
  assert.equal(compareMenus(result.menu, guest).changes.length, 0)
  assert.equal(compareMenus(menu, [b]).changes.length, 0)
  assert.throws(() => mergeMenu(menu, changes, [], uid), /勾选/)
  assert.throws(() => mergeMenu(menu, changes, [0, 0], uid), /重复/)
  assert.throws(() => mergeMenu(menu, changes, [3], uid), /选择/)
  assert.throws(() => mergeMenu(menu, changes, [2], () => a.id), /变化/)
  assert.throws(() => mergeMenu([{ ...a, price: 6 }], changes, [0], uid), /变化/)
})

test('本机重名或来源有相互矛盾的价格时跳过，不按顺序猜测', () => {
  const priced = { ...a, price: 10 }
  const duplicate = { ...a, id: 'other' }
  assert.equal(compareMenus([a, duplicate], [priced]).ambiguous, 1)
  const result = compareMenus([a], [priced, { ...a, price: 11 }, priced])
  assert.equal(result.ambiguous, 1)
  assert.equal(result.changes.length, 0)
  assert.deepEqual(compareMenus([a], [a, priced, priced]), compareMenus([a], [priced]))
})

test('菜单导出只含五个公开字段，输入异常和超出限制时整批拒绝', () => {
  const raw = exportItems(guest)
  assert.deepEqual(Object.keys(raw[2]).sort(), ['hall', 'name', 'price', 'stall', 'tags'])
  assert.equal(compareMenus(menu, raw).changes.length, 3)
  for (const value of [null, [], [a, {}], [{ ...a, price: -1 }], Array(301).fill(a)]) {
    assert.throws(() => compareMenus(menu, value))
  }
})
