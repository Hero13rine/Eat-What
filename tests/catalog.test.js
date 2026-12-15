import assert from 'node:assert/strict'
import test from 'node:test'
import { access } from 'node:fs/promises'
import { catalog } from '../public/catalog.js'
import { samples } from '../public/legacy.js'
import { migrate } from '../public/store.js'
import { rank, dish, match } from '../public/food.js'
import { createRooms } from '../server/rooms.js'

test('指南的 17 组窗口映射到 19 项，校区、图片、标识及菜单结构一致', async () => {
  assert.equal(catalog.length, 19)
  assert.equal(new Set(catalog.map((d) => d.id)).size, 19)
  assert.equal(new Set(catalog.map((d) => d.hall + d.stall)).size, 17)
  assert.deepEqual([...new Set(catalog.map((d) => d.hall))].sort(), ['丁香餐厅', '海棠餐厅', '竹园餐厅'])
  for (const item of catalog) {
    assert.deepEqual(dish(item), item)
    assert.equal(item.price, null)
    await access(new URL('../public/images/' + item.pic + '.webp', import.meta.url))
  }
})

test('不在预算内混入未知价格，缺价时也不显示零元总价', () => {
  const person = { max: null, tag: '面食', mild: false }
  assert.equal(match(catalog, [person])[0].total, null)
  assert.deepEqual(match(catalog, [{ ...person, max: 12 }]), [])
  assert.deepEqual(rank(catalog, { max: 12 }), [])
  const priced = { ...catalog[0], price: 12 }
  assert.equal(match([priced, ...catalog], [{ ...person, max: 12 }])[0].total, 12)
  assert.throws(() => dish({ ...priced, price: 12.345 }))
})

test('保留收藏、编辑过的示例和历史记录，原数据不变', () => {
  const old = { menu: structuredClone(samples), likes: ['s0'], history: [{ d: samples[2] }] }
  old.menu[1].price = 23
  const data = migrate(old)
  assert.equal(data.menu.length, catalog.length + 2)
  assert.equal(data.menu[1].price, 23)
  assert.equal(data.menu[0].id, 's0')
  assert.deepEqual(data.history, old.history)
  assert.equal(old.menu.length, 10)
})
test('房间独立、两小时过期、不泄露成员令牌', () => {
  let time = 0
  const handle = createRooms(() => time)
  const { id } = handle(null, { menu: catalog })
  const token = '1'.repeat(32)
  const room = handle(id, { token, name: '小李', max: null, tag: '', mild: true })
  assert.equal(JSON.stringify(room).includes(token), false)
  assert.equal(handle(null, { menu: catalog }).people.length, 0)
  time = 2 * 3600000
  assert.throws(() => handle(id), { status: 404 })
})
