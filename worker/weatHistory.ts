// What an area of Weat (weat.ts) has written down of its players, in its own SQLite beside the rest it keeps: their
// notes (src/weat/notes.ts), and each time they were there, on what device. Read by the admin page (weatUsers.ts).

import type { Note, Noted } from '../src/weat/notes'
import { beforePage, type Paged } from '../src/shared/paging'
import { DAY_MS, type Stretch } from '../src/shared/timeRange'
import { HISTORY_KEPT_DAYS, HISTORY_KINDS, HISTORY_PAGE, type HistoryKind, type Kept, type Visit } from '../src/weat/users'

/** As much of the object's `sql` as is asked of it. */
export type Sql = { exec(query: string, ...args: (string | number | null)[]): { toArray(): Record<string, unknown>[] } }

const KEPT_MS = HISTORY_KEPT_DAYS * DAY_MS
const VISITS_SHOWN = 10
/** Back on the same device so soon (ms), it is one visit still. */
const SAME_VISIT_MS = 2 * 60_000

/** What a browser runs on, and which it is: no more is kept of its name for itself. */
export function deviceOf(agent: string) {
  const find = (names: readonly (readonly [string, RegExp])[]) => names.find(([, is]) => is.test(agent))?.[0]
  const on = find([['iPhone', /iPhone/], ['iPad', /iPad/], ['Android', /Android/], ['Windows', /Windows/], ['Mac', /Macintosh/], ['Linux', /Linux/]])
  const by = find([['Edge', /Edg/], ['Firefox', /Firefox|FxiOS/], ['Chrome', /Chrome|CriOS/], ['Safari', /Safari/]])
  return [on, by].filter(Boolean).join(' · ') || '未知设备'
}

export class History {
  /** The visit each player who is there is on. */
  private on = new Map<string, number>()

  constructor(
    private sql: Sql,
    now: number,
  ) {
    sql.exec('CREATE TABLE IF NOT EXISTS notes (no INTEGER PRIMARY KEY, player TEXT NOT NULL, kind TEXT NOT NULL, at INTEGER NOT NULL, note TEXT NOT NULL)')
    sql.exec('CREATE INDEX IF NOT EXISTS notes_player ON notes (player, no)')
    sql.exec('CREATE TABLE IF NOT EXISTS visits (no INTEGER PRIMARY KEY, player TEXT NOT NULL, device TEXT NOT NULL, came_at INTEGER NOT NULL, seen_at INTEGER NOT NULL)')
    sql.exec('CREATE INDEX IF NOT EXISTS visits_player ON visits (player, no)')
    sql.exec('DELETE FROM notes WHERE at < ?', now - KEPT_MS)
    // (Each player's last stays: it tells when they were there.)
    sql.exec('DELETE FROM visits WHERE seen_at < ? AND no NOT IN (SELECT MAX(no) FROM visits GROUP BY player)', now - KEPT_MS)
  }

  write(notes: readonly Note[]) {
    for (const { id, at, ...note } of notes) this.sql.exec('INSERT INTO notes (player, kind, at, note) VALUES (?, ?, ?, ?)', id, note.is, at, JSON.stringify(note))
  }
  came(player: string, device: string, now: number) {
    const [last] = this.sql.exec('SELECT no, device, seen_at FROM visits WHERE player = ? ORDER BY no DESC LIMIT 1', player).toArray()
    const isSame = last?.device === device && (last.seen_at as number) > now - SAME_VISIT_MS
    const [{ no }] = isSame ? [last] : this.sql.exec('INSERT INTO visits (player, device, came_at, seen_at) VALUES (?, ?, ?, ?) RETURNING no', player, device, now, now).toArray()
    this.on.set(player, no as number)
    this.seen(now, player)
  }
  /** Those who are there are there still; or that one. */
  seen(now: number, player?: string) {
    for (const [id, no] of this.on) if (!player || id === player) this.sql.exec('UPDATE visits SET seen_at = ? WHERE no = ?', now, no)
  }
  went(player: string, now: number) {
    this.seen(now, player)
    this.on.delete(player)
  }

  /** Of a player in that time, the last first. */
  notesOf(player: string, of: HistoryKind, { from, to }: Stretch, page = 1): Paged<Kept> {
    const [one, other = one] = HISTORY_KINDS[of] as readonly string[]
    const which = 'FROM notes WHERE player = ? AND kind IN (?, ?) AND at >= ? AND at < ?'
    const asked = [player, one, other, from, to]
    const rows = this.sql.exec(`SELECT no, at, note ${which} ORDER BY no DESC LIMIT ? OFFSET ?`, ...asked, HISTORY_PAGE, beforePage(page, HISTORY_PAGE)).toArray()
    const [{ n }] = this.sql.exec(`SELECT COUNT(*) AS n ${which}`, ...asked).toArray()
    return { rows: rows.map(({ no, at, note }) => ({ ...(JSON.parse(note as string) as Noted), no: no as number, at: at as number })), total: n as number }
  }
  /** What came in and went out in that time. */
  coinsOf(player: string, { from, to }: Stretch): { earned: number; spent: number } {
    const [row] = this.sql.exec("SELECT TOTAL(MAX(note ->> 'coins', 0)) AS earned, TOTAL(MAX(-(note ->> 'coins'), 0)) AS spent FROM notes WHERE player = ? AND kind = 'coins' AND at >= ? AND at < ?", player, from, to).toArray()
    return row as { earned: number; spent: number }
  }
  visitsOf(player: string): Visit[] {
    return this.sql.exec('SELECT device, came_at AS cameAt, seen_at AS seenAt FROM visits WHERE player = ? ORDER BY no DESC LIMIT ?', player, VISITS_SHOWN).toArray() as Visit[]
  }
  /** The last visit of each. */
  lastVisits(): Map<string, Visit> {
    const rows = this.sql.exec('SELECT player, device, came_at AS cameAt, seen_at AS seenAt FROM visits WHERE no IN (SELECT MAX(no) FROM visits GROUP BY player)').toArray()
    return new Map(rows.map(({ player, ...visit }) => [player as string, visit as Visit]))
  }
  /** How many players were there on each day since `from` (days since 1970, by a clock so many minutes ahead). */
  activeOn(from: number, aheadMin: number): Record<number, number> {
    const day = (at: string) => `CAST((${at} + ?) / 86400000 AS INTEGER)`
    const ahead = aheadMin * 60_000
    const rows = this.sql.exec(`SELECT day, COUNT(DISTINCT player) AS n FROM (SELECT player, ${day('came_at')} AS day FROM visits UNION ALL SELECT player, ${day('seen_at')} FROM visits) WHERE day >= ? GROUP BY day`, ahead, ahead, from).toArray()
    return Object.fromEntries(rows.map((r) => [r.day as number, r.n as number]))
  }
}
