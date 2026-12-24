// One page at a time for each player: who is let in, and who goes (worker/weatPages.ts); and the world itself as a
// player comes in on another page while still in it (src/weat/game.ts).

import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { describe, expect, test } from 'vitest'

import { lookOf } from '@/weat/look'
import { World } from '@/weat/game'
import { newStack } from '@/weat/gear'
import { HEIGHT } from '@/weat/grid'
import { Sandbox } from '@/weat/sandbox'
import { askedBy, Pages } from '../worker/weatPages'
import { VILLAGE } from './weatVillage'

const opened = (page: string) => ({ page, isBack: false })
const back = (page: string) => ({ page, isBack: true })

describe('the page a player is on', () => {
  test('is the one opened last: the other goes, and is not heard any more', () => {
    const pages = new Pages<string>()
    expect(pages.take('p', opened('phone'), 'a')).toEqual({ isLet: true, old: undefined })
    expect(pages.take('p', opened('desk'), 'b')).toEqual({ isLet: true, old: 'a' })
    expect([pages.isOn('p', 'a'), pages.isOn('p', 'b')]).toEqual([false, true])
    // (Its socket closing is not the player going.)
    expect([pages.close('p', 'a'), pages.close('p', 'b')]).toEqual([false, true])
    expect(pages.take('q', opened('other'), 'c').old).toBeUndefined()
  })
  test('comes back after a drop, its old socket still open or not', () => {
    const pages = new Pages<string>()
    pages.take('p', opened('phone'), 'a')
    expect(pages.take('p', back('phone'), 'b')).toEqual({ isLet: true, old: 'a' })
    pages.close('p', 'b')
    expect(pages.take('p', back('phone'), 'c')).toEqual({ isLet: true, old: undefined })
  })
  test('does not come back by itself once another has them, there now or not; only if the player would', () => {
    const pages = new Pages<string>()
    pages.take('p', opened('phone'), 'a')
    pages.take('p', opened('desk'), 'b')
    expect(pages.take('p', back('phone'), 'c')).toEqual({ isLet: false })
    expect(pages.isOn('p', 'b')).toBe(true)
    pages.close('p', 'b')
    expect(pages.take('p', back('phone'), 'c')).toEqual({ isLet: false })
    expect(pages.take('p', opened('phone'), 'd').isLet).toBe(true)
    expect(pages.take('p', back('desk'), 'e').isLet).toBe(false)
  })
  test('is known still after the server has begun again', () => {
    expect(new Pages<string>().take('p', back('phone'), 'a', 'desk').isLet).toBe(false)
    expect(new Pages<string>().take('p', back('desk'), 'a', 'desk').isLet).toBe(true)
    expect(new Pages<string>().take('p', back('desk'), 'a').isLet).toBe(true)
    // (What was kept is older than what is known.)
    const pages = new Pages<string>()
    pages.take('p', opened('desk'), 'a', 'phone')
    expect(pages.take('p', back('phone'), 'b', 'phone').isLet).toBe(false)
  })
  test('says which it is in its address; one that does not is a new one each time', () => {
    expect(askedBy('https://x/api/weat/city/ws?page=ABC123&back=1&protocol=1')).toEqual(back('ABC123'))
    expect(askedBy('https://x/api/weat/city/ws?page=ABC123')).toEqual(opened('ABC123'))
    const [one, other] = [askedBy('https://x/ws?back=1'), askedBy(`https://x/ws?page=${'a'.repeat(99)}&back=1`)]
    expect([one.isBack, other.isBack, one.page === other.page]).toEqual([false, false, false])
  })
})

test('a player taken over is as they were: in the same place, with the same things, and proof against nothing once in', async () => {
  const w = new World(await Sandbox.make(variant), VILLAGE, undefined, () => 0.5, () => 0, undefined, { isBuildable: false, hasZombies: false })
  const p = Object.assign(w.join('p', 'p'), { x: 47.5, z: 47.5, y: w.grid.floorUnder(47.5, 47.5, HEIGHT), sparedUntil: 0, gender: 'female' as const, look: lookOf('p'), health: 41, coins: 7 })
  p.pack[3] = newStack('bat', 0)
  const was = structuredClone({ at: [p.x, p.y, p.z], health: p.health, coins: p.coins, pack: p.pack, life: p.life })
  const again = w.join('p', 'p', null, true)
  expect(again).toBe(p)
  expect(w.players.size).toBe(1)
  expect({ at: [p.x, p.y, p.z], health: p.health, coins: p.coins, pack: p.pack, life: p.life }).toEqual(was)
  w.hear('p', { t: 'here' })
  expect([p.isComing, p.sparedUntil, p.isDown]).toEqual([false, 0, false])
})
