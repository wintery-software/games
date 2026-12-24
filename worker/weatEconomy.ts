// What was changed of the numbers of Weat's economy (src/weat/economy.ts), in the database, one row each; all else is as by
// default, and what is as by default again has no row. Whoever changes one does it by the same act, `changeEconomy`, and only
// as far as it is theirs: a shop's owner their own shop's prices; an admin any; the site itself (`system`) any that no person
// has set. Once changed, the world hears of it, and tells every page in it.
//
//   GET  /api/weat/economy   { rows: EconomyKept[], canEdit }: to an admin all that was changed; to anyone else none
//   POST /api/weat/economy   { changes: EconomyChange[] }: all of them made, or none: { ok }; 400 if one is none that may
//                            be, 403 to someone whose it is not to set, 409 if one is no longer what it was seen to be
//                            (or, asked for by `system`, held by a person)
//
// Asked for by a player signed in, or by a script that acts as `system` (system.ts).

import { fieldOf, isEconomyValue } from '../src/weat/economyFields'
import { type Economy, type EconomyChange, economyDefault, economyFrom, type EconomyItem, type EconomyKept, type EconomyRow } from '../src/weat/economy'
import { FIRST_AREA } from '../src/weat/grid'
import { isAdmin, type AdminEnv } from './admin'
import { type Act, actOf, audited, noReason } from './audit'
import type { User } from './auth'
import { SYSTEM_ID } from './system'
import type { WeatArea } from './weat'

export async function economyKept(db: D1Database): Promise<Economy> {
  return economyFrom((await db.prepare('SELECT place, item, value FROM weat_economy').all<EconomyRow>()).results)
}

/** What each of these is by default, as the audit log asks for it (migrations/0033). */
export const economyDefaultsOf = (changes: readonly Pick<EconomyChange, 'place' | 'item'>[]) => Object.fromEntries(changes.map(({ place, item }) => [`${place}/${item}`, economyDefault(place, item as EconomyItem)]))

/** The changes, of the one argument: `{ by, isAll, changes }` as JSON; `preset`: what each is by default. */
const ASKED = `asked AS (SELECT ? AS json),
  c AS (SELECT j.value ->> 'place' AS place, j.value ->> 'item' AS item, j.value ->> 'value' AS value, j.value ->> 'was' AS was, j.value ->> 'preset' AS preset FROM asked, json_each(asked.json, '$.changes') j)`
/** Finds something only while all of them may be made: each is still what it was, and theirs to set. */
const MAY = `SELECT 1 FROM asked WHERE NOT EXISTS (
  SELECT 1 FROM c LEFT JOIN weat_economy e ON e.place = c.place AND e.item = c.item LEFT JOIN weat_shops s ON s.id = c.place
  WHERE iif(e.item IS NULL, c.preset, e.value) IS NOT c.was
    OR (json ->> 'by' = '${SYSTEM_ID}' AND e.is_held)
    OR (NOT json ->> 'isAll' AND s.owner_id IS NOT json ->> 'by'))`

/**
 * Makes all of the changes, or none; whether they were. `isAll`: whoever makes them may set any, not only what is their
 * shop's. `isHeld`: they are then not for `system` to change. `also`: what else is
 * so once they are made, in the same transaction, given the query that finds something only if they are, and its argument.
 */
export async function changeEconomy(
  db: D1Database,
  act: Act,
  isAll: boolean,
  changes: readonly EconomyChange[],
  { isHeld = act.actor !== SYSTEM_ID, also }: { isHeld?: boolean; also?: (isMade: string, asked: string) => D1PreparedStatement } = {},
): Promise<boolean> {
  const asked = JSON.stringify({ by: act.actor, isAll, changes: changes.map((c) => ({ ...c, preset: economyDefault(c.place, c.item as EconomyItem) })) })
  const done = await audited<{ item: string }>(
    db,
    act,
    [
      ...(also ? [also(`WITH ${ASKED} ${MAY}`, asked)] : []),
      db
        .prepare(
          `WITH ${ASKED}
           INSERT INTO weat_economy (place, item, value, is_held, set_by, set_at)
           SELECT place, item, value, ? AND value IS NOT preset, ?, ? FROM c WHERE EXISTS (${MAY})
           ON CONFLICT (place, item) DO UPDATE SET value = excluded.value, is_held = excluded.is_held, set_by = excluded.set_by, set_at = excluded.set_at
           RETURNING item`,
        )
        .bind(asked, isHeld ? 1 : 0, act.actor, act.at),
      // (Only what was written just now.)
      db.prepare(`WITH ${ASKED} DELETE FROM weat_economy WHERE set_by = ? AND set_at = ? AND (place, item) IN (SELECT place, item FROM c WHERE value IS preset)`).bind(asked, act.actor, act.at),
    ],
    economyDefaultsOf(changes),
  )
  return done.at(-2)!.results.length > 0
}

const CHANGES_MOST = 1000
/** What was asked for, if all of it may be so, and nothing twice. */
function changesOf(v: unknown): EconomyChange[] | null {
  if (!Array.isArray(v) || !v.length || v.length > CHANGES_MOST) return null
  const changes = v.map((c) => ({ place: c?.place, item: c?.item, value: c?.value, was: c?.was ?? null }) as EconomyChange)
  if (!changes.every((c) => isEconomyValue(c.place, c.item, c.value) && (c.was === null || typeof c.was === 'number'))) return null
  return new Set(changes.map((c) => `${c.place}/${c.item}`)).size === changes.length ? changes : null
}

export type EconomyEnv = AdminEnv & { WEAT_AREAS: DurableObjectNamespace<WeatArea> }
/** The world hears of what was changed. (Changed it is, whatever comes of this.) */
export const tellEconomy = (env: EconomyEnv) => env.WEAT_AREAS.getByName(FIRST_AREA).economyChanged().catch((e) => console.warn('economy:', e))

/** The answer to `request`, or null if it is not about this. */
export async function handleWeatEconomy(request: Request, env: EconomyEnv, by: User | typeof SYSTEM_ID): Promise<Response | null> {
  if (new URL(request.url).pathname !== '/api/weat/economy') return null
  const isAll = by === SYSTEM_ID || (await isAdmin(env, by))
  if (request.method === 'GET') {
    const { results } = isAll ? await env.DB.prepare('SELECT place, item, value, is_held FROM weat_economy').all<EconomyRow & { is_held: number }>() : { results: [] }
    return Response.json({ rows: results.map(({ is_held, ...row }) => ({ ...row, isHeld: !!is_held })) satisfies EconomyKept[], canEdit: isAll })
  }
  if (request.method !== 'POST') return new Response('Not found', { status: 404 })
  const { changes: asked } = ((await request.json().catch(() => null)) ?? {}) as { changes?: unknown }
  const changes = changesOf(asked)
  if (!changes) return Response.json({ error: 'changes' }, { status: 400 })
  const id = by === SYSTEM_ID ? by : by.id
  if (!isAll) {
    // (Whose shop it is, is asked again as they are made.)
    const { results } = await env.DB.prepare('SELECT id FROM weat_shops WHERE owner_id = ?').bind(id).all<{ id: string }>()
    if (!changes.every((c) => fieldOf(c.item as EconomyItem).mayOwn && results.some((s) => s.id === c.place))) return Response.json({ error: 'owner' }, { status: 403 })
  }
  const act = await actOf(request, env, by)
  if (!act) return noReason()
  if (!(await changeEconomy(env.DB, act, isAll, changes))) return Response.json({ error: 'changed' }, { status: 409 })
  await tellEconomy(env)
  return Response.json({ ok: true })
}
