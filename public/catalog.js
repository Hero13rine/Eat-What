// 仅录入西安电子科技大学 2026-03-17 指南中「长安校区」一节。参见 docs/catalog.md。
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
export const catalog = [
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
export const isBuiltin = (d) => catalog.some((item) => item.id === d.id)
