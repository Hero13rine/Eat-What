import { $, btn, dialog, e, icon, photo, primary, toast } from './ui.js'
import { budgetPreview, paymentHints, readFilter } from './prices.js'
import { exclusions } from './food.js'

function preview(items, max, { unknown, eligible, over }) {
  if (!items.length) return '没有符合其他条件的菜，试试换个地点或口味'
  if (max == null) return `共 ${eligible} 项` + (unknown ? `，其中 ${unknown} 项待补价` : '，均有参考价')
  if (!eligible && unknown === items.length) return `${unknown} 项都没标价，先补价格或选择「不限」`
  const parts = [`${eligible} 项预算内`]
  if (unknown) parts.push(`${unknown} 项缺价`)
  if (over) parts.push(`${over} 项超预算`)
  return parts.join(' · ')
}

export function showFilter(filter, halls, pools) {
  const chosen = filter.halls || []
  const locations = halls
    .map((hall) =>
      `<label><input type="checkbox" name="halls" value="${e(hall)}"
        ${chosen.includes(hall) ? 'checked' : ''}>${e(hall)}</label>`,
    )
    .join('')
  const presets = ['', '10', '15', '20']
    .map((v) => btn('budget', v ? '¥' + v : '不限', null, '', v))
    .join('')
  dialog(
    '筛选菜品',
    `<form id="filter">
      <fieldset class="hall-filter">
        <legend>就餐地点</legend>
        <small>可多选，不选则包含全部地点</small>
        <div class="choices">${locations}</div>
      </fieldset>
      <label>预算上限（元）
        <input name="max" type="number" inputmode="decimal" min="0.01" max="999" step="0.01"
          placeholder="不限 · 有预算时只选已标价的菜" value="${filter.max || ''}">
      </label>
      <div class="budget-options" role="group" aria-label="快捷预算">${presets}</div>
      <label class="line">
        <input type="checkbox" name="mild" ${filter.mild ? 'checked' : ''}>避开标有「香辣」的菜
      </label>
      <label class="line">
        <input type="checkbox" name="liked" ${filter.liked ? 'checked' : ''}>只看我的收藏
      </label>
      <details class="avoid" ${filter.avoid?.length ? 'open' : ''}>
        <summary>这顿不想吃 <small>最多选两项</small></summary>
        <div class="choices">${exclusions.map((tag) =>
          `<label><input name="avoid" type="checkbox" value="${tag}"
            ${filter.avoid?.includes(tag) ? 'checked' : ''}>${tag}</label>`,
        ).join('')}</div>
      </details>
      <output id="filter-stats"></output>
      <div class="actions">${btn('reset', '重置', 'RotateCw')}${primary('查看结果')}</div>
    </form>`,
  )
  const form = $('#filter')
  const input = form.elements.max
  const stats = $('#filter-stats')
  const submit = $('#filter .primary')
  function update() {
    for (const b of form.querySelectorAll('[data-a=budget]')) {
      b.setAttribute('aria-pressed', b.dataset.id === input.value)
    }
    const fields = new FormData(form)
    const avoid = fields.getAll('avoid')
    for (const box of form.querySelectorAll('[name=avoid]')) {
      box.disabled = !box.checked && avoid.length >= 2
    }
    if (!input.validity.valid) {
      stats.textContent = '请填 0.01 至 999 元，最多两位小数'
      return
    }
    const criteria = readFilter(filter, { ...Object.fromEntries(fields), avoid, halls: fields.getAll('halls') })
    const { items, counts, needsPrices } = budgetPreview(criteria, pools)
    const reset = filter.tag && !criteria.tag ? `将取消「${filter.tag}」 · ` : ''
    submit.textContent = needsPrices ? '先补价格' : '查看结果'
    stats.textContent = reset + preview(items, criteria.max, counts)
  }
  const avoidPanel = $('.avoid')
  avoidPanel.querySelector('summary').onclick = (event) => {
    event.preventDefault()
    avoidPanel.open = !avoidPanel.open
    if (avoidPanel.open) form.closest('dialog').scrollTop = form.scrollHeight
  }
  form.oninput = update
  form.onclick = (ev) => {
    const button = ev.target.closest('[data-a=budget]')
    if (!button) return
    ev.stopPropagation()
    input.value = button.dataset.id
    update()
  }
  update()
}

function priceRow(d) {
  return `<label class="price-row">
    ${photo(d, true)}
    <span class="info">
      <strong>${e(d.name)}</strong>
      <span class="muted">${e(d.hall)} · ${e(d.stall)}</span>
    </span>
    <span class="price-field"><span>¥</span>
      <input name="${e(d.id)}" inputmode="decimal" type="number" min="0.01" max="999" step="0.01"
        aria-label="${e(d.hall)}${e(d.name)}参考价" placeholder="待补">
    </span>
  </label>`
}

export function priceSheet(items, max, history) {
  const missing = items.filter((d) => d.price === null)
  if (!missing.length) return toast('当前没有需要补价的菜')
  const hints = paymentHints(missing, history)
  const fill = hints.size ? btn('suggestPrices', `用近 30 天实付填入空格 · ${hints.size} 项`, 'Wallet', 'soft') : ''
  dialog(
    '补参考价',
    `<form id="prices">
      <small>只填知道的，留空就跳过。新价格会用于预算、导出菜单和新饭局。</small>
      ${fill}
      <div class="price-list">${missing.map(priceRow).join('')}</div>
      <div class="price-feedback" role="status">${icon('Wallet')}<span></span></div>
      <button class="primary" disabled>保存到食库</button>
    </form>`,
    'price-sheet',
  )
  const form = $('#prices')
  const status = $('.price-feedback span')
  const submit = $('#prices .primary')
  function update() {
    const inputs = [...form.querySelectorAll('input')]
    const filled = inputs.filter((input) => input.value && input.validity.valid)
    const within = filled.filter((input) => input.valueAsNumber <= max).length
    const count = filled.length
    const budget = max == null ? '' : ` · ${within} 项在 ¥${max} 以内`
    status.textContent = count ? `已填 ${count} 项${budget}` : `当前有 ${missing.length} 项待补价`
    submit.disabled = !count
  }
  form.oninput = update
  if (hints.size) {
    const fillButton = form.querySelector('[data-a=suggestPrices]')
    fillButton.onclick = (ev) => {
      ev.stopPropagation()
      for (const input of form.querySelectorAll('input')) {
        const hint = hints.get(input.name)
        if (hint && !input.value && input.validity.valid) input.value = hint.price
      }
      update()
      form.querySelector('input:not(:placeholder-shown)')?.scrollIntoView({ block: 'nearest' })
    }
  }
  update()
}
