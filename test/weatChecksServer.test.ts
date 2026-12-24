// The buildings of Weat's map to look through (src/weat/mapChecks.ts), and what is decided of them (worker/weatChecks.ts).

import { beforeEach, expect, it } from 'vitest'

import { auditOf, d1, migrated, WHY } from './d1'

import type { User } from '../worker/auth'
import { handleWeatChecks } from '../worker/weatChecks'
import { isLand } from '../src/weat/grid'
import { type MapCheck, stateOf, verdictsOf, wantsHeight } from '../src/weat/mapChecks'
import BY_PART from '../src/weat/mapChecks.json'
import VERDICTS from '../scripts/weat-verdicts.json'

const CHECKS = Object.values(BY_PART).flat() as unknown as MapCheck[]

it('has each under a name of its own that a verdict may be given under, on the land', () => {
  expect(new Set(CHECKS.map((c) => c.id)).size).toBe(CHECKS.length)
  expect(verdictsOf(Object.fromEntries(CHECKS.map((c) => [c.id, false])))).toBeTruthy()
  for (const c of CHECKS) {
    expect(isLand(Math.floor(c.x), Math.floor(c.z)), c.id).toBe(true)
    expect(c.shape.length, c.id).toBeGreaterThan(2)
  }
  expect(CHECKS.some((c) => !c.isSure)).toBe(true)
})
it('was made with the verdicts the land was made with', () => {
  const told: Record<string, boolean | number> = VERDICTS
  for (const c of CHECKS) expect(!!c.isIn, c.id).toBe(c.id in told ? told[c.id] !== false : !!c.isSure)
})
it('tells how it stands with one', () => {
  const doubt = { id: 'new/1,2' } as MapCheck
  const sure = { id: 'height/7', high: 9, isSure: true, isIn: true } as MapCheck
  expect([undefined, true, false].map((v) => stateOf(doubt, v))).toEqual(['open', 'coming', 'out'])
  expect([undefined, false, 9, 12].map((v) => stateOf(sure, v))).toEqual(['in', 'going', 'in', 'coming'])
  expect(wantsHeight(sure)).toBe(false)
  expect(wantsHeight({ id: 'height/8' } as MapCheck)).toBe(true)
})
it('takes verdicts, and nothing else', () => {
  expect(verdictsOf({ 'new/-996,-64': true, 'moved/224195542': false, 'height/7': 12.5 })).toBeTruthy()
  for (const bad of [null, [], { x: true }, { 'new/1,2': 12 }, { 'height/7': 0 }, { 'height/7': 'x' }, { 'new/1;2': true }]) expect(verdictsOf(bad)).toBeNull()
})

type Env = Parameters<typeof handleWeatChecks>[1]
const winter: User = { id: 'u1', username: 'winter', name: '甲', chips: 0, totalChips: 0, claims: 0 }
const player: User = { id: 'u2', username: 'player', name: '乙', chips: 0, totalChips: 0, claims: 0 }
let env: Env
let db: ReturnType<typeof migrated>
beforeEach(() => {
  env = { DB: d1((db = migrated())), DEV_ORIGINS: 'http://localhost:4321' } as unknown as Env
})
const call = async (user: User, method: string, body?: unknown) => {
  const r = (await handleWeatChecks(new Request('http://x/api/weat/checks', { method, headers: WHY, body: body === undefined ? undefined : JSON.stringify(body) }), env, user))!
  return { status: r.status, json: (await r.json().catch(() => null)) as unknown }
}
it('keeps what an admin decides, and tells of it in the log', async () => {
  expect((await call(winter, 'GET')).json).toEqual({ checks: null, version: 0, canEdit: true })
  expect(await call(winter, 'PUT', { checks: { 'new/1,2': true, 'gone/7': false }, version: 0 })).toEqual({ status: 200, json: { version: 1 } })
  expect((await call(winter, 'PUT', { checks: { 'gone/7': false }, version: 1 })).status).toBe(200)
  expect((await call(winter, 'GET')).json).toEqual({ checks: { 'gone/7': false }, version: 2, canEdit: true })
  expect(auditOf(db)).toEqual([['u1', 'building', 'gone/7', 'value', null, 0], ['u1', 'building', 'new/1,2', 'value', null, 1], ['u1', 'building', 'new/1,2', 'value', 1, null]])
})
it('takes nothing from a player, and none from an older edit', async () => {
  expect((await call(player, 'PUT', { checks: {}, version: 0 })).status).toBe(403)
  expect((await call(winter, 'PUT', { checks: { a: 1 }, version: 0 })).status).toBe(400)
  expect((await call(winter, 'PUT', { checks: {}, version: 3 })).status).toBe(409)
})
