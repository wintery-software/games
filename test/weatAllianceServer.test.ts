// How far the alliance's goals are, and what each has added, as it is kept on the server (worker/weatAlliance.ts), over a D1
// made of Node's own SQLite.

import type { DatabaseSync } from 'node:sqlite'
import { beforeEach, expect, test } from 'vitest'

import type { AllianceNow, Contribution } from '@/weat/alliance'
import { dateAt } from '@/weat/sun'
import type { User } from '../worker/auth'
import { contribute, handleWeatAlliance, logStage } from '../worker/weatAlliance'
import { d1, migrated } from './d1'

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
const call = async (by: User, put?: unknown) => {
  const r = (await handleWeatAlliance(new Request('http://x/api/weat/alliance', put === undefined ? {} : { method: 'PUT', body: JSON.stringify(put) }), env, by))!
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
  expect(json.players).toEqual([{ id: 'u2', name: 'player', username: 'player', today: 5, power: 5, comms: 30, network: 0, training: 0 }, { id: 'u1', name: 'winter', username: 'winter', today: 10, power: 10, comms: 0, network: 0, training: 0 }])
  expect((await call(player)).json).toEqual({ model: '', points: NONE, days: [], players: [], count: 0, canEdit: false })
})
test('an admin gives the model another name, once, in the log, and the world hears of it', async () => {
  const log = () => sqlite.prepare('SELECT user_id, task, detail FROM admin_log').all().map((r) => ({ ...r }))
  expect((await call(player, { model: 'X', was: 'The Commons 0.1' })).status).toBe(403)
  for (const model of ['', ' X', 'x'.repeat(41), 3]) expect((await call(winter, { model, was: 'The Commons 0.1' })).status).toBe(400)
  expect((await call(winter, { model: 'X', was: 'Y' })).status).toBe(409)
  expect([log(), heard]).toEqual([[], []])
  expect((await call(winter, { model: 'X', was: 'The Commons 0.1' })).status).toBe(200)
  expect((await call(winter)).json.model).toBe('X')
  expect([log(), heard]).toEqual([[{ user_id: 'u1', task: 'alliance', detail: '模型名称：The Commons 0.1 → X' }], ['city']])
  // (Called as by default again, nothing is kept of it.)
  expect((await call(winter, { model: 'The Commons 0.1', was: 'Y' })).status).toBe(409)
  expect((await call(winter, { model: 'The Commons 0.1', was: 'X' })).status).toBe(200)
  expect([(await call(winter)).json.model, sqlite.prepare('SELECT * FROM weat_alliance').all()]).toEqual(['The Commons 0.1', []])
  await logStage(env.DB, 'city', { goal: 'power', stage: 1 })
  expect(log()[2]).toMatchObject({ task: 'allianceStage', detail: '恢复供电第 1 阶段已完成' })
})
