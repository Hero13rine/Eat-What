// 校方指南仅录入西安电子科技大学 2026-03-17 指南中「长安校区」一节。参见 docs/catalog.md。
export const source = 'https://www.thepaper.cn/newsDetail_forward_32783420'
const halls = { ht: '海棠餐厅', dx: '丁香餐厅', zy: '竹园餐厅' }

// 同窗口的不同菜名独立收录。编号及楼层组成稳定 ID，不依赖展示顺序。
function entry(hall, floor, window, name, pic, tags, suffix = '') {
  return {
    id: ['xdu', hall, floor, window, suffix].filter(Boolean).join('-'),
    hall: halls[hall],
    stall: ['', '一楼', '二楼', '三楼'][floor] + ' ' + window + ' 号窗口',
    name,
    pic,
    tags,
    price: null,
  }
}
export const guide = [
  entry('ht', 2, 13, '兰州牛肉拉面', 14, ['面食', '高蛋白']),
  entry('dx', 2, 8, '烤肉饭', 21, ['米饭', '高蛋白']),
  entry('ht', 1, 23, '腊汁肉夹馍', 12, ['面食', '小吃']),
  entry('dx', 1, 20, '广东肠粉', 19, ['清淡', '小吃'], 'rolls'),
  entry('ht', 2, 4, '大盘鸡', 13, ['香辣', '高蛋白']),
  entry('zy', 1, 27, '母鸡汤泡饼', 23, ['面食', '清淡']),
  entry('ht', 1, 7, '川香小炒', 10, ['香辣']),
  entry('ht', 1, 19, '豆浆油条', 11, ['小吃']),
  entry('ht', 2, 19, '瓦香鸡', 15, ['高蛋白']),
  entry('dx', 1, '9-10', '快餐套餐', 16, ['米饭']),
  entry('dx', 1, 20, '广东粿条', 17, ['清淡'], 'kway'),
  entry('dx', 1, 20, '米粉', 18, ['清淡'], 'rice'),
  entry('dx', 1, '23-24', '手工拉条子', 20, ['面食']),
  entry('dx', 2, '20-21', '牛肉拉面', 14, ['面食', '高蛋白']),
  entry('dx', 2, '25-27', '烤盘饭', 22, ['米饭']),
  entry('zy', 1, '6-9', '明厨优选', 16, []),
  entry('zy', 2, 10, '石锅菜', 24, []),
  entry('zy', 2, 28, '羊杂面', 25, ['面食']),
  entry('zy', 3, 3, '牛肉拉面', 14, ['面食', '高蛋白']),
]

export const sources = {
  school: ['西电窗口指南', source],
  handbook: ['西电生存手册', 'https://survivexdu.github.io/SurviveXDU/生活篇/吃喝玩乐/'],
  review: ['西电校园介绍', 'https://jishuzhan.net/article/1859786702705397761'],
  archive: ['2022 学生记录', 'https://legacy.superbart.top/SpiritFlown.html'],
  rating: ['虎扑学生点评', 'https://m.hupu.com/score-list/common_first/19320'],
  mcd: ['麦当劳地图点位', 'https://www.openstreetmap.org/node/14171066529'],
  chop: ['正新鸡排地图点位', 'https://www.openstreetmap.org/node/14171066533'],
  burger: ['塔斯汀地图点位', 'https://www.openstreetmap.org/node/14171066537'],
}
const notes = new Map(guide.map((d) => [d.id, 'school']))

function listing(id, hall, name, stall, tags, reference = 'handbook') {
  const key = 'xdu-' + id
  notes.set(key, reference)
  return { id: key, hall, name, stall, tags, pic: -1, price: null }
}

const zy = '竹园餐厅'
const old = '老综合楼'
const modern = '新综合楼'
const unknown = '位置待核实'
export const additions = [
  listing('zy-duck', zy, '烧鸭饭', '一楼', ['米饭', '高蛋白']),
  listing('zy-saozi', zy, '臊子面', unknown, ['面食'], 'review'),
  listing('zy-noodle', zy, '西北拉面', unknown, ['面食'], 'archive'),
  listing('zy-beef', zy, '牛肉饭', unknown, ['米饭', '高蛋白'], 'archive'),
  listing('zy-hotpot', zy, '火锅粉', unknown, ['香辣'], 'archive'),
  listing('zy-burger', zy, '炸鸡汉堡', unknown, ['小吃'], 'archive'),
  listing('zy-bun', zy, '汁音生煎', unknown, ['面食', '小吃'], 'archive'),
  listing('old-ribs', old, '排骨饭', '二楼', ['米饭', '高蛋白']),
  listing('old-fish', old, '渔粉', '一楼', []),
  listing('old-shaanxi', old, '老陕', '一楼', []),
  listing('old-dongbei', old, '东北菜', '一楼', []),
  listing('old-chicken', old, '杨铭宇黄焖鸡', '二楼', ['高蛋白'], 'rating'),
  listing('new-jiangnan', modern, '多味居江南味道', unknown, []),
  listing('new-lamb', modern, '羊肉面', unknown, ['面食', '高蛋白']),
  listing('new-dock', modern, '小码头', unknown, []),
  listing('new-bowls', modern, '小碗菜', unknown, []),
  listing('new-duck', modern, '韩式炸鸭腿', unknown, ['高蛋白']),
  listing('new-mcd', modern, '麦当劳', unknown, [], 'mcd'),
  listing('new-chop', modern, '正新鸡排', unknown, ['小吃'], 'chop'),
  listing('new-burger', modern, '塔斯汀', unknown, [], 'burger'),
]
export const catalog = [...guide, ...additions]
export const isBuiltin = (d) => notes.has(d.id)

export function attribution(d) {
  const original = catalog.find((item) => item.id === d.id)
  if (!original || ['name', 'hall', 'stall'].some((key) => original[key] !== d[key])) return null
  return notes.get(d.id)
}
