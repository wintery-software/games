// An account's chips at the card room's tables: taken from the account as it sits down at one (the
// account is then at that table, `users.at`, and can sit at no other), and given back as it gets up.
// `at` names the table: a blackjack table by its code, a dou dizhu table by its code after DDZ.
// A player who would sit at one while their account is at another may give that seat up from here
// (releaseElsewhere).

import type { CardTable } from './cards'
import type { DdzTable } from './doudizhu'

export const DDZ = 'ddz:'

export type SeatsEnv = { DB: D1Database; TABLES: DurableObjectNamespace<CardTable>; DDZ: DurableObjectNamespace<DdzTable> }

/** The page of the table `at`. */
export const pageOf = (at: string) => (at.startsWith(DDZ) ? `/cards/doudizhu/?table=${at.slice(DDZ.length)}` : `/cards/blackjack/?table=${at}`)

/** Whether the account still has a seat at the table `at`. */
function seatedAt(env: SeatsEnv, at: string, id: string) {
  return at.startsWith(DDZ) ? env.DDZ.getByName(at.slice(DDZ.length)).back(id) : env.TABLES.getByName(at).back(id)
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
  const up = await (from.startsWith(DDZ) ? env.DDZ.getByName(from.slice(DDZ.length)).release(id) : env.TABLES.getByName(from).release(id))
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
