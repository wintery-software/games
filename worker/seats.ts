// An account's chips at the card room's tables: those it brings to one as it sits down there, taken from its own into
// its seat (the `seats` table), and given back as it gets up. It may sit at one table of each game at once.
// `at` names a table: its game, as the Worker's address names it, then its code (`doudizhu:ABC123`).
// A player who would sit at one while their account sits at another of the same game may give that seat up from here
// (releaseElsewhere).

import { CLAIMS } from '../src/cards/chips'

import type { BlackjackTable } from './blackjack'
import type { DoudizhuTable } from './doudizhu'
import type { GandengyanTable } from './gandengyan'

export const BLACKJACK_AT = 'blackjack:'
export const DOUDIZHU_AT = 'doudizhu:'
export const GANDENGYAN_AT = 'gandengyan:'
export const GANDENGYAN_CLASSIC_AT = 'gandengyan-classic:'

export type SeatsEnv = {
  DB: D1Database
  BLACKJACK_TABLES: DurableObjectNamespace<BlackjackTable>
  DOUDIZHU_TABLES: DurableObjectNamespace<DoudizhuTable>
  GANDENGYAN_TABLES: DurableObjectNamespace<GandengyanTable>
}

/** The game and the code of the table `at`. */
function parts(at: string) {
  const i = at.indexOf(':')
  return { game: at.slice(0, i), code: at.slice(i + 1) }
}

/** The page of the table `at`. */
export function pageOf(at: string) {
  const { game, code } = parts(at)
  return `/cards/${game === 'gandengyan-classic' ? 'gandengyan/classic' : game}/?table=${code}`
}

/** The table `at` names. */
function tableAt(env: SeatsEnv, at: string) {
  const { game, code } = parts(at)
  if (game === 'doudizhu') return env.DOUDIZHU_TABLES.getByName(code)
  if (game === 'gandengyan') return env.GANDENGYAN_TABLES.getByName(code)
  if (game === 'gandengyan-classic') return gandengyanClassicTable(env, code)
  return env.BLACKJACK_TABLES.getByName(code)
}

/** A classic gan deng yan table by its code: the same kind of object, under a name of its own, so its codes are apart from the others'. */
export function gandengyanClassicTable(env: Pick<SeatsEnv, 'GANDENGYAN_TABLES'>, code: string) {
  return env.GANDENGYAN_TABLES.getByName(GANDENGYAN_CLASSIC_AT + code)
}

/** The code of the table of this game the account sits at, and the chips there; null for none. */
const seatIn = (env: SeatsEnv, id: string, game: string) => env.DB.prepare('SELECT code, chips FROM seats WHERE user_id = ? AND game = ?').bind(id, game).first<{ code: string; chips: number }>()

/**
 * How a player's seat is given up (each table's `release`, and its player's 退出游戏): with none of their
 * chips in play, up at once (`stand`); in play with no other player here in it to wait for, the round played
 * out at once and settled, then up (`playOut`); in play with others, up once the round is over (`later`),
 * the table playing for them meanwhile.
 */
export type Release = 'stand' | 'playOut' | 'later'

export const releaseWay = (inPlay: boolean, othersHere: boolean): Release => (!inPlay ? 'stand' : othersHere ? 'later' : 'playOut')

/**
 * For the account to sit at the table `at` (留在本桌): its seat at any other table of the game given up (see Release).
 * Null once it is free to sit here; else the table it is still at, till the round there is over.
 */
export async function releaseElsewhere(env: SeatsEnv, at: string, id: string): Promise<string | null> {
  const { game, code } = parts(at)
  const seat = await seatIn(env, id, game)
  if (!seat || seat.code === code) return null
  const from = `${game}:${seat.code}`
  return (await tableAt(env, from).release(id)) ? null : from
}

/**
 * The account sat at the table `at`, with the chips it brings (`bring`, all of its own if not said, as many as it has
 * if fewer): its chips there, those it sat there with already if it does; or, if it sits at another table of the game
 * still, that table (an account sat at a table that has no seat for it any more is taken from it, its chips back);
 * null for no account, or another seat taken meanwhile.
 */
