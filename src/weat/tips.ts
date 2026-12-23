// The survival guide's lines, told one at a time while one waits: fallen, loading, or in the lift. Each is read after
// 「你知道吗：」, which the page writes itself (WeatTip.tsx), and is taken from everyday life: a plain fact, told quite
// seriously as if it were of use, and of none at all (the user's choice, 2026-12-23: 「日常无厘头」). Short enough for one
// line on a phone held upright, a comma only where it does not read without, and no full stop.
//
// These are what is told until the list is edited on Weat's own admin page (/weat/admin/, WeatAdmin.tsx): from then on
// the one kept there (worker/weatTips.ts).

export const TIPS: readonly string[] = [
  '天气寒冷时，你可以靠增加衣物来保暖',
  '待在过热的地方，你会流汗',
  '钥匙总是在你找到它的地方',
  '停车场里最近的车位通常已经是一辆车',
  '咖啡放置一段时间后会变成凉咖啡',
  '今天是你目前为止年龄最大的一天',
  '海鸥不会为你的薯条付款',
  '洗手之后你的手会变湿',
  '下楼比上楼更接近地面',
  '袜子通常成对出现然后各自离开',
  '剪短的头发无法当天归还',
  '堵车时你也是其中的一部分',
  '反复按电梯按钮可以锻炼手指',
  '镜子里的人从不先开口',
  '微波炉停止之前你可以选择等待',
  '遥控器通常位于你没有找的地方',
  '鞋子穿反时双脚会首先知情',
  '红灯期间绿灯正在休息',
  '房租每个月都会记得你',
  '闭上眼睛后账单仍然存在',
  '购物车总有一个轮子另有安排',
  '牛油果只在你不注意时成熟',
  '喝水可以有效减少杯中的水',
  '眼镜戴在头上时仍然可以寻找',
  '你的影子不会帮你搬家',
  '雾天里远处的东西仍然在远处',
  '步行前往某处需要先离开此处',
  '在室内打开雨伞收效甚微',
  '冰箱里的灯并不负责照看食物',
  '睡着以后你将暂时无法得知自己睡着了',
  '闹钟对已经醒来的人没有帮助',
  '排队时前面的人会比你先到',
  '躺下可以显著降低你的身高',
  '食物需要放进嘴里才能生效',
  '罐头在打开之前是关着的',
  '门在打开时更容易通过',
  '大部分墙壁不接受穿过',
  '椅子在无人坐时也是椅子',
  '香蕉不能用来开门',
  '昨天已经不能再去了',
  '你从未见过自己的后脑勺本人',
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
