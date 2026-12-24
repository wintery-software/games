// The prices of Weat's food following the real ones (src/weat/market.ts). Once a month `system` asks the US Bureau of
// Labor Statistics for its indexes, and changes each price by as many hundredths as its index has moved, by the same act
// as everyone else (weatEconomy.ts). A price a person has set stays as it is; one that would move by more than
// CHANGE_MOST waits for an admin to agree.
//
//   GET  /api/weat/market   { rows: MarketRow[], readAt, canEdit }: to an admin all of them; to anyone else none
//   POST /api/weat/market   { act: 'read' }, asked by `system`: { changed, waiting }, or 502 if nothing could be read;
//                           a MarketAct, by an admin: { ok }; 409 if there is no longer anything to do
//
// Asked for by a cron on the site (wrangler.toml), and on a local server, where none runs, by scripts/weat-market.mjs.

import { economyDefault, EVERYWHERE } from '../src/weat/economy'
import { CHANGE_MOST, FOLLOWED, type MarketRow, type Month, monthText, nextValue, type Series } from '../src/weat/market'
import type { GearKind } from '../src/weat/gear'
import { isAdmin } from './admin'
import { logIf } from './adminLog'
import type { User } from './auth'
import { SYSTEM_ID } from './system'
import { changeEconomy, type EconomyEnv, tellEconomy } from './weatEconomy'
import { gearTold } from './weatNames'

const BLS_URL = 'https://api.bls.gov/publicAPI/v1/timeseries/data/'
/** So many at a time it tells of, to one who has no key. */
const ASKED_MOST = 25
type Read = { status: string; message: string[]; Results?: { series: { seriesID: string; data: { year: string; period: string; value: string }[] }[] } }

/** The newest month there is of each index. */
async function readIndexes(series: readonly Series[]) {
  const newest = new Map<Series, { month: Month; level: number }>()
  for (let i = 0; i < series.length; i += ASKED_MOST) {
    const res = await fetch(BLS_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ seriesid: series.slice(i, i + ASKED_MOST).map((s) => `CUUR0000${s}`) }) })
    const read = res.ok ? ((await res.json()) as Read) : null
    if (read?.status !== 'REQUEST_SUCCEEDED' || !read.Results) throw new Error(`BLS ${res.status} ${read?.message?.join(' ') ?? ''}`)
    for (const { seriesID, data } of read.Results.series) {
      // (A month there is nothing of has a dash for its value; M13 is a year's average.)
      const [last] = data.filter((d) => /^M(0[1-9]|1[0-2])$/.test(d.period) && +d.value > 0).map((d) => ({ month: d.year + d.period, level: +d.value })).sort((a, b) => (a.month < b.month ? 1 : -1))
      if (last) newest.set(seriesID.slice(8) as Series, last)
    }
  }
  return newest
}

/** What is next is what it goes by. */
const GOES_ON = 'UPDATE weat_market SET month = next_month, level = next_level, next_month = NULL, next_level = NULL WHERE next_month IS NOT NULL'

const rowsOf = async (db: D1Database) =>
  (
    await db
      .prepare('SELECT m.item, m.series, m.month, m.level, m.next_month AS nextMonth, m.next_level AS nextLevel, e.value, e.item IS NULL AS isPreset, e.is_held AS isHeld, m.read_at AS readAt FROM weat_market m LEFT JOIN weat_economy e ON e.place = ? AND e.item = m.item ORDER BY m.rowid')
      .bind(EVERYWHERE)
      .all<Omit<MarketRow, 'isHeld'> & { isPreset: number; isHeld: number | null; readAt: number }>()
  ).results.map(({ isPreset, ...r }) => ({ ...r, value: isPreset ? economyDefault(EVERYWHERE, r.item) : r.value, isHeld: !!r.isHeld }))

type Waiting = MarketRow & { value: number; nextMonth: Month; nextLevel: number }
const isWaiting = <R extends MarketRow>(r: R): r is R & Waiting => r.nextMonth !== null && r.value !== null && !r.isHeld
const shareOf = (r: Waiting) => Math.abs(r.nextLevel / r.level - 1)

/** Changes these prices as their indexes have moved; whether they were. */
const take = (db: D1Database, by: string, rows: readonly Waiting[]) =>
  changeEconomy(
    db,
    by,
    true,
    rows.map((r) => ({ place: EVERYWHERE, item: r.item, value: nextValue(r), was: r.value })),
    {
      isHeld: false,
      why: `依据 ${[...new Set(rows.map((r) => r.nextMonth))].sort().map(monthText).join('、')}物价：`,
      also: (isMade, asked) =>
        db.prepare(`${GOES_ON} AND (item, next_month) IN (SELECT value ->> 'item', value ->> 'nextMonth' FROM json_each(?)) AND EXISTS (${isMade})`).bind(JSON.stringify(rows), asked),
    },
  )

