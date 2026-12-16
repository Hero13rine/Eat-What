// 每位成员至多一票。过半按全体成员计算，单人浏览时不锁定餐厅。
export function tally(people, options) {
  const counts = new Map(options.map(({ hall }) => [hall, 0]))
  let voted = 0
  for (const { vote } of people) {
    if (!counts.has(vote)) continue
    counts.set(vote, counts.get(vote) + 1)
    voted++
  }
  const needed = Math.floor(people.length / 2) + 1
  const winner = people.length >= 2 && options.find(({ hall }) => counts.get(hall) >= needed)
  return { counts, voted, needed, winner: winner?.hall }
}
