import { afterEach, describe, expect, it } from 'vitest'

import type { Affix } from '@/weat/affixes'
import { toldOf } from '@/weat/gains'
import { gearIn, newStack } from '@/weat/gear'
import { setGunEdits } from '@/weat/gunEdits'
import { type Gun, type GunKind, GUNS } from '@/weat/guns'
import { setNumbers } from '@/weat/numbers'
import { climbOf, RECOIL, shakeOf, Thrown, thrownAfter } from '@/weat/recoil'
import { partOf, WEAPON_AFFIX_IDS } from '@/weat/weaponAffixes'

afterEach(() => (setGunEdits({}), setNumbers({})))
const middle = () => 0.5
/** The farthest the picture is thrown, shot after shot every `everyS`, from `fromS` on. */
function most(by: number, everyS: number, shots: number, dt = 1 / 240) {
  const t = new Thrown()
  let far = 0
  for (let i = 0, next = 0, n = 0; i * dt < shots * everyS + 0.5; i++) {
    if (n < shots && i * dt >= next) t.kick(1, 0, by, middle), n++, (next += everyS)
    t.step(dt)
    far = Math.max(far, Math.hypot(t.right, t.up))
  }
  return far
}

describe('recoil', () => {
  it('throws the picture and the gun by each gun\'s own, one shot by itself too: the heavy ones far, the light ones hardly', () => {
    const inOrder: GunKind[] = ['m82', 'shotgun', 'huntingRifle', 'm14', 'ak47', 'ar15', 'mp5', 'rimfireRifle']
    for (const of of [shakeOf, climbOf]) {
      const all = inOrder.map((k) => of(GUNS[k]))
      expect(all).toEqual([...all].sort((a, b) => b - a))
      expect(all[0] / all[5]).toBeGreaterThan(2.5)
    }
    expect(shakeOf(GUNS.m82)).toBeGreaterThan(0.018)
    // (Held down, a light rifle shakes it less than the heaviest does with one shot.)
    expect(most(shakeOf(GUNS.ar15), GUNS.ar15.everyS, 30)).toBeLessThan(most(shakeOf(GUNS.m82), 1, 1))
  })
  it('throws it as far as told, back from the shot, whatever the pictures a second', () => {
    for (const dt of [1 / 30, 1 / 60, 1 / 144, 1 / 1000]) {
      const t = new Thrown()
      t.kick(1, 0, 0.02, middle)
      for (let s = dt; s < 0.6; s += dt) {
        t.step(dt)
        expect(t.right).toBeCloseTo(-0.02 * thrownAfter(s), 9)
        expect(t.up).toBeCloseTo(0, 9)
      }
    }
    expect(most(0.02, 1, 1, 1 / 1000)).toBeCloseTo(0.02, 4)
  })
  it('begins where the picture is, and comes to rest little by little', () => {
    const t = new Thrown()
    t.kick(1, 0, 0.02, middle)
    let was = 0
    for (let i = 0; i < 2000; i++) {
      if (i === 60) t.kick(1, 0, 0.02, middle)
      t.step(1 / 1000)
      expect(Math.abs(t.right - was)).toBeLessThan(0.02 * 0.12)
      was = t.right
      if (i > 60 + RECOIL.lastsS * 1000) expect(Math.abs(t.right)).toBeLessThan(0.02 * 0.2)
    }
    expect(Math.abs(t.right)).toBeLessThan(1e-6)
  })
  it('is less with a brake and a stock that takes it up, by what each tells; and they leave some of it', () => {
    const m82 = (...affixes: Affix[]) => gearIn(newStack('m82', 0, 1, 4, affixes)) as Gun
    const [brake, stock]: Affix[] = [{ id: 'brake', by: -0.2 }, { id: 'recoilStock', by: -0.22 }]
    expect([m82(brake).recoil, m82(stock).recoil, m82(brake, stock).recoil].map((v) => +v.toFixed(2))).toEqual([26.4, 33.6, 12])
    expect(shakeOf(m82(brake, stock))).toBeCloseTo(shakeOf(GUNS.m82) / 2)
    expect(toldOf('brake', -0.2, newStack('m82', 0, 1, 4, [brake])).map((t) => t.gain)).toContain('-21.6')
    // (Neither has any other say in it.)
    expect(WEAPON_AFFIX_IDS.filter((id) => partOf(id).effects.some(([stat]) => stat === 'recoil'))).toEqual(['brake', 'recoilStock'])
  })
  it('is as an admin has set it: of one gun, or of all', () => {
    const was = shakeOf(GUNS.m82)
    setGunEdits({ m82: { recoil: 192 } })
    expect(shakeOf(GUNS.m82)).toBeCloseTo(was * 2)
    setNumbers({ recoil: { shake: 0 } })
    expect(shakeOf(GUNS.m82)).toBe(0)
  })
})
