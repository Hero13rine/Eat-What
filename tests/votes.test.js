import test from 'node:test'
import assert from 'node:assert/strict'
import { createRooms } from '../server/rooms.js'
import { match } from '../public/food.js'
import { tally } from '../public/votes.js'

const a = 'a'.repeat(32)
const b = 'b'.repeat(32)
const c = 'c'.repeat(32)
const person = { name: '小米', tag: '', mild: false, max: null }
const menu = [
  { id: 'one', hall: '竹园', name: '牛肉面', stall: '二楼', price: 10, tags: ['面食'], pic: -1 },
  { id: 'two', hall: '老综', name: '辣子鸡', stall: '一楼', price: 15, tags: ['香辣'], pic: -1 },
  { id: 'three', hall: '新综', name: '米饭', stall: '一楼', price: null, tags: [], pic: -1 },
]

function setup() {
  const handle = createRooms()
  const { id } = handle(null, { menu })
  const send = (token, body) => handle(id, { token, ...body })
  send(a, person)
  return send
}

test('两人分票不锁定，改投过半自动切换，重复投票不叠加，撤回后允许换餐厅', () => {
  const send = setup()
  assert.throws(() => send(a, { vote: '竹园' }), { status: 409 })
  send(b, { ...person, name: '小面' })
  assert.throws(() => send(c, { vote: '竹园' }), { status: 403 })
  send(a, { vote: '老综' })
  send(a, { vote: '老综' })
  const split = send(b, { vote: '竹园' })
  const options = match(menu, split.people)
  assert.equal(tally(split.people, options).winner, undefined)
  const result = send(b, { vote: '老综' })
  assert.equal(options[result.index].hall, '老综')
  assert.equal(tally(result.people, options).voted, 2)
  assert.ok(!JSON.stringify(result).includes(a))
  assert.throws(() => send(a, { cycle: true }), { status: 409 })
  send(a, { vote: null })
  assert.notEqual(send(b, { cycle: true }).index, result.index)
})

test('按全体人数计算过半，加入、退出和修改偏好会重新检查每一票', () => {
  const send = setup()
  send(b, { ...person, name: '小面' })
  send(c, { ...person, name: '小麦' })
  send(a, { vote: '老综' })
  const majority = send(b, { vote: '老综' })
  assert.equal(majority.index, 1)
  const limited = send(c, { ...person, name: '小麦', mild: true, max: 10 })
  assert.ok(limited.people.every((p) => !p.vote))
  for (const vote of ['老综', '新综', '未知', {}, 1]) {
    assert.throws(() => send(a, { vote }), { status: 409 })
  }
  send(c, { leave: true })
  send(a, { vote: '竹园' })
  const solo = send(b, { leave: true })
  assert.deepEqual(solo.people, [person])
})
