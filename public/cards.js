import { shot } from './photos.js'
import { e, icon, btn, photo, price, where } from './ui.js'
import { reference } from './reference.js'

function heart(d, liked) {
  const text = (liked ? '取消收藏' : '收藏') + e(d.name)
  return `<button type="button" class="heart" aria-label="${text}" aria-pressed="${liked}"
    data-a="like" data-id="${e(d.id)}">${icon('Heart', 21)}</button>`
}

export function card(d, liked, edit = false, reminder) {
  return `<article class="card">
    <button type="button" class="tile" data-a="${edit ? 'edit' : 'pick'}" data-id="${e(d.id)}"
      aria-label="${edit ? '编辑' : '选择'}${e(d.name)}，${e(d.hall)}，${e(d.stall)}${d.price ? '，' + d.price + ' 元' : ''}">
      ${photo(d, true)}
      <span class="info">
        <strong>${reminder?.blocked ? '<span class="danger">暂不推荐 · </span>' : ''}${e(d.name)}${edit ? icon('Pencil', 13) : ''}</strong>
        <span class="muted">${e(d.hall)}<span class="separator"> · </span><span>${e(d.stall)}</span></span>
        ${price(d)}
      </span>
    </button>
    ${heart(d, liked)}
    ${edit ? btn('log', '记一顿', 'Plus', 'log', d.id) : ''}
  </article>`
}

export function hero(d, { liked, last, reason, index, count }) {
  const tags = d.tags.map((t) => `<span>${e(t)}</span>`)
  if (d.price != null && d.price <= 12) tags.push('<span>经济实惠</span>')
  if (last) {
    const date = new Date(last.time).toLocaleDateString('zh-CN', { month: 'long', day: 'numeric' })
    tags.push(`<small>上次吃是 ${date}</small>`)
  }
  const label = `<button type="button" class="label" data-a="why" aria-haspopup="dialog"
    aria-label="查看推荐理由，${e(reason || '本餐推荐')}">
    ${icon('Sparkles', 16)}${e(reason || '本餐推荐')}${icon('ChevronRight', 13)}</button>`
  return `<section class="hero" aria-label="本餐推荐">
    <div class="cover">
      ${photo(d)}
      ${label}
      ${heart(d, liked)}
      <span class="caption">${shot(d) ? '我的实拍' : d.pic < 0 ? '实拍待补' : 'AI 示意'}</span>
      <span class="gesture" aria-hidden="true">${count > 1 ? '← 换菜　' : ''}选它 →</span>
      <span class="position">${index + 1} / ${count}</span>
    </div>
    <div class="details">
      ${label}
      <div class="title"><h2>${e(d.name)}</h2>${price(d)}</div>
      ${where(d)}
      <div class="tags">${tags.join('')}</div>
      ${reference(d)}
      <div class="actions">
        ${count > 1 ? btn('next', '换一个', 'Dices', 'soft shuffle') : ''}
        ${btn('eat', '就吃这个', 'Utensils', 'primary')}
      </div>
    </div>
  </section>`
}
