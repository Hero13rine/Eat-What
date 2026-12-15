import { attribution, sources } from './catalog.js'
import { btn, dialog, e, primary } from './ui.js'

export function provenance(d) {
  const key = attribution(d)
  if (!key) return '我的食库'
  const [name, url] = sources[key]
  const link = `<a target="_blank" href="${e(url)}" rel="noreferrer">${e(name)}</a>`
  return key === 'school' ? link : link + ' · 在售待核实'
}

export function reference(d) {
  const edit = btn('setPrice', d.price == null ? '补价格' : '改参考价', 'Pencil', 'plain', d.id)
  return `<div class="reference row"><span>${provenance(d)}</span>${edit}</div>`
}

export function editPrice(d) {
  dialog(
    d.price == null ? '补个参考价' : '修改参考价',
    `<form id="reference" data-id="${e(d.id)}">
      <strong>${e(d.hall)} · ${e(d.name)}</strong>
      <label>参考价（元）
        <input name="price" type="number" inputmode="decimal" min="0.01" max="999" step="0.01"
          placeholder="留空表示未知" value="${d.price ?? ''}">
      </label>
      <small>用于预算筛选，导出菜单和发起饭局时也会带上。已有的干饭记录保持原样。</small>
      ${primary('保存到食库')}
    </form>`,
  )
}
