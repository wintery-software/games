// Friends, in the database (migrations/0035): each change one statement, with what it depends on asked in it, so that of two
// made at once neither is lost, nor made on what is no longer so.

import { type Friend, type FriendAct, type FriendNo, FRIENDS_MAX, type FriendsNow, type Whom } from '../src/shared/friends'
import { cleanUsername } from './auth'
import { SYSTEM_ID } from './system'

/** ?1 has room for one more: friends, and those they have asked. */
const HAS_ROOM = `(SELECT COUNT(*) FROM friends WHERE (low_id = ?1 OR high_id = ?1) AND (since IS NOT NULL OR asked_by = ?1)) < ${FRIENDS_MAX}`
/** The two of ?1 and ?2. */
const THE_TWO = 'low_id = min(?1, ?2) AND high_id = max(?1, ?2)'

type Asked = { /** Whoever was meant, if there is such an account. */ id: string | null; no: FriendNo | null }

/** Asks another to be friends; one who has asked already is a friend from now on. */
export async function befriend(db: D1Database, me: string, whom: Whom): Promise<Asked> {
  const [column, value] = 'id' in whom ? (['id', whom.id] as const) : (['username', cleanUsername(whom.username)] as const)
  if (!value) return { id: null, no: 'unknown' }
  const done = await db
    .prepare(
      `INSERT INTO friends (low_id, high_id, asked_by, asked_at)
       SELECT min(id, ?1), max(id, ?1), ?1, ?3 FROM users WHERE ${column} = ?2 AND id NOT IN (?1, ?4) AND ${HAS_ROOM}
       ON CONFLICT (low_id, high_id) DO UPDATE SET since = ?3 WHERE since IS NULL AND asked_by <> excluded.asked_by
       RETURNING low_id, high_id`,
    )
    .bind(me, value, Date.now(), SYSTEM_ID)
    .first<{ low_id: string; high_id: string }>()
  if (done) return { id: done.low_id === me ? done.high_id : done.low_id, no: null }
  // Nothing was done: why.
  const other = await db
    .prepare(`SELECT u.id, f.asked_by, f.since FROM users u LEFT JOIN friends f ON f.low_id = min(u.id, ?1) AND f.high_id = max(u.id, ?1) WHERE u.${column} = ?2 AND u.id <> ?3`)
    .bind(me, value, SYSTEM_ID)
    .first<{ id: string; asked_by: string | null; since: number | null }>()
  if (!other) return { id: null, no: 'unknown' }
  const no = other.id === me ? 'self' : other.since !== null ? 'already' : other.asked_by === me ? 'asked' : 'full'
  return { id: other.id, no }
}

/** Does it, if it can still be done; else why not. */
export async function actOnFriend(db: D1Database, me: string, other: string, act: FriendAct): Promise<FriendNo | null> {
  if (act !== 'accept') {
    await db.prepare(`DELETE FROM friends WHERE ${THE_TWO} AND since IS ${act === 'drop' ? '' : 'NOT'} NULL`).bind(me, other).run()
    return null
  }
  const done = await db.prepare(`UPDATE friends SET since = ?3 WHERE ${THE_TWO} AND since IS NULL AND asked_by = ?2 AND ${HAS_ROOM} RETURNING since`).bind(me, other, Date.now()).first()
  if (done) return null
  // (Taken back meanwhile, there is nothing to tell: the list shows it.)
  return (await db.prepare(`SELECT 1 FROM friends WHERE ${THE_TWO} AND since IS NULL AND asked_by = ?2`).bind(me, other).first()) ? 'full' : null
}

export async function friendsOf(db: D1Database, me: string): Promise<FriendsNow> {
  const { results } = await db
    .prepare(
      `SELECT u.id, u.username, u.name, f.asked_by, f.since FROM friends f JOIN users u ON u.id = CASE f.low_id WHEN ?1 THEN f.high_id ELSE f.low_id END
       WHERE f.low_id = ?1 OR f.high_id = ?1 ORDER BY u.name, u.username`,
    )
    .bind(me)
    .all<Friend & { asked_by: string; since: number | null }>()
  const now: FriendsNow = { friends: [], asking: [], asked: [] }
  for (const { asked_by, since, ...friend } of results) now[since !== null ? 'friends' : asked_by === me ? 'asked' : 'asking'].push(friend)
  return now
}
