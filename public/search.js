import { places } from './places.js'

const normalize = (text) => text.normalize('NFKC').toLowerCase()
const floors = '〇一二三四五六七八九十'
const floor = /(\d+|[一二三四五六七八九十])(?:楼|层|f(?![a-z]))/g
const floorNumber = /^\d+楼$/
const windowNumber = /^(\d+)(?:号(?:窗口|档口)?|窗口|档口)$/
const windowRange = /(\d+)(?:[-–—~至到](\d+))?(?:号|窗口|档口)/g
const campuses = new Map()
for (const { hall, label } of places) {
  campuses.set(hall, label)
  if (hall.endsWith('餐厅')) campuses.set(label + '食堂', label)
  campuses.set(label, label)
}

// 结构词只取自代码内的餐厅表和固定格式。用户输入只做文本匹配。
const markers = new RegExp(
  '(' + [...campuses.keys()].join('|') + '|\\d+楼|\\d+(?:号(?:窗口|档口)?|窗口|档口))',
  'g',
)

function normalizeFloor(text) {
  return text.replace(floor, (_, n) => (floors.includes(n) ? floors.indexOf(n) : Number(n)) + '楼')
}

function includesWindow(stall, n) {
  for (const [, start, end] of stall.matchAll(windowRange)) {
    if (Number(start) <= n && n <= Number(end ?? start)) return true
  }
  return false
}

function token(word) {
  const number = word.match(windowNumber)
  if (number) return ({ stall }) => includesWindow(stall, Number(number[1]))
  if (floorNumber.test(word))
    return ({ fields }) => fields.some((field) => field.match(/\d+楼/g)?.includes(word))
  const label = campuses.get(word)
  return ({ fields, hall }) =>
    (label && hall.includes(label)) || fields.some((field) => field.includes(word))
}

export function searchQuery(query = '') {
  const words = normalizeFloor(normalize(query).replace(/(\d)\s+(?=号|窗口|楼|层)/g, '$1'))
    .split(/[\s,、]+/)
    .flatMap((word) => word.split(markers))
    .filter(Boolean)
    .map(token)
  if (!words.length) return () => true
  return (d) => {
    const fields = [d.name, d.hall, d.stall, ...d.tags].map((value) =>
      normalizeFloor(normalize(value).replace(/\s/g, '')),
    )
    const entry = { fields, hall: fields[1], stall: fields[2] }
    return words.every((matches) => matches(entry))
  }
}
