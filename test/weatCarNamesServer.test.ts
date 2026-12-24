// What the cars are called (src/weat/carNames.ts), and as kept on the server (worker/weatCars.ts), over a D1 made of Node's own SQLite.

import { afterEach, beforeEach, expect, it } from 'vitest'

import { d1, migrated, WHY } from './d1'

import { CAR_NAME_DEFAULTS, CAR_NAME_MOST, carName, carNameEditsOf, setCarNames } from '@/weat/carNames'
import { BODIES, CAR_KINDS, carKindOf, KIND_OF, TAXIS } from '@/weat/cars'
import type { User } from '../worker/auth'
import { carNameEditsKept, handleWeatCars } from '../worker/weatCars'

type Env = Parameters<typeof handleWeatCars>[1]
const winter: User = { id: 'u1', username: 'winter', name: '甲', chips: 0, totalChips: 0, claims: 0 }
const player: User = { id: 'u2', username: 'player', name: '乙', chips: 0, totalChips: 0, claims: 0 }
let env: Env
let told: string[]
beforeEach(() => {
  told = []
  env = { DB: d1(migrated()), DEV_ORIGINS: 'http://localhost:4321', WEAT_AREAS: { getByName: (name: string) => ({ carsEdited: async () => void told.push(name) }) } } as unknown as Env
})
afterEach(() => setCarNames({}))
const call = async (user: User, method: string, body?: unknown) => {
  const r = (await handleWeatCars(new Request('http://x/api/weat/cars', { method, headers: WHY, body: body === undefined ? undefined : JSON.stringify(body) }), env, user))!
  return { status: r.status, json: (await r.json().catch(() => null)) as unknown }
}

it('every body is of a kind, and every kind there is has a name of its own; a taxi has none', () => {
  expect(KIND_OF.length).toBe(BODIES)
  expect([...new Set(KIND_OF)].sort()).toEqual([...CAR_KINDS].sort())
  const names = CAR_KINDS.map((k) => carName(KIND_OF.indexOf(k)))
  expect(new Set(names).size).toBe(CAR_KINDS.length)
  for (const name of Object.values(CAR_NAME_DEFAULTS).flatMap((n) => [n.brand, n.model])) expect(name.length).toBeLessThanOrEqual(CAR_NAME_MOST)
  expect(TAXIS.map(carName)).toEqual(TAXIS.map(() => null))
  // (Whatever is on its roof.)
  expect(carKindOf(6 + BODIES)).toBe('electric')
})
it('is called as edited, and as by default in all else', () => {
  setCarNames({ electric: { model: 'Y' } })
  expect(carName(6)).toBe(`${CAR_NAME_DEFAULTS.electric.brand} Y`)
  setCarNames({})
  expect(carName(6)).toBe(`${CAR_NAME_DEFAULTS.electric.brand} ${CAR_NAME_DEFAULTS.electric.model}`)
})
it('keeps only what is otherwise than by default', () => {
  expect(carNameEditsOf({ electric: { ...CAR_NAME_DEFAULTS.electric, model: '  Y  2 ' }, plain: CAR_NAME_DEFAULTS.plain })).toEqual({ electric: { model: 'Y 2' } })
  for (const bad of [null, [], { boat: {} }, { electric: { brand: '' } }, { electric: { brand: 'x'.repeat(CAR_NAME_MOST + 1) } }, { electric: { price: 'x' } }]) expect(carNameEditsOf(bad)).toBeNull()
  expect(carNameEditsOf({ boat: { brand: 'x' }, electric: { price: 'x', model: 'Y' } }, true)).toEqual({ electric: { model: 'Y' } })
})
it('is kept, told to the world and written in the audit log', async () => {
  expect((await call(winter, 'GET')).json).toEqual({ cars: null, version: 0, canEdit: true })
  expect(await call(winter, 'PUT', { cars: { electric: { model: 'Y' } }, version: 0 })).toEqual({ status: 200, json: { version: 1 } })
  expect([await carNameEditsKept(env.DB), told]).toEqual([{ electric: { model: 'Y' } }, ['city']])
  const { results } = await env.DB.prepare("SELECT object, attribute, before, after FROM audit_log WHERE type = 'car'").all()
  expect(results.map((r) => [r.object, r.attribute, `${r.before}`.replaceAll('"', ''), `${r.after}`.replaceAll('"', '')])).toEqual([['electric', 'model', CAR_NAME_DEFAULTS.electric.model, 'Y']])
})
it('takes nothing from a player, nothing that is no name, and none from an older one', async () => {
  expect((await call(player, 'PUT', { cars: {}, version: 0 })).status).toBe(403)
  expect((await call(winter, 'PUT', { cars: { electric: { model: '' } }, version: 0 })).status).toBe(400)
  expect((await call(winter, 'PUT', { cars: {}, version: 4 })).status).toBe(409)
  expect(told).toEqual([])
})
