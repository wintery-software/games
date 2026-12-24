import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { setEconomy } from '@/weat/economy'
import { World } from '@/weat/game'
import { gearIn, kgOf, newPack, newStack, type Pack } from '@/weat/gear'
import { GUN_DEFAULTS, GUN_FIELD_KEYS, GUN_KINDS, gunEditsOf, gunNumberFrom, gunTextOf, isGunNumber, setGunEdits } from '@/weat/gunEdits'
import { type Gun, GUNS } from '@/weat/guns'
import { BOXES } from '@/weat/loot'
import { Sandbox } from '@/weat/sandbox'
import { broughtTo, lackOf, SHOPS } from '@/weat/shops'
import { ECONOMY } from './weatEconomy'
import { VILLAGE } from './weatVillage'

afterEach(() => (setGunEdits({}), setEconomy(ECONOMY)))
const gun = (kind: (typeof GUN_KINDS)[number], q?: 4) => gearIn(newStack(kind, 0, 1, q)) as Gun

describe('the numbers of the guns', () => {
  it('may each be what it is in the code, and is told so that it is read as the same', () => {
    for (const k of GUN_KINDS)
      for (const f of GUN_FIELD_KEYS) {
        expect(isGunNumber(f, GUN_DEFAULTS[k][f]), `${k} ${f}`).toBe(true)
        expect(gunNumberFrom(k, f, gunTextOf(f, GUN_DEFAULTS[k][f])), `${k} ${f}`).toBe(GUN_DEFAULTS[k][f])
      }
  })
  it('are read from what is typed, a share from hundredths and the time between shots from how many a minute, and from nothing else', () => {
    expect([gunNumberFrom('pistol', 'damage', ' 95.5 '), gunNumberFrom('pistol', 'lack', '2.5'), gunNumberFrom('pistol', 'everyS', '300')]).toEqual([95.5, 0.025, 0.2])
    for (const [f, text] of [['damage', ''], ['damage', '0'], ['damage', '1e3'], ['damage', '-5'], ['damage', '九'], ['holds', '1.5'], ['lack', '101'], ['everyS', '0'], ['everyS', '5']] as const) expect(gunNumberFrom('pistol', f, text), text).toBe(null)
  })
  it('once edited hold in the hand, in the shop and in the boxes, whatever the quality; and are as they were again', () => {
    const was = structuredClone(GUNS)
    const [plain, best] = [gun('pistol').damage, gun('pistol', 4).damage]
    const shares = structuredClone(BOXES.evidence.shares)
    setGunEdits({ pistol: { damage: 200, holds: 40, kg: 2, evidence: 9 } })
    expect([gun('pistol').damage, gun('pistol', 4).damage, gun('pistol').holds]).toEqual([200, 360, 40])
    expect([kgOf([newStack('pistol', 0)] as Pack), (BOXES.evidence.shares as Record<string, number>).pistol]).toEqual([2, 9])
    expect(GUNS.revolver).toMatchObject(was.revolver)
    setGunEdits({ revolver: { damage: 1, isAutomatic: 1 }, ar15: { isAutomatic: 0 } })
    expect([gun('revolver').isAutomatic, gun('ar15').isAutomatic, gun('ak47').isAutomatic]).toEqual([true, false, true])
    expect([gun('pistol').damage, gun('pistol', 4).damage, gun('revolver').damage]).toEqual([plain, best, 1])
    setGunEdits({})
    for (const k of GUN_KINDS) expect(GUNS[k]).toMatchObject(was[k])
    expect(BOXES.evidence.shares).toMatchObject(shares)
  })
  it('of how often the shop has none stands by itself: a new price changes nothing of it', () => {
    const shop = SHOPS.find((s) => s.id === 'reeds')!
    const came = (kind: 'pistol') => Array.from({ length: 300 }, (_, truck) => broughtTo(shop, kind, truck)).filter(Boolean).length
    const lack = lackOf('pistol')
    setEconomy({ ...ECONOMY, '': { ...ECONOMY[''], pistol: 90_000 } })
    expect(lackOf('pistol')).toBe(lack)
    setGunEdits({ pistol: { lack: 1 } })
    expect(came('pistol')).toBe(0)
    setGunEdits({ pistol: { lack: 0 } })
    expect(came('pistol')).toBe(300)
  })
})

describe('edits', () => {
  it('are kept only where they are not as it is in the code', () => {
    expect(gunEditsOf({ pistol: { damage: 99, holds: GUNS.pistol.holds }, revolver: { damage: GUNS.revolver.damage } })).toEqual({ pistol: { damage: 99 } })
  })
  it('are none with a gun or a number there is not, or one that may not be; from an older version only those are left out', () => {
    for (const v of [null, [], 'x', { nerf: { damage: 1 } }, { pistol: 5 }, { pistol: { name: 'x' } }, { pistol: { damage: '9' } }, { pistol: { damage: 1e9 } }, { pistol: { holds: 1.5 } }]) expect(gunEditsOf(v)).toBe(null)
    expect(gunEditsOf({ nerf: { damage: 1 }, pistol: { sheen: 1, damage: 99, holds: 1.5 } }, true)).toEqual({ pistol: { damage: 99 } })
  })
})

describe('the world', () => {
  let sandbox: Sandbox
  beforeAll(async () => {
    sandbox = await Sandbox.make(variant)
  })
  it('tells everyone of an edit, once, and whoever comes later', () => {
    const w = new World(sandbox, VILLAGE, undefined, undefined, () => 0, undefined, { isBuildable: false, hasZombies: false })
    const p = w.join('a', '甲')
    p.pack = Object.assign(newPack(0), { 0: newStack('pistol', 0) })
    expect(w.hello(p).guns).toEqual({})
    w.drain()
    const guns = { pistol: { damage: 321, holds: 3 } }
    w.setGuns(guns)
    w.setGuns(structuredClone(guns))
    expect(w.drain().all.news.filter((n) => n.t === 'guns')).toEqual([{ t: 'guns', guns }])
    expect(gun('pistol').damage).toBe(321)
    expect(w.hello(w.join('b', '乙')).guns).toEqual(guns)
  })
})
