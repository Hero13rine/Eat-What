import test from 'node:test'
import assert from 'node:assert/strict'
import { monthOf, monthReport } from '../public/month.js'

test('月历按本地日期分组，跨年、闰日、同日多餐和未记金额', () => {
  const meal = (month, day, price, name = '米饭') => ({
    time: new Date(2024, month, day).getTime(),
    d: { hall: '竹园', name, price },
  })
  const records = [
    meal(-1, 31, 12),
    meal(1, 1, null),
    meal(1, 29, 10.01),
    meal(1, 29, 0.09, '面'),
    meal(2, 1, 50),
  ]
  const feb = monthOf(records[1].time)
  const report = monthReport(records, feb)
  assert.equal(report.offset, 3)
  assert.equal(report.days.length, 29)
  assert.equal(report.days[28], 2)
  assert.deepEqual(report.lines, [
    '记录了 2 天，共 3 顿',
    '已记实付 ¥10.10 · 1 顿待补',
    '常去餐厅 · 竹园',
    '常吃菜品 · 米饭',
  ])
  assert.equal(monthReport(records, feb - 1), null)
  assert.equal(monthReport(records, feb - 2).label, '2023 年 12 月')
  assert.match(monthReport([records[1]], feb).lines[1], /还没填过金额/)
})
