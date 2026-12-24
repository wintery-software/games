// The numbers the functions go by as kept on the server (worker/weatFunctions.ts), over a D1 made of Node's own SQLite.

import { beforeEach, expect, it } from 'vitest'

import { auditOf, d1, migrated, WHY } from './d1'

import type { User } from '../worker/auth'
import { numberEditsKept, handleWeatFunctions } from '../worker/weatFunctions'

type Env = Parameters<typeof handleWeatFunctions>[1]
const winter: User = { id: 'u1', username: 'winter', name: '甲', chips: 0, totalChips: 0, claims: 0 }
const player: User = { id: 'u2', username: 'player', name: '乙', chips: 0, totalChips: 0, claims: 0 }
let env: Env
let db: ReturnType<typeof migrated>
let told: string[]
beforeEach(() => {
  told = []
  db = migrated()
  env = { DB: d1(db), DEV_ORIGINS: 'http://localhost:4321', WEAT_AREAS: { getByName: (name: string) => ({ functionsEdited: async () => void told.push(name) }) } } as unknown as Env
})
const call = async (user: User, method: string, body?: unknown) => {
  const r = (await handleWeatFunctions(new Request('http://x/api/weat/functions', { method, headers: WHY, body: body === undefined ? undefined : JSON.stringify(body) }), env, user))!
  return { status: r.status, json: (await r.json().catch(() => null)) as unknown }
}

it('keeps what is edited, and tells the world', async () => {
  expect((await call(winter, 'GET')).json).toEqual({ functions: null, version: 0, canEdit: true })
  expect(await numberEditsKept(env.DB)).toEqual({})
  expect(await call(winter, 'PUT', { functions: { fall: { safe: 5 } }, version: 0 })).toEqual({ status: 200, json: { version: 1 } })
  expect(told).toEqual(['city'])
  expect(await numberEditsKept(env.DB)).toEqual({ fall: { safe: 5 } })
  // (All as it was again.)
  expect((await call(winter, 'PUT', { functions: {}, version: 1 })).status).toBe(200)
  expect((await call(winter, 'GET')).json).toEqual({ functions: {}, version: 2, canEdit: true })
  expect(auditOf(db)).toEqual([['u1', 'function', 'fall', 'safe', 3, 5], ['u1', 'function', 'fall', 'safe', 5, 3]])
})
it('keeps an edit though the world does not hear of it', async () => {
  env = { ...env, WEAT_AREAS: { getByName: () => ({ functionsEdited: () => Promise.reject(new Error('gone')) }) } } as unknown as Env
  expect((await call(winter, 'PUT', { functions: { fall: { safe: 5 } }, version: 0 })).status).toBe(200)
  expect(await numberEditsKept(env.DB)).toEqual({ fall: { safe: 5 } })
})
it('takes nothing from a player, nothing that is no edit, none from an older one, and none on the site', async () => {
  expect((await call(player, 'PUT', { functions: {}, version: 0 })).status).toBe(403)
  expect((await call(winter, 'PUT', { functions: { fall: { safe: -1 } }, version: 0 })).status).toBe(400)
  expect((await call(winter, 'PUT', { functions: {}, version: 4 })).status).toBe(409)
  env = { ...env, DEV_ORIGINS: undefined } as unknown as Env
  expect((await call(winter, 'PUT', { functions: {}, version: 0 })).status).toBe(404)
  expect(told).toEqual([])
})
