// The survival guide's lines, told one at a time while one waits: fallen, loading, or in the lift. Each is read after
// 「你知道吗：」, which the page writes itself (WeatTip.tsx). Most say one thing twice over, told quite seriously as if it
// were of use (the user's own: 「人被杀，就会死」, 2026-12-23), the rest a plain fact of everyday life of no use at all.
// Short enough for one line on a phone held upright, a comma only where it does not read without, and no full stop.
//
// These are what is told until the list is edited on Weat's own admin page (/weat/admin/, WeatAdmin.tsx): from then on
// the one kept there (worker/weatTips.ts).

export const TIPS: readonly string[] = [
  '人被杀，就会死',
  '睡着的人通常没有醒',
  '走得越远离起点越远',
  '空的罐头里没有食物',
  '天气寒冷时，你可以靠增加衣物来保暖',
  '待在过热的地方，你会流汗',
  '活着的人目前都没有死',
  '没有子弹的枪里缺少子弹',
  '在你到达之前，你还没有到达',
  '每过一分钟，时间就会过去一分钟',
  '丧尸追上你时，说明你已被追上',
  '关着的门没有打开',
  '迷路的人往往不知道路',
  '吃饱的人大多吃过东西',
  '没有带伞的人身上没有伞',
  '跑得比你快的人速度比你快',
  '花掉的金币不再属于你',
  '背包装满以后就装不下了',
  '昨天发生的事已经发生了',
  '钥匙总是在你找到它的地方',
  '最后一个离开的人后面没有人',
  '左转和右转的方向并不相同',
  '停在原地可以让你留在原地',
  '水深的地方水比较深',
  '丢失的东西通常不在身边',
  '独处的时候身边没有别人',
  '坏掉的车在修好之前是坏的',
  '堵车时前面的车也没有动',
  '今天是你目前为止年龄最大的一天',
  '停车场里最近的车位通常已经是一辆车',
  '咖啡放置一段时间后会变成凉咖啡',
  '洗手之后你的手会变湿',
  '下楼比上楼更接近地面',
  '喝水可以有效减少杯中的水',
  '步行前往某处需要先离开此处',
  '排队时前面的人会比你先到',
  '躺下可以显著降低你的身高',
  '门在打开时更容易通过',
  '椅子在无人坐时也是椅子',
  '睡着以后你将暂时无法得知自己睡着了',
  '红灯期间绿灯正在休息',
  '剪短的头发无法当天归还',
  '海鸥不会为你的薯条付款',
  '房租每个月都会记得你',
  '你的骨架一直在你体内等待',
  '丧尸从不排队',
  '丧尸也曾经有过星期一',
]

/** The longest one may be (two lines on a phone held upright), and the most there may be. */
export const TIP_MAX = 40
export const TIPS_MAX = 500

/** A list as it is kept: each trimmed, or null if it is none (nothing in it, one empty, too long or there twice, too many). */
export function tipsOf(list: unknown): string[] | null {
  if (!Array.isArray(list) || !list.length || list.length > TIPS_MAX || !list.every((tip) => typeof tip === 'string')) return null
  const tips = (list as string[]).map((tip) => tip.trim())
  return tips.every((tip) => tip && tip.length <= TIP_MAX && !/\p{Cc}/u.test(tip)) && new Set(tips).size === tips.length ? tips : null
}

let told: readonly string[] = TIPS
let last: string | undefined

/** From now on these are told. */
export function setTips(tips: readonly string[]) {
  told = tips
}
export const isTold = (tip: string) => told.includes(tip)

/** One of them, never the same twice running (unless there is but one). */
export function nextTip(rnd = Math.random) {
  const others = told.length > 1 ? told.filter((tip) => tip !== last) : told
  return (last = others[Math.floor(rnd() * others.length)])
}
