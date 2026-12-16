import { DatabaseSync } from 'node:sqlite'
import { readFileSync, openSync, closeSync, unlinkSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { catalog, attribution, sources } from '../public/catalog.js'
import { places } from '../public/places.js'
import { dish } from '../public/food.js'

function insertCatalog(db) {
  const hall = db.prepare('INSERT INTO hall (name, latitude, longitude, osm_way) VALUES (?, ?, ?, ?)')
  const ids = new Map()
  for (const p of places) ids.set(p.hall, hall.run(p.hall, p.lat, p.lon, p.way).lastInsertRowid)

  const source = db.prepare('INSERT INTO source (id, title, url) VALUES (?, ?, ?)')
  for (const [key, [name, url]] of Object.entries(sources)) source.run(key, name, url)

  const item = db.prepare(`INSERT INTO offering
    (id, hall_id, name, stall, picture, source_id, status) VALUES (?, ?, ?, ?, ?, ?, ?)`)
  const addTag = db.prepare('INSERT INTO offering_tag (offering_id, tag) VALUES (?, ?)')
  for (const row of catalog) {
    const d = dish(row)
    const key = attribution(d)
    const status = key === 'school' ? 'guide' : 'unconfirmed'
    item.run(d.id, ids.get(d.hall), d.name, d.stall, d.pic, key, status)
    for (const tag of d.tags) addTag.run(d.id, tag)
  }
}

export function build(file = ':memory:') {
  if (file !== ':memory:') closeSync(openSync(file, 'wx', 0o600))
  let db
  try {
    db = new DatabaseSync(file)
    db.exec('PRAGMA foreign_keys = ON; BEGIN')
    db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
    insertCatalog(db)
    db.exec('COMMIT')
    return db
  } catch (error) {
    db?.close()
    if (file !== ':memory:') unlinkSync(file)
    throw error
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = build(process.argv[2])
  try {
    console.table(db.prepare(`SELECT hall AS 餐厅, count(*) AS 菜品, count(fen) AS 已核价
                              FROM public_menu GROUP BY hall`).all())
  } finally {
    db.close()
  }
}
