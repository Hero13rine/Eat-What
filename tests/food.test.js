import { samples } from '../public/legacy.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { app } from '../server.js'
import { rank, match, dish } from '../public/food.js'
const [chicken, noodles] = samples
const a = { name: '甲', max: 20, tag: '高蛋白', mild: false }
const b = { name: '乙', max: 20, tag: '面食', mild: false }
test('个人筛选同时满足预算、地点和收藏', () => {
  assert.deepEqual(rank(samples, { hall: '竹园餐厅', liked: true, max: 16 }, [], ['s0', 's1']), [
    chicken,
  ])
  assert.equal(rank(samples, { max: 8 }).length, 0)
})
test('两天内吃过的菜降权，48 小时后恢复', () => {
  const h = [{ time: 1, d: chicken }]
  assert.equal(rank(samples, {}, h, ['s0'], 0)[0], chicken)
  assert.equal(rank(samples, {}, h, ['s0'], 1)[0], noodles)
  assert.equal(rank(samples, {}, h, ['s0'], 2)[0], noodles)
  assert.equal(rank(samples, {}, h, ['s0'], 48 * 3600000 + 1)[0], chicken)
})
test('同餐厅不同窗口，满足口味之后按总价排序', () => {
  const [best] = match(samples, [a, b])
  assert.equal(best.hits, 2)
  assert.equal(best.total, 25)
  assert.deepEqual(
    best.picks.map((x) => x.d.id),
    ['s0', 's7'],
  )
  assert.ok(best.picks.every((x) => x.d.hall === best.hall))
})
test('不能静默超预算或推荐已拒绝的香辣菜', () => {
  assert.equal(match(samples, [a, { ...b, max: 1 }]).length, 0)
  assert.equal(match([noodles], [{ ...b, mild: true }]).length, 0)
  assert.equal(match([chicken], [b])[0].hits, 0)
})
test('拒绝负价格、非法标签或图片', () => {
  for (const bad of [{ price: -2 }, { tags: ['其他'] }, { pic: '0' }])
    assert.throws(() => dish({ ...chicken, ...bad }))
})
test('饭局加入、改名冲突、换餐厅、退出与访问范围', async (t) => {
  const server = app()
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => server.close())
  const base = 'http://127.0.0.1:' + server.address().port
  const post = (path, body) =>
    fetch(base + path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
  const create = await post('/api/rooms', { menu: samples })
  const path = '/api/rooms/' + (await create.json()).id
  const token = 'a'.repeat(32),
    other = 'b'.repeat(32)
  assert.equal((await post(path, { token, ...a })).status, 200)
  assert.equal((await post(path, { token: other, ...a })).status, 409)
  await post(path, { token: other, ...b })
  const resp = await (await post(path, { token, cycle: true })).json()
  assert.equal(resp.index, 1)
  assert.deepEqual(resp.people, [a, b])
  assert.deepEqual(await (await fetch(base + path)).json(), resp)
  const one = await (await post(path, { token: other, leave: true })).json()
  assert.deepEqual(one.people, [a])
  assert.equal(one.index, 0)
  assert.equal((await post(path, { token: other, cycle: true })).status, 403)
  assert.equal((await fetch(base + '/server.js')).status, 404)
  assert.deepEqual(await (await fetch(base + '/api/network')).json(), { ips: [] })
})
