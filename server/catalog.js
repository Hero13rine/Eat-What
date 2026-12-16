import { dish } from '../public/food.js'

// 按原始录入顺序返回条目及标签，保证同一天在离线回退时顺序不变。
export function readCatalog(db) {
  const rows = db.prepare(`
    SELECT m.id, m.name, m.hall, m.stall, m.picture AS pic, m.fen,
           (SELECT json_group_array(tag ORDER BY rowid)
              FROM offering_tag WHERE offering_id = m.id) AS tags
      FROM public_menu m JOIN offering o ON m.id = o.id
     ORDER BY o.rowid
  `).all()
  return rows.map((row) =>
    dish({ ...row, tags: JSON.parse(row.tags), price: row.fen === null ? null : row.fen / 100 }),
  )
}
