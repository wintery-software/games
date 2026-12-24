// What went wrong on the server and the pages, repaired by the site itself every night, for the admin page
// (components/WeatAdminRepairs.tsx; src/weat/repairs.ts): on a local server only (DEV_ORIGINS). The work is done by
// scripts/weat-repair.mjs, which asks here what to do, by a key of its own that is good for nothing else (REPAIR_KEY). It is no
// account and not `system`: a timed task, `repair` in the audit log. Nothing it changed goes on the server before an admin says so.
//
//   GET  /api/weat/repairs?page=       RepairsNow; 403 to anyone but an admin
//   GET  /api/weat/repairs/:id/diff    the change, as git tells it
//   PUT  /api/weat/repairs/plan        { isOn, usdADay }
//   POST /api/weat/repairs/run         to run now; 409 while it runs
//   POST /api/weat/repairs/:id         { act }: REPAIR_ACTS; 409 if it no longer may be
//
// And for the script alone:
//
//   POST /api/weat/repairs/next        { isAsked? }: with it a run is begun now if none is on: { do: 'repair', repair, usd }, begun with this, to be done for so much at the most; { do: 'replace',
//                                      repair }, one approved, to be put on the server; or { do: null }
//   POST /api/weat/repairs/:id/done    { state, cause, change, told, files, diff, checks, rev, usd }: 'ready' or 'unfixed' of one being
//                                      repaired, 'live' or 'unfixed' of one approved

import { beforePage, pageAsked } from '../src/shared/paging'
import { FIRST_AREA } from '../src/weat/grid'
import type { PerformanceEvent } from '../src/weat/performance'
import { badness, cannotRepair, type Checks, isRepairAct, type Issue, issueName, issuesOf, mayRepairAct, nightAfter, nightBefore, type Repair, REPAIR_ACTS, REPAIR_DEFAULTS, type RepairRun, REPAIRS_LOOK_MS, REPAIRS_PAGE, type RepairsNow, type RepairState, USD_A_DAY } from '../src/weat/repairs'
import { type AdminEnv, isAdmin } from './admin'
import { actOf, audited, noReason, systemAct } from './audit'
import type { User } from './auth'
import { errorsSince } from './errors'
import { hasKey } from './system'

/** The script, in the audit log. */
export const REPAIRER = 'repair'
/** With less left of a day's money, no other is begun (USD). */
const USD_LEAST = 1
/** The most kinds of trouble taken up at once, the worst. */
const ISSUES_MOST = 50
const [TEXT_MOST, DIFF_MOST, FILES_MOST] = [2000, 400_000, 100]

export interface RepairsEnv extends AdminEnv {
  REPAIR_KEY?: string
  WEAT_AREAS: { getByName(name: string): { events(from: number): Promise<PerformanceEvent[]> } }
}
export const isRepairer = (request: Request, env: RepairsEnv) => hasKey(request, env, env.REPAIR_KEY)

type Row = { id: number; facts: string; state: RepairState; cause: string | null; change: string | null; told: string | null; files: string | null; has_diff: number; checks: string | null; rev: string | null; usd: number; added_at: number; changed_at: number }
const REPAIR = 'id, facts, state, cause, change, told, files, diff IS NOT NULL AS has_diff, checks, rev, usd, added_at, changed_at FROM weat_repairs'
const repairOf = ({ facts, files, has_diff, checks, added_at, changed_at, ...r }: Row): Repair => ({ ...r, issue: JSON.parse(facts) as Issue, files: files ? (JSON.parse(files) as string[]) : [], hasDiff: !!has_diff, checks: checks ? (JSON.parse(checks) as Checks) : null, addedAt: added_at, changedAt: changed_at })
type RunRow = { id: number; is_asked: number; begun_at: number; ended_at: number | null; found: number; usd: number; told: string | null }
const runOf = ({ is_asked, begun_at, ended_at, found, usd, told }: RunRow): RepairRun => ({ isAsked: !!is_asked, begunAt: begun_at, endedAt: ended_at, found, usd, told })
const bad = (error: string, status = 400) => Response.json({ error }, { status })

