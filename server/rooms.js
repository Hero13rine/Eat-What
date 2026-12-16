import { tally } from '../public/votes.js'
import { randomBytes } from 'node:crypto'
import { cleanText, dish, amount, traits, match } from '../public/food.js'

export class RequestError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

function update(room, body) {
  const { token, tag, max, mild } = body
  if (typeof token !== 'string' || !/^[a-f0-9]{32}$/.test(token))
    throw new RequestError(400, '成员标识无效')
  const member = room.people.get(token)
  if (Object.hasOwn(body, 'vote')) {
    if (!member) throw new RequestError(403, '请先加入选餐')
    if (room.people.size < 2) throw new RequestError(409, '等朋友加入后再投票')
    const options = match(room.menu, [...room.people.values()])
    if (body.vote === null) delete member.vote
    else if (options.some(({ hall }) => hall === body.vote)) member.vote = body.vote
    else throw new RequestError(409, '这家餐厅已不符合大家的条件，请重新选择')
  } else if (body.cycle) {
    if (!room.people.has(token)) throw new RequestError(403, '请先加入选餐')
    const people = [...room.people.values()]
    const options = match(room.menu, people)
    if (tally(people, options).winner) throw new RequestError(409, '投票已过半，可先改投或撤回')
    room.index = (room.index + 1) % (options.length || 1)
  } else if (body.leave) {
    if (!room.people.delete(token)) throw new RequestError(403, '请先加入选餐')
    room.index = 0
  } else {
    const name = cleanText(body.name, 12)
    if (
      !name ||
      !amount(max) ||
      !(tag === '' || traits.includes(tag)) ||
      typeof mild !== 'boolean' ||
      (mild && tag === '香辣')
    )
      throw new RequestError(400, '请检查昵称、预算与偏好')
    if (room.people.size >= 20 && !room.people.has(token)) throw new RequestError(409, '饭局已满 20 人')
    if ([...room.people].some(([t, p]) => t !== token && p.name === name))
      throw new RequestError(409, '这个昵称有人用了，换一个吧')
    room.people.set(token, { ...member, name, max, tag, mild })
    room.index = 0
  }
  // 新成员或条件变化可能让旧选项失效，不把这些票转给其他餐厅。
  const people = [...room.people.values()]
  const options = match(room.menu, people)
  const { counts, winner } = tally(people, options)
  for (const person of people) {
    if (people.length < 2 || !counts.has(person.vote)) delete person.vote
  }
  if (winner) room.index = options.findIndex(({ hall }) => hall === winner)
  room.version++
}

export function createRooms(now = Date.now) {
  const rooms = new Map()
  function purge() {
    const time = now()
    for (const [id, room] of rooms) if (room.expires <= time) rooms.delete(id)
  }
  return function request(id, body) {
    purge()
    if (!id) {
      if (rooms.size >= 100) throw new RequestError(503, '饭局太多，请稍后再试')
      if (!Array.isArray(body?.menu) || !body.menu.length || body.menu.length > 300)
        throw new RequestError(400, '请选择 1 到 300 道菜')
      id = randomBytes(16).toString('hex')
      const room = { id, index: 0, version: 0, people: new Map(), expires: now() + 7200000 }
      try {
        room.menu = body.menu.map(dish)
      } catch {
        throw new RequestError(400, '菜单格式无效')
      }
      rooms.set(id, room)
    } else {
      if (!rooms.has(id)) throw new RequestError(404, '饭局已结束、已过期或服务已重启')
      if (body) update(rooms.get(id), body)
    }
    const room = rooms.get(id)
    return { ...room, people: [...room.people.values()].map((p) => ({ ...p })) }
  }
}
