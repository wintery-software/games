// An account's chips at the card room's tables: taken from the account as it sits down at one (the
// account is then at that table, `users.at`, and can sit at no other), and given back as it gets up.
// `at` names the table: a blackjack table by its code, a dou dizhu table by its code after DOUDIZHU_AT (`ddz:`), a
// gan deng yan table by its code after GANDENGYAN_AT, and a classic one (no skill cards) after GANDENGYAN_CLASSIC_AT.
// A player who would sit at one while their account is at another may give that seat up from here
// (releaseElsewhere).

import { CLAIMS } from '../src/cards/chips'

import type { BlackjackTable } from './blackjack'
import type { DoudizhuTable } from './doudizhu'
import type { GandengyanTable } from './gandengyan'

export const DOUDIZHU_AT = 'ddz:'
export const GANDENGYAN_AT = 'gandengyan:'
export const GANDENGYAN_CLASSIC_AT = 'gandengyan-classic:'

export type SeatsEnv = {
  DB: D1Database
  BLACKJACK_TABLES: DurableObjectNamespace<BlackjackTable>
  DOUDIZHU_TABLES: DurableObjectNamespace<DoudizhuTable>
  GANDENGYAN_TABLES: DurableObjectNamespace<GandengyanTable>
}

/** The page of the table `at`. */
export function pageOf(at: string) {
  if (at.startsWith(DOUDIZHU_AT)) return `/cards/doudizhu/?table=${at.slice(DOUDIZHU_AT.length)}`
  if (at.startsWith(GANDENGYAN_AT)) return `/cards/gandengyan/?table=${at.slice(GANDENGYAN_AT.length)}`
  if (at.startsWith(GANDENGYAN_CLASSIC_AT)) return `/cards/gandengyan/classic/?table=${at.slice(GANDENGYAN_CLASSIC_AT.length)}`
  return `/cards/blackjack/?table=${at}`
}

/** The table `at` names. */
function tableAt(env: SeatsEnv, at: string) {
  if (at.startsWith(DOUDIZHU_AT)) return env.DOUDIZHU_TABLES.getByName(at.slice(DOUDIZHU_AT.length))
  if (at.startsWith(GANDENGYAN_AT)) return env.GANDENGYAN_TABLES.getByName(at.slice(GANDENGYAN_AT.length))
  if (at.startsWith(GANDENGYAN_CLASSIC_AT)) return gandengyanClassicTable(env, at.slice(GANDENGYAN_CLASSIC_AT.length))
  return env.BLACKJACK_TABLES.getByName(at)
}

/** A classic gan deng yan table by its code: the same kind of object, under a name of its own, so its codes are apart from the others'. */
export function gandengyanClassicTable(env: Pick<SeatsEnv, 'GANDENGYAN_TABLES'>, code: string) {
  return env.GANDENGYAN_TABLES.getByName(GANDENGYAN_CLASSIC_AT + code)
}

/** Whether the account still has a seat at the table `at`. */
function seatedAt(env: SeatsEnv, at: string, id: string) {
  return tableAt(env, at).back(id)
}

/**
 * How a player's seat is given up (each table's `release`, and its player's 退出游戏): with none of their
 * chips in play, up at once (`stand`); in play with no other player here in it to wait for, the round played
 * out at once and settled, then up (`playOut`); in play with others, up once the round is over (`later`),
 * the table playing for them meanwhile.
 */
export type Release = 'stand' | 'playOut' | 'later'

export const releaseWay = (inPlay: boolean, othersHere: boolean): Release => (!inPlay ? 'stand' : othersHere ? 'later' : 'playOut')

/**
 * For the account to sit at the table `at` (留在本桌): its seat at any other table given up (see Release).
 * Null once it is free to sit here; else the table it is still at, till the round there is over.
 */
export async function releaseElsewhere(env: SeatsEnv, at: string, id: string): Promise<string | null> {
  const row = await env.DB.prepare('SELECT at FROM users WHERE id = ?').bind(id).first<{ at: string | null }>()
  if (!row?.at || row.at === at) return null
  const from = row.at
  const up = await tableAt(env, from).release(id)
  return up ? null : from
}

/**
 * The account's chips, now at the table `at`; or, if it sits at another table still, that table's
 * page (an account at a table it has no seat at any more is taken from it); null for no account.
 */
