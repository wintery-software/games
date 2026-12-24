// Luck as an admin sets it (worker/weatLuck.ts), over a D1 made of Node's own SQLite.

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { d1, migrated } from './d1'

import { FIRST_POLICY, luckBy, type LuckPolicy } from '../src/weat/luck'
import { FAIR } from '../src/weat/weather'
import type { AdminEnv } from '../worker/admin'
import { readLog } from '../worker/adminLog'
import type { User } from '../worker/auth'
import { changeTold, handleWeatLuck, type LuckArea, type LuckNow } from '../worker/weatLuck'

describe('luck as an admin sets it', () => {
  const winter: User = { id: 'u1', username: 'winter', name: '甲', chips: 0, totalChips: 0, claims: 0 }
  const player: User = { id: 'u2', username: 'player', name: '乙', chips: 0, totalChips: 0, claims: 0 }
  const policy: LuckPolicy = { rules: [{ id: 'a', name: '', isOn: true, join: 'times', kind: 'festival', percent: 10, festivals: ['christmas'], days: [704] }], low: -20, high: 30 }
  let env: AdminEnv
  let areas: Record<string, LuckNow>
  beforeEach(() => {
    vi.stubGlobal('fetch', () => Promise.reject(new Error('no net')))
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    env = { DB: d1(migrated()), DEV_ORIGINS: 'http://localhost:4321' } as unknown as AdminEnv
    areas = {}
  })
  const nowIn = (name: string) => (areas[name] ??= { set: null, policy: FIRST_POLICY, version: 0, now: 0.03, last: {}, facts: { at: 0, weather: FAIR, online: 0, killsToday: 0 } })
  const areaOf = (name: string): LuckArea => ({
    luck: async () => nowIn(name),
    setLuck: async ({ set, policy, version }) => (version !== nowIn(name).version ? null : (areas[name] = { ...nowIn(name), set, policy, version: version + 1, now: set ?? 0.03 })),
  })
  const call = async (user: User, method: string, body?: unknown, search = '', of = areaOf) => {
    const r = (await handleWeatLuck(new Request(`http://x/api/weat/luck${search}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }), env, user, of))!
    return { status: r.status, json: (await r.json().catch(() => null)) as unknown }
  }
  it('goes by its rules until set, and again once it is set to none', async () => {
    expect((await call(winter, 'GET')).json).toMatchObject({ set: null, policy: FIRST_POLICY, now: 0.03, forecast: [], canEdit: true })
    expect(await call(winter, 'PUT', { set: 0.2, policy, version: 0 })).toMatchObject({ status: 200, json: { set: 0.2, policy, now: 0.2, version: 1 } })
    expect((await call(player, 'GET')).json).toMatchObject({ now: 0.2, canEdit: false })
    expect((await call(winter, 'PUT', { set: null, policy, version: 1 })).json).toMatchObject({ set: null, now: 0.03 })
  })
  it('is not set over what another has set since', async () => {
    await call(winter, 'PUT', { set: 0.2, policy, version: 0 })
    expect((await call(winter, 'PUT', { set: 0.1, policy, version: 0 })).status).toBe(409)
    // (Set between the look and the change: in the log as begun.)
    const late = (name: string): LuckArea => ({ ...areaOf(name), setLuck: async () => null })
    expect((await call(winter, 'PUT', { set: 0.1, policy, version: 1 }, '', late)).status).toBe(409)
    expect((await readLog(env.DB, 1)).rows.map((e) => e.result)).toEqual([null, 'ok'])
    expect(areas).toMatchObject({ city: { set: 0.2 } })
  })
  it('is in the log once it is set, and as begun if it was not', async () => {
    await call(winter, 'PUT', { set: -0.2, policy, version: 0 })
    await call(winter, 'PUT', { set: null, policy, version: 0 }, '?area=try')
    await call(player, 'PUT', { set: 0.1, policy, version: 1 })
    const failing = (name: string): LuckArea => ({ ...areaOf(name), setLuck: () => Promise.reject(new Error('gone')) })
    await expect(call(winter, 'PUT', { set: 0.1, policy, version: 1 }, '', failing)).rejects.toThrow()
    const { rows: log } = await readLog(env.DB, 1)
    expect(log.map((e) => [e.task, e.detail, e.result])).toEqual([['luck', '手动 +10%', null], ['luck', '节日（圣诞节、7月4日，+10%，按比例增减）；范围 −20% 至 +30%（try）', 'ok'], ['luck', '手动 −20%', 'ok']])
    const { createdAt } = log[0]
    expect((await readLog(env.DB, 1, null, null, { from: createdAt, to: createdAt + 1 })).rows).toContainEqual(log[0])
    expect(await readLog(env.DB, 1, null, null, { from: 0, to: log[2].createdAt })).toEqual({ rows: [], total: 0 })
  })
  it('is told in the log as it changes by its rules', () => {
    const made = luckBy(policy, { at: Date.parse('2026-12-25T12:00:00-08:00'), weather: FAIR, online: 0, killsToday: 0 })
    expect([changeTold(0.03, -0.05, policy, { ...made, steps: [{ ...made.steps[0], by: -5 }] }, 'city'), changeTold(undefined, 0, policy, made, 'try')]).toEqual(['+3% → −5%：节日', '0%（try）'])
  })
  it('is of the area all play in, or of the one named', async () => {
    await call(winter, 'PUT', { set: 0.1, policy, version: 0 }, '?area=try')
    expect(Object.keys(areas)).toEqual(['try'])
    expect((await call(winter, 'PUT', { set: 0.1, policy, version: 0 }, '?area=a/b')).status).toBe(400)
  })
  it('is set by an admin alone, on a local server alone, and only within bounds', async () => {
    expect((await call(player, 'PUT', { set: 0.1, policy, version: 0 })).status).toBe(403)
    for (const body of [{ set: 0.6, policy, version: 0 }, { set: '0.1', policy, version: 0 }, { set: 0.1, version: 0 }, { set: 0.1, policy }, { set: null, policy: { ...policy, high: 90 }, version: 0 }, {}]) expect((await call(winter, 'PUT', body)).status).toBe(400)
    env = { ...env, DEV_ORIGINS: undefined } as AdminEnv
    expect((await call(winter, 'PUT', { set: 0.1, policy, version: 0 })).status).toBe(404)
    expect(areas).toEqual({})
  })
})
