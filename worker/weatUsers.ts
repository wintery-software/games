// Weat's players as the super admin manages them on its admin page (components/WeatAdminUsers.tsx, WeatAdminUser.tsx):
// their accounts (the database), how they are in the world, which it keeps (weat.ts), and what they may not do
// (weatSanctions.ts). What is done to one is in the audit log, with why (audit.ts).
//
//   GET    /api/weat/users?q=&show=&sort=&page=&from=DAY&ahead=MIN   UsersNow: a page of the accounts, and how many played and joined on each day since
//   GET    /api/weat/users/:id                     { user, isSelf, ...OnePlayer }
//   GET    /api/weat/users/:id/notes?of=coins|lives&time=&page=  { rows, total }, newest first (weatHistory.ts)
//   POST   /api/weat/users/:id/changes             { run, change } (src/weat/changes.ts): { result: 'ok' }, or why not, 409
//   POST   /api/weat/users/:id/kick                put out of the world: { result }, 409 if they are not there
//   PUT    /api/weat/users/:id/(ban|mute)          { reason, hours }: from now on, `reason` as the player is told; hours: null for good
//   DELETE /api/weat/users/:id/(ban|mute)          lifted
//
// 403 to anyone but the super admin (admin.ts), 404 if there is no such account. Nobody bans, mutes or puts out themself.

import { pageAsked, pageOf } from '../src/shared/paging'
import { DAY_MS, stretchAsked } from '../src/shared/timeRange'
import { changeOf, isRun, type Result } from '../src/weat/changes'
import { FIRST_AREA } from '../src/weat/grid'
import { type Account, HISTORY_KINDS, type HistoryKind, type OnePlayer, REASON_MOST, type SanctionKind, USER_SHOWS, USER_SORTS, type UserNow, type UserRow, USERS_PAGE, type UsersNow } from '../src/weat/users'
import { isSuperAdmin } from './admin'
import { actOf, audited, noReason } from './audit'
import type { User } from './auth'
import { SYSTEM_ID } from './system'
import type { EconomyEnv } from './weatEconomy'
import { allSanctions, sanctionsOf } from './weatSanctions'

const HOURS_MOST = 24 * 365 * 10
const HOUR_MS = 3600_000
const ACCOUNT = 'id, username, name, created_at AS createdAt'

/** The answer to `request`, or null if it is not about this. */
export async function handleWeatUsers(request: Request, env: EconomyEnv, by: User): Promise<Response | null> {
  const url = new URL(request.url)
  const path = url.pathname.match(/^\/api\/weat\/users(?:\/([\w-]+)(?:\/(notes|changes|kick|ban|mute))?)?$/)
  if (!path) return null
  if (!isSuperAdmin(env, by)) return Response.json({ error: 'super' }, { status: 403 })
  const [, id, what] = path
  const { method } = request
  const world = () => env.WEAT_AREAS.getByName(FIRST_AREA)
  const no = (error: string, status = 400) => Response.json({ error }, { status })
  const number = (key: string) => (url.searchParams.has(key) && Number.isSafeInteger(+url.searchParams.get(key)!) ? +url.searchParams.get(key)! : undefined)

  if (!id) {
    if (method !== 'GET') return no('method', 404)
    const [{ results }, sanctions, { players, active }] = await Promise.all([
      env.DB.prepare(`SELECT ${ACCOUNT} FROM users WHERE id <> ?`).bind(SYSTEM_ID).all<Account>(),
      allSanctions(env.DB),
      world().players(number('from') ?? 0, number('ahead') ?? 0),
    ])
    const now = new Map(players.map((p) => [p.id, p]))
    const all = results.map((u): UserRow => ({ ...u, ...sanctions.get(u.id), now: now.get(u.id) ?? null }))
    const one = <T extends object>(of: T, key: string, first: keyof T) => of[(Object.hasOwn(of, url.searchParams.get(key) ?? '') ? url.searchParams.get(key) : first) as keyof T]
    const [isShown, sort, q] = [one(USER_SHOWS, 'show', 'all'), one(USER_SORTS, 'sort', 'seen'), (url.searchParams.get('q') ?? '').trim().toLowerCase()]
    const asked = all.filter((u) => isShown(u) && (!q || u.id === q || u.username.includes(q) || u.name.toLowerCase().includes(q))).sort((a, b) => sort(a, b) || b.createdAt - a.createdAt)
    const joined: Record<number, number> = {}
    for (const { createdAt } of all) {
      const day = Math.floor((createdAt + (number('ahead') ?? 0) * 60_000) / DAY_MS)
      if (day >= (number('from') ?? 0)) joined[day] = (joined[day] ?? 0) + 1
    }
    const counts = { all: all.length, online: all.filter(USER_SHOWS.online).length, ban: all.filter(USER_SHOWS.ban).length }
    return Response.json({ rows: pageOf(asked, pageAsked(url), USERS_PAGE), total: asked.length, counts, active, joined } satisfies UsersNow)
  }

  const user = id === SYSTEM_ID ? null : await env.DB.prepare(`SELECT ${ACCOUNT} FROM users WHERE id = ?`).bind(id).first<Account>()
  if (!user) return no('user', 404)
  const isSelf = id === by.id
  if (!what && method === 'GET') {
    const [sanctions, one] = await Promise.all([sanctionsOf(env.DB, id), world().player(id, stretchAsked(url))])
    return Response.json({ ...(one as OnePlayer), user: { ...user, ...sanctions }, isSelf } satisfies UserNow)
  }
  if (what === 'notes' && method === 'GET') {
    const of = url.searchParams.get('of') ?? ''
    return Object.hasOwn(HISTORY_KINDS, of) ? Response.json(await world().notesOf(id, of as HistoryKind, stretchAsked(url), pageAsked(url))) : no('of')
  }

  const asked = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const act = await actOf(request, env, by)
  if (!act) return noReason()
  const answer = (result: Result) => Response.json({ result }, { status: result === 'ok' ? 200 : 409 })
  if (what === 'changes' && method === 'POST') {
    const change = changeOf(asked.change)
    if (!change || !isRun(asked.run)) return no('change')
    const result = (await world().change(asked.run, id, change, act)) as Result | null
    return result ? answer(result) : no('run', 409)
  }
  if (isSelf) return no('self')
  if (what === 'kick' && method === 'POST') {
    return answer((await world().kick(id, act)) ? 'ok' : 'away')
  }
  if (what !== 'ban' && what !== 'mute') return no('method', 404)
  const kind: SanctionKind = what
  if (method === 'PUT') {
    const { hours } = asked
    const reason = typeof asked.reason === 'string' ? asked.reason.trim() : ''
    if (!reason || reason.length > REASON_MOST || !(hours === null || (Number.isInteger(hours) && (hours as number) > 0 && (hours as number) <= HOURS_MOST))) return no(kind)
    await audited(env.DB, act, [
      env.DB
        .prepare(
          `INSERT INTO weat_sanctions (user_id, kind, reason, until, set_by, set_at) VALUES (?, ?, ?, ?, ?, ?)
           ON CONFLICT (user_id, kind) DO UPDATE SET reason = excluded.reason, until = excluded.until, set_by = excluded.set_by, set_at = excluded.set_at`,
        )
        .bind(id, kind, reason, hours === null ? null : act.at + (hours as number) * HOUR_MS, by.id, act.at),
    ])
  } else if (method === 'DELETE') {
    await audited(env.DB, act, [env.DB.prepare('DELETE FROM weat_sanctions WHERE user_id = ? AND kind = ?').bind(id, kind)])
  } else return no('method', 404)
  await world().sanctioned(id)
  return answer('ok')
}
