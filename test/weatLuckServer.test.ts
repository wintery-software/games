// Luck as an admin sets it (worker/weatLuck.ts), over a D1 made of Node's own SQLite.

import { beforeEach, describe, expect, it } from 'vitest'

import { d1, migrated } from './d1'

import type { LuckSet } from '../src/weat/luck'
import type { AdminEnv } from '../worker/admin'
import { readLog } from '../worker/adminLog'
import type { User } from '../worker/auth'
import { handleWeatLuck } from '../worker/weatLuck'

describe('luck as an admin sets it', () => {
  const winter: User = { id: 'u1', username: 'winter', name: '甲', chips: 0, totalChips: 0, claims: 0 }
  const player: User = { id: 'u2', username: 'player', name: '乙', chips: 0, totalChips: 0, claims: 0 }
  let env: AdminEnv
  let sets: Record<string, LuckSet>
  beforeEach(() => {
    env = { DB: d1(migrated()), DEV_ORIGINS: 'http://localhost:4321' } as unknown as AdminEnv
    sets = {}
  })
  const areaOf = (name: string) => {
    const luck = async () => ({ set: sets[name] ?? null, now: sets[name] ?? 0.03 })
    return { luck, setLuck: async (set: LuckSet) => ((sets[name] = set), luck()) }
  }
  const call = async (user: User, method: string, body?: unknown, search = '') => {
    const r = (await handleWeatLuck(new Request(`http://x/api/weat/luck${search}`, { method, body: body === undefined ? undefined : JSON.stringify(body) }), env, user, areaOf))!
    return { status: r.status, json: (await r.json().catch(() => null)) as unknown }
  }
  it('goes by itself until set, and again once it is set to none', async () => {
    expect((await call(winter, 'GET')).json).toEqual({ set: null, now: 0.03, canEdit: true })
    expect(await call(winter, 'PUT', { set: 0.2 })).toEqual({ status: 200, json: { set: 0.2, now: 0.2 } })
    expect((await call(player, 'GET')).json).toEqual({ set: 0.2, now: 0.2, canEdit: false })
    expect((await call(winter, 'PUT', { set: null })).json).toEqual({ set: null, now: 0.03 })
  })
  it('is in the log once it is set, and as begun if it was not', async () => {
    await call(winter, 'PUT', { set: -0.2 })
    await call(winter, 'PUT', { set: null }, '?area=try')
    await call(player, 'PUT', { set: 0.1 })
    const failing = () => ({ luck: () => Promise.reject(new Error('gone')), setLuck: () => Promise.reject(new Error('gone')) })
    await expect(handleWeatLuck(new Request('http://x/api/weat/luck', { method: 'PUT', body: '{"set":0.1}' }), env, winter, failing)).rejects.toThrow()
    const log = await readLog(env.DB, 99)
    expect(log.map((e) => [e.task, e.detail, e.result])).toEqual([['luck', '+10%', null], ['luck', '自动变化（try）', 'ok'], ['luck', '−20%', 'ok']])
  })
  it('is of the area all play in, or of the one named', async () => {
    await call(winter, 'PUT', { set: 0.1 }, '?area=try')
    expect(sets).toEqual({ try: 0.1 })
    expect((await call(winter, 'PUT', { set: 0.1 }, '?area=a/b')).status).toBe(400)
  })
  it('is set by an admin alone, on a local server alone, and only within bounds', async () => {
    expect((await call(player, 'PUT', { set: 0.1 })).status).toBe(403)
    for (const body of [{ set: 0.6 }, { set: '0.1' }, {}]) expect((await call(winter, 'PUT', body)).status).toBe(400)
    env = { ...env, DEV_ORIGINS: undefined } as AdminEnv
    expect((await call(winter, 'PUT', { set: 0.1 })).status).toBe(404)
    expect(sets).toEqual({})
  })
})
