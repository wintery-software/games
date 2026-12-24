// The audit log as the admin screens read it (components/AuditLog.tsx; worker/audit.ts, migrations/0032): each row one
// attribute of one thing, as it was and as it is.

/** What was done to it. 'restore': it goes by what it was in the game again. 'run': something begun by hand. */
export const ACTIONS = { create: '新建', update: '修改', delete: '删除', restore: '恢复默认', run: '执行' } as const
/** By what way it was changed. 'direct': the database itself, as by a migration. */
export const SOURCES = { page: '页面', system: 'system', schedule: '定时任务', direct: '数据库' } as const
/** What does its work with no account, by what it is called in the log. */
export const TASK_NAMES: Record<string, string> = { repair: '自动修复' }
export type AuditAction = keyof typeof ACTIONS
export type AuditSource = keyof typeof SOURCES

export type AuditValue = string | number | null
export type AuditEntry = {
  id: number
  at: number
  /** `username`, `name`: null, there is no such account any more. */
  actor: { id: string; username: string | null; name: string | null }
  source: AuditSource
  /** The same for all that was changed at once. */
  request: string
  version: string | null
  commit: string | null
  action: AuditAction
  type: string
  object: string
  /** The account's name, if it is of one. */
  objectName: string | null
  attribute: string
  before: AuditValue
  after: AuditValue
  reason: string
}
/** What the log may be asked for, each by what is written there; and what there is of each. */
export const AUDIT_FILTERS = ['actor', 'type', 'object', 'attribute', 'version'] as const
export type AuditFilter = (typeof AUDIT_FILTERS)[number]
export type AuditAsked = Partial<Record<AuditFilter, string>>
/** `type`: of what it was written last. `name`: the account's. */
export type AuditChoice = { value: string; type: string; name: string | null }
export type AuditChoices = Record<AuditFilter, AuditChoice[]>

/** So many rows at a time, newest first. */
export const AUDIT_PAGE = 20
/** Why something is changed: said by whoever does, with every change, in this header (percent-encoded). */
export const REASON_HEADER = 'X-Reason'
export const AUDIT_REASON_MOST = 200

/** Why something in the world was not done (weat/changes.ts), but for 'ok'. */
export const RESULTS: Record<string, string> = { room: '空间不足', down: '玩家已倒下', stranger: '玩家未进入过游戏', gone: '物品已变动', coins: '金币不足', away: '玩家已离线' }
