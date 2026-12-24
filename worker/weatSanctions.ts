// What an admin has laid on a player in Weat (weatUsers.ts), in the database (migrations/0024): one banned is let into
// its world no more, one muted says nothing there. It holds until its time is over, or it is lifted; of each kind there
// is one at most, the last laid on.

import type { Sanction, SanctionKind, Sanctions } from '../src/weat/users'

const HOLDS = '(until IS NULL OR until > ?)'
export async function sanctionsOf(db: D1Database, id: string): Promise<Sanctions> {
  const { results } = await db.prepare(`SELECT kind, reason, until FROM weat_sanctions WHERE user_id = ? AND ${HOLDS}`).bind(id, Date.now()).all<Sanction & { kind: SanctionKind }>()
  return Object.fromEntries(results.map(({ kind, ...s }) => [kind, s]))
}
/** Those of everyone, by the account. */
export async function allSanctions(db: D1Database): Promise<Map<string, Sanctions>> {
  const { results } = await db.prepare(`SELECT user_id, kind, reason, until FROM weat_sanctions WHERE ${HOLDS}`).bind(Date.now()).all<Sanction & { user_id: string; kind: SanctionKind }>()
  const all = new Map<string, Sanctions>()
  for (const { user_id, kind, ...s } of results) all.set(user_id, { ...all.get(user_id), [kind]: s })
  return all
}
