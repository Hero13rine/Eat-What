// © OpenStreetMap contributors, ODbL. WGS84 建筑外接矩形中心，详见 docs/catalog.md。
export const places = [
  ['竹园餐厅', '竹园', 34.128205, 108.833452, 159349045],
  ['老综合楼', '老综', 34.129131, 108.832742, 159349049],
  ['新综合楼', '新综', 34.129634, 108.83162, 159349005],
  ['海棠餐厅', '海棠', 34.131161, 108.829501, 291096994],
  ['丁香餐厅', '丁香', 34.125128, 108.824796, 159348964],
].map(([hall, label, lat, lon, way]) => ({ hall, label, lat, lon, way }))

export const usual = places.slice(0, 3).map((p) => p.hall)

export function nearest({ latitude, longitude, accuracy }) {
  if (![latitude, longitude, accuracy].every(Number.isFinite) || accuracy > 150 || accuracy < 0)
    throw Error('定位精度不足，请手选餐厅')
  const eastScale = Math.cos((latitude * Math.PI) / 180)
  const sorted = places
    .map(({ hall, lat, lon }) => ({
      hall,
      meters: Math.round(111195 * Math.hypot(latitude - lat, (longitude - lon) * eastScale)),
    }))
    .sort((a, b) => a.meters - b.meters)
  if (sorted[0].meters > 2000) throw Error('距离南校区较远，请手选餐厅')
  return sorted
}

// 校园尺度的局部等距近似。与 campus.svg 的 1000 × 960 画布共用西北原点，北向上。
export function project(lat, lon) {
  return [(lon - 108.823) * 80000, (34.13365 - lat) * 96500]
}