export async function checkOut(env: SeatsEnv, at: string, id: string): Promise<number | { elsewhere: string } | null> {
  const db = env.DB
  const take = (from: string | null) => db.prepare('UPDATE users SET at = ? WHERE id = ? AND at IS ? RETURNING chips').bind(at, id, from).first<{ chips: number }>()
  const row = await db.prepare('SELECT at FROM users WHERE id = ?').bind(id).first<{ at: string | null }>()
  if (!row) return null
  if (row.at && row.at !== at && (await seatedAt(env, row.at, id))) return { elsewhere: row.at }
  return (await take(row.at))?.chips ?? null
}

/** The chips back to the account, which leaves the table `at`. */
export async function checkIn(env: SeatsEnv, at: string, id: string, chips: number) {
  await env.DB.prepare('UPDATE users SET chips = ?, at = NULL WHERE id = ? AND at = ?').bind(chips, id, at).run()
}

/** The account's chips written, while it is at the table `at`. */
export const writeChips = (env: SeatsEnv, at: string, id: string, chips: number) => env.DB.prepare('UPDATE users SET chips = ? WHERE id = ? AND at = ?').bind(chips, id, at)

/**
 * The account given chips again (领取), having run out: one of its CLAIMS taken, if it has one left. How many it has
 * taken now; null for none left. (The table gives the chips: they are its while the account sits there.)
 */
export async function claim(env: SeatsEnv, id: string) {
  const row = await env.DB.prepare('UPDATE users SET claims = claims + 1 WHERE id = ? AND claims < ? RETURNING claims').bind(id, CLAIMS).first<{ claims: number }>()
  return row?.claims ?? null
}

/** The claim given back: the chips were not given after all. */
export async function unclaim(env: SeatsEnv, id: string) {
  await env.DB.prepare('UPDATE users SET claims = claims - 1 WHERE id = ? AND claims > 0').bind(id).run()
}

// ── The dev panel's chips ────────────────────────────────────────────────────

/** The most chips the dev panel gives an account: ten of the largest chip ($1B), one stack of them on the table. */
export const CHIPS_MAX = 10_000_000_000

/** An account's chips changed by hand (the dev panel, on a local server): set to a number, or added to (taken off, below 0). */
export type ChipsChange = { set: number } | { add: number }

/** The change of chips a request's body asks for (one whole number, `set` or `add`); null if it is not one. */
export function chipsChange(body: unknown): ChipsChange | null {
  const { set, add } = (body && typeof body === 'object' ? body : {}) as { set?: unknown; add?: unknown }
  if (Number.isSafeInteger(set) && add === undefined) return { set: set as number }
  if (Number.isSafeInteger(add) && set === undefined) return { add: add as number }
  return null
}

/**
 * An account's chips as the dev panel sees them: where they are now (at a table, the seat's), and the fewest it may
 * leave there (`floor`): what the game being played needs (each table's `devChips`), 0 away from the tables.
 */
export type DevChips = { chips: number; floor: number }

/** The chips after the change: a whole number, from `floor` (0 if none) to CHIPS_MAX. */
export const chipsAfter = (chips: number, change: ChipsChange, floor = 0) => Math.min(CHIPS_MAX, Math.max(floor, 0, 'set' in change ? change.set : chips + change.add))

/** The table the account sits at, if any; null for no account. */
async function whereIs(env: SeatsEnv, id: string) {
  return await env.DB.prepare('SELECT chips, at FROM users WHERE id = ?').bind(id).first<{ chips: number; at: string | null }>()
}

/** The account's chips, as the dev panel sees them (DevChips); null for no account, or one at a table that has no seat for it any more. */
export async function devChips(env: SeatsEnv, id: string): Promise<DevChips | null> {
  const row = await whereIs(env, id)
  if (!row) return null
  return row.at ? tableAt(env, row.at).devChips(id) : { chips: row.chips, floor: 0 }
}

/**
 * The account's chips changed (the dev panel), at any time, never below what the game being played needs (DevChips):
 * where they are, the account's own, or, while it sits at a table, the seat's (the table's `changeChips`), which the
 * table writes back to the account itself. Null for no account, or one at a table that has no seat for it any more.
 */
export async function changeChips(env: SeatsEnv, id: string, change: ChipsChange): Promise<DevChips | null> {
  const row = await whereIs(env, id)
  if (!row) return null
  if (row.at) return tableAt(env, row.at).changeChips(id, change)
  // (Not if it sat down at a table meanwhile: that table has the chips now.)
  const done = await env.DB.prepare('UPDATE users SET chips = ? WHERE id = ? AND at IS NULL RETURNING chips').bind(chipsAfter(row.chips, change), id).first<{ chips: number }>()
  return done ? { chips: done.chips, floor: 0 } : null
}
