// Luck as an admin sets it (worker/weatLuck.ts), over a D1 made of Node's own SQLite.

import { beforeEach, describe, expect, it, vi } from 'vitest'

import { d1, migrated, WHY } from './d1'

import { FIRST_POLICY, luckBy, type LuckPolicy } from '../src/weat/luck'
import { FAIR } from '../src/weat/weather'
import type { AdminEnv } from '../worker/admin'
import type { User } from '../worker/auth'
import { handleWeatLuck, type LuckArea, luckEntries, type LuckNow, luckNowEntry, luckReason } from '../worker/weatLuck'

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
    const r = (await handleWeatLuck(new Request(`http://x/api/weat/luck${search}`, { method, headers: WHY, body: body === undefined ? undefined : JSON.stringify(body) }), env, user, of))!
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
    expect(areas).toMatchObject({ city: { set: 0.2 } })
  })
  it('is told in the log by what of it is another, rule by rule', () => {
    const [festival] = policy.rules
    const now: LuckPolicy = { rules: [{ id: 'b', name: '晴天', isOn: true, join: 'add', kind: 'weather', percent: 5, weathers: ['clear'] }, { ...festival, isOn: false } as typeof festival], low: -20, high: 40 }
    const rows = luckEntries({ set: null, policy }, { set: 0.2, policy: now }).map(({ object, attribute, before, after }) => [object, attribute, before, after])
    expect(rows).toEqual([
      ['', 'set', null, 20], ['', 'high', 30, 40],
      ['b/晴天', 'order', null, 1], ['b/晴天', 'name', null, '晴天'], ['b/晴天', 'isOn', null, 1], ['b/晴天', 'join', null, 'add'], ['b/晴天', 'kind', null, 'weather'], ['b/晴天', 'percent', null, 5], ['b/晴天', 'weathers', null, '["clear"]'],
      ['a/节日', 'order', 1, 2], ['a/节日', 'isOn', 1, 0],
    ])
    expect(luckEntries({ set: 0.2, policy: now }, { set: 0.2, policy: { ...now, rules: now.rules.slice(1) } }).filter((e) => e.object === 'b/晴天').every((e) => e.after === null)).toBe(true)
    expect(luckEntries({ set: null, policy }, { set: null, policy })).toEqual([])
    const [first] = FIRST_POLICY.rules
    const back = luckEntries({ set: 0.2, policy: { ...FIRST_POLICY, low: -20, rules: FIRST_POLICY.rules.slice(1) } }, { set: null, policy: FIRST_POLICY })
    expect([back.every((e) => e.action === 'restore'), back.some((e) => e.object.startsWith(`${first.id}/`))]).toEqual([true, true])
  })
  it('is told in the log as it changes by its rules', () => {
    const made = luckBy(policy, { at: Date.parse('2026-12-25T12:00:00-08:00'), weather: FAIR, online: 0, killsToday: 0 })
    expect(luckReason(policy, { ...made, steps: [{ ...made.steps[0], by: -5 }] })).toBe('节日')
    expect(luckReason(policy, { ...made, steps: [{ ...made.steps[0], by: 0 }] })).toBe('无生效规则')
    expect(luckNowEntry(0.03, -0.05)).toMatchObject({ attribute: 'now', before: 3, after: -5 })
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