/** How it is set, when it last ran and is next to, and what the day has cost. */
async function planNow(db: D1Database, now: number) {
  const today = nightBefore(now)
  const [plans, runs, spent] = await db.batch([
    db.prepare('SELECT is_on, usd_a_day, since, asked_at, seen_at FROM weat_repair_plan'),
    db.prepare('SELECT * FROM weat_repair_runs ORDER BY id DESC LIMIT 1'),
    db.prepare('SELECT COALESCE(SUM(usd), 0) AS usd FROM weat_repair_runs WHERE begun_at >= ?').bind(today),
  ])
  const { is_on, usd_a_day, since, asked_at, seen_at } = plans.results[0] as { is_on: number | null; usd_a_day: number | null; since: number; asked_at: number | null; seen_at: number | null }
  const last = (runs.results[0] as RunRow | undefined) ?? null
  const isOn = is_on === null ? REPAIR_DEFAULTS.isOn : !!is_on
  const begun = last?.begun_at ?? 0
  return {
    isOn,
    usdADay: usd_a_day ?? REPAIR_DEFAULTS.usdADay,
    usdToday: (spent.results[0] as { usd: number }).usd,
    isAsked: (asked_at ?? 0) > begun,
    /** (A night that was slept through is made up for.) */
    isDue: isOn && today > Math.max(since, begun),
    nextAt: isOn ? nightAfter(now) : null,
    seenAt: seen_at,
    last,
  }
}

