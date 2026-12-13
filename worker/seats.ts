// An account's chips at the card room's tables: taken from the account as it sits down at one (the
// account is then at that table, `users.at`, and can sit at no other), and given back as it gets up.
// `at` names the table: a blackjack table by its code, a dou dizhu table by its code after DDZ.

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
