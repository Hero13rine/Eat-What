import { catalog, attribution } from '../public/catalog.js'
import { places, usual } from '../public/places.js'
import { dish, rank } from '../public/food.js'
import { mkdirSync, copyFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const assets = process.argv[2]
mkdirSync(assets, { recursive: true })
const rows = catalog.map((raw) => {
  const d = dish(raw)
  const place = places.find((p) => p.hall === d.hall)
  const image = (d.pic < 0 ? 'waiting' : d.pic) + '.webp'
  copyFileSync(new URL('../public/images/' + image, import.meta.url), join(assets, image))
  const fields = [
    d.id, d.name, d.hall, place.label, d.stall, d.tags.join(' '), image,
    usual.includes(d.hall), attribution(d) === 'school', d.price == null ? '' : Math.round(d.price * 100),
  ]
  if (fields.some((v) => /[\r\n\t]/.test(v))) throw Error('食库字段含分隔符')
  return fields.join('\t')
})
writeFileSync(join(assets, 'menu.tsv'), rows.join('\n') + '\n')

// 试用版支持的基础排序必须与网页版一致，校验用的文件不进 APK。
const fixed = 1800000000000
const last = catalog[1]
const order = rank(catalog, { daily: true, preferred: usual }, [{ time: fixed, d: last }], [catalog[0].id], fixed)
writeFileSync(process.argv[3], order.map((d) => d.id).join('\n') + '\n')
