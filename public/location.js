import { places, nearest } from './places.js'
import { btn, dialog, e, primary } from './ui.js'

export function quickPlaces(preferred, selected) {
  const buttons = places
    .filter(({ hall }) => preferred.includes(hall) || hall === selected)
    .map(({ hall, label }) => btn('visit', label, null, hall === selected ? 'chosen' : '', hall))
  return `<div class="districts">${btn('visit', '全部', null, !selected ? 'chosen' : '')}
    ${buttons.join('')}${btn('location', '美食地图', 'Map', 'around')}</div>`
}

export function preferences(data) {
  const choices = places
    .map(({ hall, label }) =>
      `<label><input type="checkbox" name="preferred" value="${hall}" ${data.preferred.includes(hall) ? 'checked' : ''}>${label}</label>`,
    )
    .join('')
  dialog(
    '常去的地方',
    `<form id="campus">
    <div class="choices">${choices}</div>
    <small>优先推荐选中的地方，其他餐厅仍能搜到。全不选就不偏向任何餐厅。</small>
    <label>食库名称<input required maxlength="16" name="campus" value="${e(data.campus)}"></label>
    <div class="actions">${btn('location', '返回', 'ArrowLeft')}${primary('保存偏好')}</div></form>`,
  )
}

export function requestLocation(finish) {
  if (!navigator.geolocation || !window.isSecureContext) {
    finish('当前环境不支持定位，请手选餐厅')
    return
  }
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => {
      let list
      try {
        list = nearest(coords)
      } catch (error) {
        finish(error.message)
        return
      }
      finish('定位精度约 ' + Math.ceil(coords.accuracy) + ' 米', list, coords)
    },
    () => finish('没能获取位置，请手选餐厅'),
    { timeout: 9000, maximumAge: 0, enableHighAccuracy: true },
  )
}