/** The answer to `request`, or null if it is not about this. `by`: who is signed in, or the script. */
export async function handleWeatRepairs(request: Request, env: RepairsEnv, by: User | typeof REPAIRER): Promise<Response | null> {
  const url = new URL(request.url)
  const path = url.pathname.match(/^\/api\/weat\/repairs(?:\/(plan|run|next|\d+)(?:\/(diff|done))?)?$/)
  if (!path) return null
  if (!env.DEV_ORIGINS) return new Response('Not found', { status: 404 })
  const [, at, part] = path
  const id = Number(at)
  const does = [request.method, id ? ':id' : at, part].filter(Boolean).join(' ')
  const { DB: db } = env
  const now = Date.now()
  const json = async () => ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>

  if (by === REPAIRER) {
    if (does === 'POST next') return Response.json(await next(env, now, (await json()).isAsked === true))
    if (does === 'POST :id done') return done(env, id, await json())
    return new Response('Not found', { status: 404 })
  }
  if (!(await isAdmin(env, by))) return bad('admin', 403)
  if (does === 'GET') {
    const [rows, count] = await db.batch([
      db
        .prepare(`SELECT ${REPAIR} ORDER BY CASE state WHEN 'ready' THEN 0 WHEN 'approved' THEN 1 WHEN 'making' THEN 2 WHEN 'waiting' THEN 3 WHEN 'unfixed' THEN 4 ELSE 5 END, changed_at DESC, id DESC LIMIT ? OFFSET ?`)
        .bind(REPAIRS_PAGE, beforePage(pageAsked(url), REPAIRS_PAGE)),
      db.prepare('SELECT COUNT(*) AS n FROM weat_repairs'),
    ])
    const { isDue: _, last, ...plan } = await planNow(db, now)
    return Response.json({ now, ...plan, last: last && runOf(last), rows: (rows.results as Row[]).map(repairOf), total: (count.results as { n: number }[])[0].n } satisfies RepairsNow)
  }
  if (does === 'GET :id diff') {
    const row = await db.prepare('SELECT diff FROM weat_repairs WHERE id = ?').bind(id).first<{ diff: string | null }>()
    return row?.diff ? new Response(row.diff, { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' } }) : new Response('Not found', { status: 404 })
  }
  if (!['PUT plan', 'POST run', 'POST :id'].includes(does)) return new Response('Not found', { status: 404 })
  const why = await actOf(request, env, by)
  if (!why) return noReason()
  if (does === 'PUT plan') {
    const { isOn, usdADay } = await json()
    if (typeof isOn !== 'boolean' || !USD_A_DAY.some((n) => n === usdADay)) return bad('plan')
    const { isOn: was } = await planNow(db, now)
    const kept = <V>(v: V, preset: V) => (v === preset ? null : Number(v))
    await audited(db, why, [db.prepare('UPDATE weat_repair_plan SET is_on = ?, usd_a_day = ?, since = iif(?, ?, since)').bind(kept(isOn, REPAIR_DEFAULTS.isOn), kept(usdADay as number, REPAIR_DEFAULTS.usdADay), isOn && !was ? 1 : 0, now)], REPAIR_DEFAULTS)
    return Response.json({ ok: true })
  }
  if (does === 'POST run') {
    const [{ results }] = await audited(db, why, [db.prepare('UPDATE weat_repair_plan SET asked_at = ? WHERE NOT EXISTS (SELECT 1 FROM weat_repair_runs WHERE ended_at IS NULL) RETURNING id').bind(now)])
    return results.length ? Response.json({ ok: true }) : bad('running', 409)
  }
  const { act } = await json()
  if (!isRepairAct(act)) return bad('act')
  const row = await db.prepare(`SELECT ${REPAIR} WHERE id = ?`).bind(id).first<Row>()
  if (!row) return new Response('Not found', { status: 404 })
  if (!mayRepairAct(act, row.state) || (act === 'again' && cannotRepair(repairOf(row).issue))) return bad('state', 409)
  // (Begun again, it is of nothing that was made before.)
  const clears = act === 'again' ? ', cause = NULL, change = NULL, told = NULL, files = NULL, diff = NULL, checks = NULL, rev = NULL' : ''
  const [{ results }] = await audited(db, why, [db.prepare(`UPDATE weat_repairs SET state = ?, changed_at = ?${clears} WHERE id = ? AND state = ? RETURNING id`).bind(REPAIR_ACTS[act].to, now, id, row.state)])
  return results.length ? Response.json({ ok: true }) : bad('state', 409)
}

// ── What the script does ──

const byItself = (env: RepairsEnv, reason: string) => systemAct(env, 'schedule', reason, REPAIRER)

async function next(env: RepairsEnv, now: number, isAskedHere = false): Promise<{ do: 'repair'; repair: Repair; usd: number } | { do: 'replace'; repair: Repair } | { do: null }> {
  const { DB: db } = env
  // (It does one thing at a time, and asks when that is over: whatever is still being repaired was broken off. What it cost is not known.)
  await audited(db, await byItself(env, '修复程序中断'), [
    db.prepare('UPDATE weat_repair_plan SET seen_at = ?').bind(now),
    db.prepare(`UPDATE weat_repair_runs SET usd = usd + ?1 WHERE ended_at IS NULL AND EXISTS (SELECT 1 FROM weat_repairs WHERE state = 'making')`).bind(REPAIR_DEFAULTS.usdAnIssue),
    db.prepare(`UPDATE weat_repairs SET state = 'unfixed', told = '修复程序中断，费用按单项上限计入', usd = usd + ?1, changed_at = ?2 WHERE state = 'making'`).bind(REPAIR_DEFAULTS.usdAnIssue, now),
  ])
  const approved = await db.prepare(`SELECT ${REPAIR} WHERE state = 'approved' ORDER BY changed_at LIMIT 1`).first<Row>()
  if (approved) return { do: 'replace', repair: repairOf(approved) }
  const plan = await planNow(db, now)
  let run = plan.last && plan.last.ended_at === null ? plan.last : null
  if (!run) {
    if (!plan.isDue && !plan.isAsked && !isAskedHere) return { do: null }
    run = await begin(env, now, plan.isAsked ? '管理员要求立即运行' : isAskedHere ? '手动运行修复程序' : null)
  }
  const { results } = await db.prepare(`SELECT ${REPAIR} WHERE state = 'waiting'`).all<Row>()
  const waiting = results.map(repairOf).filter((r) => !cannotRepair(r.issue))
  const taken = (await db.prepare('SELECT COUNT(*) AS n FROM weat_repairs WHERE run = ?').bind(run.id).first<{ n: number }>())!.n
  const left = plan.usdADay - plan.usdToday
  const over = async (told: string | null) => {
    await audited(db, await byItself(env, '运行结束'), [db.prepare('UPDATE weat_repair_runs SET ended_at = ?, told = ? WHERE id = ?').bind(now, told, run.id)])
    return { do: null }
  }
  if (!waiting.length) return over(null)
  if (taken >= REPAIR_DEFAULTS.issuesARun) return over(`每次最多处理 ${REPAIR_DEFAULTS.issuesARun} 项，其余 ${waiting.length} 项待下次处理`)
  if (left < USD_LEAST) return over(`已达每日费用上限，其余 ${waiting.length} 项待下次处理`)
  const worst = waiting.toSorted((a, b) => badness(b.issue) - badness(a.issue))[0]
  const [{ results: begun }] = await audited(db, await byItself(env, '按影响大小开始修复'), [db.prepare(`UPDATE weat_repairs SET state = 'making', run = ?, changed_at = ? WHERE id = ? AND state = 'waiting' RETURNING id`).bind(run.id, now, worst.id)])
  // (An admin was quicker.)
  if (!begun.length) return next(env, now)
  return { do: 'repair', repair: { ...worst, state: 'making' }, usd: Math.min(REPAIR_DEFAULTS.usdAnIssue, left) }
}

/** What went wrong in the last day is put together, and written down as what there is to repair. `asked`: by whom it was wanted, at another time than its own. */
async function begin(env: RepairsEnv, now: number, asked: string | null): Promise<RunRow> {
  const { DB: db } = env
  const from = now - REPAIRS_LOOK_MS
  const [events, met, live] = await Promise.all([
    env.WEAT_AREAS.getByName(FIRST_AREA).events(from),
    errorsSince(db, from),
    db.prepare(`SELECT issue, MAX(changed_at) AS at FROM weat_repairs WHERE state = 'live' GROUP BY issue`).all<{ issue: string; at: number }>(),
  ])
  const said = [...events.flatMap((e) => (e.kind === 'error' ? [e.text] : [])), ...met.map((m) => m.text)].join('\n')
  const { results: known } = await db.prepare('SELECT username, name FROM users WHERE (length(username) > 1 AND instr(?1, username)) OR (length(name) > 1 AND instr(?1, name))').bind(said).all<{ username: string; name: string }>()
  const names = known.flatMap(({ username, name }) => [username, name]).filter((n) => n.length > 1)
  const since = new Map(live.results.map(({ issue, at }) => [issue, at]))
  const issues = issuesOf(events, met, names).flatMap((issue) => {
    const at = since.get(issue.id) ?? 0
    // (Repaired since: only what there was after that counts.)
    if (issue.firstAt > at) return [issue]
    return issuesOf(events.filter((e) => e.at > at), met.filter((m) => m.lastAt > at), names).filter(({ id }) => id === issue.id)
  })
  const [{ results }] = await audited<RunRow>(db, await byItself(env, asked ?? '每日夜间运行'), [
    db.prepare('INSERT INTO weat_repair_runs (is_asked, begun_at, found) VALUES (?, ?, ?) RETURNING *').bind(asked ? 1 : 0, now, issues.length),
    ...issues.slice(0, ISSUES_MOST).map((issue) => {
      const no = cannotRepair(issue)
      return db
        .prepare(
          `INSERT INTO weat_repairs (issue, title, facts, state, told, added_at, changed_at) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?6)
           ON CONFLICT (issue) WHERE state <> 'live' DO UPDATE SET facts = excluded.facts WHERE state IN ('waiting', 'unfixed', 'dropped')`,
        )
        .bind(issue.id, issueName(issue), JSON.stringify(issue), no ? 'unfixed' : 'waiting', no, now)
    }),
  ])
  return results[0]
}

const FROM = { ready: 'making', live: 'approved' } as const
const isText = (v: unknown, most = TEXT_MOST): v is string | null => v === null || (typeof v === 'string' && v.length <= most)
const isChecks = (v: unknown): v is Checks | null => {
  if (v === null) return true
  const { isTyped, passed, failed, broken } = (v ?? {}) as Record<string, unknown>
  return typeof isTyped === 'boolean' && Number.isInteger(passed) && Number.isInteger(failed) && Array.isArray(broken) && broken.length <= FILES_MOST && broken.every((b) => typeof b === 'string' && b.length <= TEXT_MOST)
}
async function done(env: RepairsEnv, id: number, { state, cause = null, change = null, told = null, files = null, diff = null, checks = null, rev = null, usd = 0 }: Record<string, unknown>) {
  const isFiles = files === null || (Array.isArray(files) && files.length <= FILES_MOST && files.every((f) => typeof f === 'string' && f.length <= 300))
  if (!isText(cause) || !isText(change) || !isText(told) || !isText(diff, DIFF_MOST) || !isFiles || !isChecks(checks) || (rev !== null && (typeof rev !== 'string' || !/^[0-9a-f]{40}$/.test(rev))) || typeof usd !== 'number' || !(usd >= 0 && usd < 1000)) return bad('done')
  const was = await env.DB.prepare('SELECT state FROM weat_repairs WHERE id = ?').bind(id).first<{ state: RepairState }>()
  if (!was) return new Response('Not found', { status: 404 })
  const from = state === 'unfixed' ? (was.state === 'approved' ? 'approved' : 'making') : FROM[state as keyof typeof FROM]
  if (!from || (state === 'ready' && !rev)) return bad('done')
  const reason = state === 'ready' ? '修复完成，待确认' : state === 'live' ? '已更新至测试站' : from === 'approved' ? '更新测试站失败' : '未能修复'
  const [{ results }] = await audited(env.DB, await byItself(env, reason), [
    env.DB
      .prepare(
        `UPDATE weat_repairs SET state = ?1, changed_at = ?2, cause = COALESCE(?3, cause), change = COALESCE(?4, change), told = ?5, files = COALESCE(?6, files), diff = COALESCE(?7, diff), checks = COALESCE(?8, checks), rev = COALESCE(?9, rev), usd = usd + ?10
         WHERE id = ?11 AND state = ?12 RETURNING id`,
      )
      .bind(state, Date.now(), cause, change, told, files && JSON.stringify(files), diff, checks && JSON.stringify(checks), rev, usd, id, from),
    env.DB.prepare('UPDATE weat_repair_runs SET usd = usd + ? WHERE id = (SELECT run FROM weat_repairs WHERE id = ? AND changes() > 0)').bind(usd, id),
  ])
  return results.length ? Response.json({ ok: true }) : bad('state', 409)
}