export async function checkOut(env: SeatsEnv, at: string, id: string, bring?: number): Promise<number | { elsewhere: string } | null> {
  const db = env.DB
  const { game, code } = parts(at)
  const seat = await seatIn(env, id, game)
  if (seat?.code === code) return seat.chips
  if (seat && (await tableAt(env, `${game}:${seat.code}`).back(id))) return { elsewhere: `${game}:${seat.code}` }
  const most = Number.isSafeInteger(bring) && bring! >= 0 ? bring! : Number.MAX_SAFE_INTEGER
  // All or nothing: a seat at this game taken meanwhile fails the insert, and nothing is changed.
  const done = await db
    .batch<{ chips: number }>([
      db.prepare('UPDATE users SET chips = chips + COALESCE((SELECT chips FROM seats WHERE user_id = ?1 AND game = ?2 AND code = ?3), 0) WHERE id = ?1').bind(id, game, seat?.code ?? null),
      db.prepare('DELETE FROM seats WHERE user_id = ?1 AND game = ?2 AND code IS ?3').bind(id, game, seat?.code ?? null),
      db.prepare('INSERT INTO seats (user_id, game, code, chips) SELECT id, ?2, ?3, MIN(?4, chips) FROM users WHERE id = ?1').bind(id, game, code, most),
      db.prepare('UPDATE users SET chips = chips - (SELECT chips FROM seats WHERE user_id = ?1 AND game = ?2) WHERE id = ?1').bind(id, game),
      db.prepare('SELECT chips FROM seats WHERE user_id = ? AND game = ?').bind(id, game),
    ])
    .catch(() => null)
  return done?.[4].results[0]?.chips ?? null
}

/** The chips back to the account, which leaves the table `at`. */
export async function checkIn(env: SeatsEnv, at: string, id: string, chips: number) {
  const { game, code } = parts(at)
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET chips = chips + ?4 WHERE id = ?1 AND EXISTS (SELECT 1 FROM seats WHERE user_id = ?1 AND game = ?2 AND code = ?3)').bind(id, game, code, chips),
    env.DB.prepare('DELETE FROM seats WHERE user_id = ? AND game = ? AND code = ?').bind(id, game, code),
  ])
}

/** The account's chips at the table `at` written, while it sits there. */
export function writeChips(env: SeatsEnv, at: string, id: string, chips: number) {
  const { game, code } = parts(at)
  return env.DB.prepare('UPDATE seats SET chips = ? WHERE user_id = ? AND game = ? AND code = ?').bind(chips, id, game, code)
}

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

/** The account's chips (its own) and the code of the table of `game` it sits at, if any; null for no account. */
const whereIs = (env: SeatsEnv, id: string, game: string) =>
  env.DB.prepare('SELECT u.chips, s.code FROM users u LEFT JOIN seats s ON s.user_id = u.id AND s.game = ?2 WHERE u.id = ?1').bind(id, game).first<{ chips: number; code: string | null }>()

/** The account's chips in `game`, as the dev panel sees them (DevChips); null for no account, or one at a table that has no seat for it any more. */
export async function devChips(env: SeatsEnv, id: string, game: string): Promise<DevChips | null> {
  const row = await whereIs(env, id, game)
  if (!row) return null
  return row.code ? tableAt(env, `${game}:${row.code}`).devChips(id) : { chips: row.chips, floor: 0 }
}

/**
 * The account's chips in `game` changed (the dev panel), at any time, never below what the game being played needs (DevChips):
 * while it sits at a table of the game, the seat's (the table's `changeChips`), which the table writes itself; else its own.
 * Null for no account, or one at a table that has no seat for it any more.
 */
export async function changeChips(env: SeatsEnv, id: string, change: ChipsChange, game: string): Promise<DevChips | null> {
  const row = await whereIs(env, id, game)
  if (!row) return null
  if (row.code) return tableAt(env, `${game}:${row.code}`).changeChips(id, change)
  const done = await env.DB.prepare('UPDATE users SET chips = MIN(?3, MAX(0, COALESCE(?1, chips + ?2))) WHERE id = ?4 RETURNING chips')
    .bind('set' in change ? change.set : null, 'add' in change ? change.add : 0, CHIPS_MAX, id)
    .first<{ chips: number }>()
  return done ? { chips: done.chips, floor: 0 } : null
}
