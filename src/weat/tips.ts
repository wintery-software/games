// What a player is told as they fall, one at a time: how to last longer. Each is true of the game as it is: one that no
// longer is goes, or is put right, with what it tells of.

export const TIPS = [
  '枪声会引来更多丧尸',
  '体力耗尽前先回家',
  '冰箱能延长食物保质期',
  '长武器一次能打中好几个',
  '负重越大跑得越慢',
  '贵重物品留在家里',
  '白色骷髅是上次死亡的位置',
  '过马路记得看车',
] as const

let last = -1
/** One of them, never the same twice running. */
export function nextTip(rnd = Math.random) {
  const at = Math.floor(rnd() * (TIPS.length - (last < 0 ? 0 : 1)))
  last = last >= 0 && at >= last ? at + 1 : at
  return TIPS[last]
}
