import test from 'node:test'
import assert from 'node:assert/strict'
import { catalog, attribution } from '../public/catalog.js'
import { places } from '../public/places.js'
import { traits } from '../public/food.js'

const skip = Number(process.versions.node.split('.')[0]) < 24 && 'SQLite 原型使用 Node 24+'
function check(name, verify) {
  test(name, { skip }, async () => {
    const { build } = await import('../db/build.js')
    const db = build()
    try {
      verify(db)
    } finally {
      db.close()
    }
  })
}

check('SQLite 菜单逐项对应内置数据，初始报价为空，外键完整', (db) => {
  assert.equal(db.prepare('SELECT count(*) AS n FROM hall').get().n, places.length)
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(), [])
  const rows = db.prepare('SELECT * FROM public_menu').all()
  assert.equal(rows.length, catalog.length)
  const tags = db.prepare('SELECT tag FROM offering_tag WHERE offering_id = ?')
  for (const d of catalog) {
    const { hall, name, stall, picture, source_id, fen, status } = rows.find((row) => row.id === d.id)
    assert.deepEqual(
      [hall, name, stall, picture, source_id, fen],
      [d.hall, d.name, d.stall, d.pic, attribution(d), null],
    )
    assert.equal(status, source_id === 'school' ? 'guide' : 'unconfirmed')
    assert.deepEqual(tags.all(d.id).map((t) => t.tag).sort(), [...d.tags].sort())
  }
})

const id = catalog[0].id

check('公开参考价仅取北京时间近 30 日已审核报价，保留价格来源和历史', (db) => {
  const add = db.prepare(`INSERT INTO quote (offering_id, source_id, fen, observed_on, approved)
    VALUES (?, 'handbook', ?, date('now', '+8 hours', ?), ?)`)
  const current = () => db.prepare('SELECT * FROM public_menu WHERE id = ?').get(id)
  add.run(id, 800, '-30 days', 1)
  add.run(id, 1000, '+1 day', 1)
  add.run(id, 1200, '+0 days', 0)
  assert.equal(current().fen, null)
  add.run(id, 900, '-29 days', 1)
  assert.equal(current().fen, 900)
  add.run(id, 1100, '+0 days', 1)
  add.run(id, 1150, '+0 days', 1)
  add.run(id, 1300, '-1 day', 1)
  assert.equal(current().fen, 1150)
  assert.equal(current().quote_source_id, 'handbook')
  db.prepare("UPDATE offering SET status = 'retired' WHERE id = ?").run(id)
  assert.equal(current(), undefined)
  assert.equal(db.prepare('SELECT count(*) AS n FROM quote').get().n, 7)
})

check('SQLite 拒绝非法金额、日期、来源、标签和重复记录', (db) => {
  const add = db.prepare(`INSERT INTO quote (offering_id, source_id, fen, observed_on)
    VALUES (?, ?, ?, ?)`)
  const day = '2026-12-12'
  for (const n of [-1, 0, 99901, 1.5, null]) assert.throws(() => add.run(id, 'school', n, day))
  for (const date of ['2026-02-29', '2026-12-42', '2026-4-1', 'test']) {
    assert.throws(() => add.run(id, 'school', 1200, date))
  }
  assert.throws(() => add.run(id, 'none', 1200, day), /FOREIGN KEY/)
  assert.throws(() => add.run('none', 'school', 1200, day), /FOREIGN KEY/)
  const tag = db.prepare('INSERT INTO offering_tag VALUES (?, ?)')
  assert.throws(() => tag.run(id, '新口味'))
  for (const t of traits) {
    if (!catalog[0].tags.includes(t)) tag.run(id, t)
    assert.throws(() => tag.run(id, t))
  }
})

test('公共食库只读接口保留条目和标签顺序，排除下架菜，只使用已核价金额', { skip }, async (t) => {
  const { build } = await import('../db/build.js')
  const { app } = await import('../server.js')
  const db = build()
  const server = app(false, '', db)
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  t.after(() => {
    server.close()
    db.close()
  })
  const url = 'http://127.0.0.1:' + server.address().port + '/api/catalog'
  const read = async () => (await fetch(url)).json()
  assert.deepEqual(await read(), catalog)
  assert.equal((await fetch(url, { method: 'POST' })).status, 405)
  db.prepare("UPDATE offering SET status = 'retired' WHERE id = ?").run(catalog[1].id)
  db.prepare(`INSERT INTO quote (offering_id, source_id, fen, observed_on, approved)
    VALUES (?, 'handbook', 1290, date('now', '+8 hours'), 1)`).run(id)
  assert.deepEqual(await read(), [{ ...catalog[0], price: 12.9 }, ...catalog.slice(2)])
})
