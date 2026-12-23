// What a player is told as they fall, one at a time: a guide to being human, as if for someone who is not. Each is a
// plain fact, told quite seriously, and of no use at all (the user's choice, 2026-12-23: the more senseless the better,
// so long as it is true). One line each, with no comma and no full stop. To have more, or fewer, change the list.

export const TIPS: readonly string[] = [
  '你的骨架一直在你体内等待',
  '丧尸从不排队',
  '你已经连续活到了刚才',
  '椅子在无人坐时也是椅子',
  '人类的膝盖只朝一个方向弯曲',
  '香蕉不能用来开门',
  '每个人出生时都没有带武器',
  '躺下可以显著降低你的身高',
  '大部分墙壁不接受穿过',
  '罐头在打开之前是关着的',
  '丧尸也曾经有过星期一',
  '你的影子不会帮你打架',
  '昨天已经不能再去了',
  '人类平均拥有不到两条腿',
  '你从未见过自己的后脑勺本人',
  '水是湿的而你也可以是',
  '人类死亡后通常无法继续行走',
  '丧尸不会因为你道歉而停下',
  '站在行驶的汽车前方会改变你的位置',
  '食物需要放进嘴里才能生效',
  '闭上眼睛后丧尸仍然存在',
  '血液留在体内时效果最佳',
  '门在打开时更容易通过',
]

let last = -1
/** One of them, never the same twice running. */
export function nextTip(rnd = Math.random) {
  const at = Math.floor(rnd() * (TIPS.length - (last < 0 ? 0 : 1)))
  last = last >= 0 && at >= last ? at + 1 : at
  return TIPS[last]
}
