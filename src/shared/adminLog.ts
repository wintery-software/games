// What admins and the site itself have done, as the admin screen shows it (AdminLog.tsx; worker/adminLog.ts).

export const TASKS = {
  adminAdded: '设为管理员',
  adminRemoved: '移除管理员',
  reportDone: '标为已处理',
  reportOpen: '标为未处理',
  tips: '编辑提示文案',
  guns: '编辑枪械',
  functions: '调整函数',
  luck: '设定运气',
  luckChange: '运气变化',
  economy: '调整经营设置',
  shop: '管理商家',
  market: '跟随物价',
  alliance: '调整联盟目标',
  allianceStage: '联盟阶段完成',
  gift: '发放物品',
  take: '收回物品',
  coins: '调整金币',
  move: '传送角色',
  kick: '强制下线',
  ban: '封禁',
  unban: '解除封禁',
  mute: '禁言',
  unmute: '解除禁言',
  asset: '素材任务',
} as const
export type Task = keyof typeof TASKS

/** How it went, but for 'ok'; null: begun, and not known to be done. */
export const RESULTS: Record<string, string> = { room: '空间不足', down: '玩家已倒下', stranger: '玩家未进入过游戏', gone: '物品已变动', coins: '金币不足', away: '玩家已离线' }

export type LogEntry = { id: number; user: { id: string; username: string | null; name: string | null }; task: Task; detail: string; result: string | null; createdAt: number }

/** So many at a time, newest first. */
export const LOG_PAGE = 30
