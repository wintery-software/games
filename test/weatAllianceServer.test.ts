// How far the alliance's goals are, and what each has added, as it is kept on the server (worker/weatAlliance.ts), over a D1
// made of Node's own SQLite.

import type { DatabaseSync } from 'node:sqlite'
import { beforeEach, expect, test } from 'vitest'

import type { Paged } from '@/shared/paging'
import type { AllianceNow, AlliancePlayer, Contribution } from '@/weat/alliance'
import { dateAt } from '@/weat/sun'
import type { User } from '../worker/auth'
import { contribute, handleWeatAlliance } from '../worker/weatAlliance'
import { auditOf, d1, migrated, WHY } from './d1'

const DAY = 24 * 3600_000
const NONE = { power: 0, comms: 0, network: 0, training: 0 }
type Env = Parameters<typeof handleWeatAlliance>[1]
const user = (id: string, username: string): User => ({ id, username, name: username, chips: 0, totalChips: 0, claims: 0 })
const [winter, player] = [user('u1', 'winter'), user('u2', 'player')]
let sqlite: DatabaseSync
let env: Env
let heard: string[]
beforeEach(() => {
  heard = []
  sqlite = migrated()
  for (const u of [winter, player]) sqlite.prepare('INSERT INTO users (id, username, name, chips, created_at) VALUES (?, ?, ?, 0, 0)').run(u.id, u.username, u.name)
  env = { DB: d1(sqlite), DEV_ORIGINS: 'http://localhost:4321', WEAT_AREAS: { getByName: (name: string) => ({ economyChanged: async () => void heard.push(name) }) } } as unknown as Env
})
const players = async (by: User, query = '') => (await handleWeatAlliance(new Request(`http://x/api/weat/alliance/players${query}`), env, by))!.json() as Promise<Paged<AlliancePlayer>>
const call = async (by: User, put?: unknown, time = '') => {
  const r = (await handleWeatAlliance(new Request(`http://x/api/weat/alliance${time}`, put === undefined ? {} : { method: 'PUT', headers: WHY, body: JSON.stringify(put) }), env, by))!
  return { status: r.status, json: (await r.json()) as AllianceNow }
}
const [today, before] = [dateAt(Date.now()), dateAt(Date.now() - DAY)]
const one = (id: string, points: number, more: Partial<Contribution> = {}): Contribution => ({ id, goal: 'power', day: today, points, ...more })

test('what is told twice counts once, and never less than it was', async () => {
  expect(await contribute(env.DB, 'city', [])).toEqual(NONE)
  expect(await contribute(env.DB, 'city', [one('u1', 10), one('u2', 5), one('u1', 7, { goal: 'training' })])).toEqual({ ...NONE, power: 15, training: 7 })
  expect(await contribute(env.DB, 'city', [one('u1', 10)])).toEqual({ ...NONE, power: 15, training: 7 })
  expect(await contribute(env.DB, 'city', [one('u1', 4), one('u1', 20, { day: before })])).toEqual({ ...NONE, power: 35, training: 7 })
  expect(await contribute(env.DB, 'elsewhere', [one('u1', 1)])).toEqual({ ...NONE, power: 1 })
})
test('an admin sees it by day and by player, the most first; no one else does', async () => {
  await contribute(env.DB, 'city', [one('u1', 10), one('u2', 5), one('u2', 30, { goal: 'comms', day: before })])
  const { json } = await call(winter)
  expect(json).toMatchObject({ model: 'The Commons 0.1', points: { power: 15, comms: 30, network: 0, training: 0 }, count: 2, canEdit: true })
  expect(json.days).toEqual([{ day: before, ...NONE, comms: 30 }, { day: today, ...NONE, power: 15 }])
  expect(await players(winter)).toEqual({ total: 2, rows: [{ id: 'u2', name: 'player', username: 'player', lately: 35, power: 5, comms: 30, network: 0, training: 0 }, { id: 'u1', name: 'winter', username: 'winter', lately: 10, power: 10, comms: 0, network: 0, training: 0 }] })
  expect(await players(winter, '?page=2')).toEqual({ rows: [], total: 2 })
  expect(await players(player)).toEqual({ rows: [], total: 0 })
  // (Of a day alone, all there is still.)
  const day = (await call(winter, undefined, '?time=1d')).json
  expect(day.days).toEqual([{ day: today, ...NONE, power: 15 }])
  expect((await players(winter, '?time=1d')).rows.map((p) => [p.id, p.lately, p.comms])).toEqual([['u2', 5, 30], ['u1', 10, 0]])
  expect((await call(player)).json).toEqual({ model: '', points: NONE, days: [], count: 0, canEdit: false })
})
test('an admin gives the model another name, once, in the log, and the world hears of it', async () => {
  expect((await call(player, { model: 'X', was: 'The Commons 0.1' })).status).toBe(403)
  for (const model of ['', ' X', 'x'.repeat(41), 3]) expect((await call(winter, { model, was: 'The Commons 0.1' })).status).toBe(400)
  expect((await call(winter, { model: 'X', was: 'Y' })).status).toBe(409)
  expect([auditOf(sqlite), heard]).toEqual([[], []])
  expect((await call(winter, { model: 'X', was: 'The Commons 0.1' })).status).toBe(200)
  expect((await call(winter)).json.model).toBe('X')
  // (Called as by default again, nothing is kept of it.)
  expect((await call(winter, { model: 'The Commons 0.1', was: 'Y' })).status).toBe(409)
  expect((await call(winter, { model: 'Z', was: 'X' })).status).toBe(200)
  expect((await call(winter, { model: 'The Commons 0.1', was: 'Z' })).status).toBe(200)
  expect([(await call(winter)).json.model, sqlite.prepare('SELECT * FROM weat_alliance').all()]).toEqual(['The Commons 0.1', []])
  expect(auditOf(sqlite)).toEqual([['The Commons 0.1', 'X'], ['X', 'Z'], ['Z', 'The Commons 0.1']].map(([was, now]) => ['u1', 'alliance', '', 'model', was, now]))
  expect(sqlite.prepare("SELECT action FROM audit_log WHERE source = 'page' ORDER BY id").all().map((r) => r.action)).toEqual(['update', 'update', 'restore'])
  expect(heard).toHaveLength(3)
})