/** Reads the indexes, and changes the prices by them; how many were, and how many wait to be agreed to. */
export async function followMarket(env: EconomyEnv) {
  const newest = await readIndexes([...new Set(Object.values(FOLLOWED))])
  const read = Object.entries(FOLLOWED).flatMap(([item, series]) => (newest.has(series) ? [{ item, series, ...newest.get(series)! }] : []))
  await env.DB.batch([
    // (A thing that is new here, or goes by another index than it did, goes by this month from now on.)
    env.DB.prepare(
      `INSERT INTO weat_market (item, series, month, level, read_at)
       SELECT value ->> 'item', value ->> 'series', value ->> 'month', value ->> 'level', ? FROM json_each(?) WHERE true
       ON CONFLICT (item) DO UPDATE SET
         series = excluded.series,
         month = iif(series = excluded.series, month, excluded.month),
         level = iif(series = excluded.series, level, excluded.level),
         next_month = iif(series = excluded.series AND excluded.month > month, excluded.month, NULL),
         next_level = iif(series = excluded.series AND excluded.month > month, excluded.level, NULL),
         read_at = excluded.read_at`,
    ).bind(Date.now(), JSON.stringify(read)),
    // What does not move, or is not for it to change, has nothing to wait for.
    env.DB.prepare(`${GOES_ON} AND (next_level = level OR item IN (SELECT item FROM weat_economy WHERE place = ? AND (value IS NULL OR is_held)))`).bind(EVERYWHERE),
  ])
  const waiting = (await rowsOf(env.DB)).filter(isWaiting)
  const now = waiting.filter((r) => shareOf(r) <= CHANGE_MOST)
  // (Should one have been changed since it was looked at, all of them wait for the next time.)
  const isTaken = now.length > 0 && (await take(env.DB, SYSTEM_ID, now))
  if (isTaken) await tellEconomy(env)
  return { changed: isTaken ? now.length : 0, waiting: waiting.length - (isTaken ? now.length : 0) }
}

/** What an admin decides of one thing; whether there was still anything to. */
async function decide(env: EconomyEnv, by: string, { act, item, month }: { act?: unknown; item: GearKind; month?: unknown }): Promise<boolean> {
  const db = env.DB
  const done = async (what: string, isSo: string, args: unknown[], ...then: D1PreparedStatement[]) => {
    const [log] = await db.batch([logIf(db, { by, task: 'market', detail: `${gearTold(item)}：${what}`, at: Date.now() }, isSo, ...args), ...then])
    return log.meta.changes > 0
  }
  if (act === 'take') {
    const row = (await rowsOf(db)).filter(isWaiting).find((r) => r.item === item && r.nextMonth === month)
    if (!row || !(await take(db, by, [row]))) return false
    await tellEconomy(env)
    return true
  }
  if (act === 'leave' && typeof month === 'string') {
    return done(`忽略 ${monthText(month)}物价`, 'SELECT 1 FROM weat_market WHERE item = ? AND next_month = ?', [item, month], db.prepare(`${GOES_ON} AND item = ? AND next_month = ?`).bind(item, month))
  }
  if (act !== 'follow' && act !== 'hold') return false
  const isHeld = act === 'hold' ? 1 : 0
  const preset = economyDefault(EVERYWHERE, item)
  // (Followed again, it goes on from what it costs now.)
  return done(
    isHeld ? '停止跟随' : '开始跟随',
    'SELECT 1 WHERE EXISTS (SELECT 1 FROM weat_economy WHERE place = ? AND item = ? AND is_held) <> ?',
    [EVERYWHERE, item, isHeld],
    // (Held at what it is by default, it has a row that says so; followed again, it needs none.)
    isHeld
      ? db.prepare('INSERT INTO weat_economy (place, item, value, is_held, set_by, set_at) VALUES (?, ?, ?, 1, ?, ?) ON CONFLICT (place, item) DO UPDATE SET is_held = 1').bind(EVERYWHERE, item, preset, by, Date.now())
      : db.prepare('UPDATE weat_economy SET is_held = 0 WHERE place = ? AND item = ?').bind(EVERYWHERE, item),
    db.prepare('DELETE FROM weat_economy WHERE place = ? AND item = ? AND NOT is_held AND value IS ?').bind(EVERYWHERE, item, preset),
    db.prepare(`${GOES_ON} AND item = ?`).bind(item),
  )
}

/** The answer to `request`, or null if it is not about this. */
export async function handleWeatMarket(request: Request, env: EconomyEnv, by: User | typeof SYSTEM_ID): Promise<Response | null> {
  if (new URL(request.url).pathname !== '/api/weat/market') return null
  const canEdit = by !== SYSTEM_ID && (await isAdmin(env, by))
  if (request.method === 'GET') {
    const rows = canEdit ? await rowsOf(env.DB) : []
    return Response.json({ rows, readAt: rows.length ? Math.max(...rows.map((r) => r.readAt)) : null, canEdit })
  }
  if (request.method !== 'POST') return new Response('Not found', { status: 404 })
  const asked = ((await request.json().catch(() => null)) ?? {}) as { act?: unknown; item?: unknown; month?: unknown }
  if (by === SYSTEM_ID) {
    if (asked.act !== 'read') return Response.json({ error: 'act' }, { status: 400 })
    return followMarket(env).then(
      (done) => Response.json(done),
      (e) => (console.warn('market:', e), Response.json({ error: 'read' }, { status: 502 })),
    )
  }
  if (!canEdit) return Response.json({ error: 'admin' }, { status: 403 })
  if (typeof asked.item !== 'string' || !Object.hasOwn(FOLLOWED, asked.item)) return Response.json({ error: 'item' }, { status: 400 })
  return (await decide(env, by.id, { ...asked, item: asked.item as GearKind })) ? Response.json({ ok: true }) : Response.json({ error: 'changed' }, { status: 409 })
}
