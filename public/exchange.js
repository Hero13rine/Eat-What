import { appLink } from './offline.js'
import { $, modal, e, btn, dialog, primary } from './ui.js'
import { compareMenus, exportItems } from './menu-merge.js'

export function manageMenu() {
  dialog(
    '管理食库',
    `${appLink()}<p>菜单文件只包含菜名、餐厅、位置、标签和参考价。导入前可以逐项确认。</p>
    <div class="actions">${btn('export', '导出菜单', 'Share2')}${btn('import', '导入菜单', 'Plus')}</div>
    <input type="file" id="pack" accept=".json,application/json" hidden>
    <p>移除内置食库会同时移除修改过的内置菜品。自己添加的菜和历史记录会保留。</p>
    <div class="actions">
      ${btn('removeCatalog', '移除内置', 'Trash2', 'danger')}${btn('restore', '补回内置菜', 'Plus')}
    </div>`,
  )
}

export function exportMenu(menu) {
  const file = new Blob([JSON.stringify(exportItems(menu), null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(file)
  const a = document.createElement('a')
  a.href = url
  a.download = 'Eat-What.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}

export function importMenu(menu) {
  const input = $('#pack')
  input.onchange = async () => {
    const file = input.files[0]
    if (!file) return
    try {
      if (file.size > 200000) throw Error('文件过大')
      const raw = JSON.parse(await file.text())
      if (modal.open && input.isConnected) compareDialog(menu, raw)
    } catch {
      if (modal.open && input.isConnected) {
        alert('请检查菜单格式。使用导出的 JSON 文件，一次 1 至 300 项，最大 200 KB。')
      }
    } finally {
      input.value = ''
    }
  }
  input.click()
}

function changeRow({ item, kind, before }, index) {
  const value = item.price === null ? '未标价' : '¥' + item.price
  const replace = kind === 'replace'
  const label = replace ? `<span>¥${before}</span> → ${value}` : value
  return `<label class="change-row">
    <input type="checkbox" name="choice" value="${index}" ${replace ? '' : 'checked'}>
    <span class="info"><strong>${e(item.name)}</strong>
      <span class="muted">${e(item.hall)} · ${e(item.stall)}</span>
    </span>
    <span class="change-value">${label}</span>
  </label>`
}

export function compareDialog(menu, incoming, fromRoom = false) {
  const { changes, ambiguous } = compareMenus(menu, incoming)
  const title = fromRoom ? '从饭局补充食库' : '导入菜单'
  const skipped = ambiguous ? `<p class="ambiguous">已跳过 ${ambiguous} 组重名或有多种报价的条目。</p>` : ''
  if (!changes.length) {
    dialog(title, `<p>没有可以新增的菜或不同的参考价。</p>${skipped}${btn('close', '知道了', 'Check', 'primary full')}`)
    return
  }

  const categories = { fill: '补上缺价', add: '添加新菜', replace: '替换已有参考价' }
  const sections = Object.entries(categories).map(([key, name]) => {
    const rows = []
    changes.forEach((change, index) => {
      if (change.kind === key) rows.push(changeRow(change, index))
    })
    if (!rows.length) return ''
    const note = key === 'replace' ? '<small>默认保留我的</small>' : ''
    return `<section data-kind="${key}">
      <h3>${name} · ${rows.length}${note}</h3>${rows.join('')}
    </section>`
  })
  dialog(
    title,
    `<form id="merge">
      <small>只保存勾选项。已有菜品只改参考价，个人记录和本次饭局保持原样。</small>
      <div class="changes">${sections.join('')}${skipped}</div>
      <div class="actions">${btn('clearChoices', '全不选')}${primary('保存到食库')}</div>
    </form>`,
    'merge-sheet',
  )
  const form = $('#merge')
  const inputs = [...form.querySelectorAll('[name=choice]')]
  const clear = form.querySelector('[data-a=clearChoices]')
  const submit = form.querySelector('.primary')
  form.changes = changes
  function update() {
    const count = inputs.filter((input) => input.checked).length
    const safe = changes.some((change) => change.kind !== 'replace')
    clear.disabled = !count && !safe
    clear.textContent = count || !safe ? '全不选' : '选回默认'
    submit.disabled = !count
    submit.textContent = count ? `保存 ${count} 项` : '请选择'
  }
  clear.onclick = () => {
    const allOff = !inputs.some((input) => input.checked)
    for (const input of inputs) {
      input.checked = allOff && changes[input.value].kind !== 'replace'
    }
    update()
  }
  form.onchange = update
  update()
}
