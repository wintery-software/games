import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, describe, expect, test } from 'vitest'
import { xpAt } from '@/weat/attributes'
import { cityOf } from '@/weat/cities'
import { ARRIVAL, HEALTH_MAX } from '@/weat/day'
import { isProof } from '@/weat/effectKinds'
import { type Here, World } from '@/weat/game'
import { GEAR, newStack, stackOf, type GearKind } from '@/weat/gear'
import { HEIGHT } from '@/weat/grid'
import { SHOT } from '@/weat/guns'
import type { FromWorld, News } from '@/weat/net'
import { PLACES, planOf } from '@/weat/rooms/all'
import { Sandbox } from '@/weat/sandbox'
import { killOf, killText } from '@/weat/kills'
import { causeText } from '@/weat/say'
import { healthMost } from '@/weat/stats'
import { VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const [X, Z] = [47.5, 47.5]
const make = () => new World(sandbox, VILLAGE, undefined, seeded(), () => 0, undefined, { isBuildable: false, hasRobots: false })
/** Someone on the village's square, so far south of its middle, with that in hand. */
function put(w: World, id: string, dz = 0, holds?: GearKind) {
  const p = Object.assign(w.join(id, id), { x: X, z: Z + dz, y: w.grid.floorUnder(X, Z + dz, HEIGHT), facing: 0, sparedUntil: 0 })
  if (holds) p.pack[0] = { ...newStack(holds, 0), ...(GEAR[holds].is === 'gun' && { loaded: 5 }) }
  return p
}
function run(w: World, s: number) {
  const [news, told]: [News[], { to: string; msg: FromWorld }[]] = [[], []]
  for (let i = 0; i < Math.round(s * 10); i++) {
    w.tick(0.1)
    const d = w.drain()
    news.push(...d.all.news)
    told.push(...d.each)
  }
  return { news, told }
}
const swing = (w: World, id: string, facing = 0) => w.hear(id, { t: 'swing', facing })
const shoot = (w: World, id: string, facing = 0) => w.hear(id, { t: 'shoot', facing })
const fell = (w: World, p: Here) => ((p.health = 0.5), Object.assign(p.effects, { bleeding: 60 }), run(w, 3), expect(p.isDown).toBe(true))

describe('player against player', () => {
  test('a swing strikes whoever is before one and in reach, throws them back, and wears the weapon', () => {
    const w = make()
    const a = put(w, 'a', 0, 'bat')
    const [b, far, back] = [put(w, 'b', 1.2), put(w, 'far', 5), put(w, 'back', -1.2)]
    const left = a.pack[0]!.left!
    swing(w, 'a')
    const { news } = run(w, 0.1)
    expect(HEALTH_MAX - b.health).toBeGreaterThan(GEAR.bat.damage * 0.8)
    expect([a.health, far.health, back.health]).toEqual([HEALTH_MAX, HEALTH_MAX, HEALTH_MAX])
    expect(a.pack[0]!.left).toBe(left - 1)
    expect(news.find((n) => n.t === 'hurt')).toMatchObject({ id: 'b', by: 'a' })
    expect(news.find((n) => n.t === 'thrown')).toMatchObject({ id: 'b', isLow: true, z: expect.any(Number) })
  })
  test('a critical blow or shot at a player is told as one', () => {
    for (const [kind, id, act] of [['bat', 'balancedWeight', swing], ['pistol', 'laser', shoot]] as const) {
      const told = (by: number) => {
        const w = make()
        const a = put(w, 'a', 0, kind)
        put(w, 'b', 1.2)
        a.pack[0] = { ...a.pack[0]!, affixes: [{ id, by }] }
        act(w, 'a')
        return run(w, 0.1).news.find((n) => n.t === 'hurt')
      }
      expect(told(1)).toMatchObject({ by: 'a', is: 'critical' })
      expect(told(0)).not.toHaveProperty('is')
    }
  })
  test('one sweep strikes robots and players alike, no more than it can', () => {
    const w = make()
    put(w, 'a', 0, 'knife')
    const b = put(w, 'b', 1.1)
    const z = w.horde.add('demolisher', X, b.y, Z + 0.7)
    const full = z.health
    swing(w, 'a')
    expect(z.health).toBeLessThan(full)
    expect(b.health).toBe(HEALTH_MAX)
    const w2 = make()
    put(w2, 'a', 0, 'katana')
    const b2 = put(w2, 'b', 1.1)
    const z2 = w2.horde.add('demolisher', X, b2.y, Z + 0.7)
    swing(w2, 'a')
    expect(z2.health).toBeLessThan(full)
    expect(b2.health).toBeLessThan(HEALTH_MAX)
  })
  test('a heap is taken up whole at once, each told by whom; what there is no room for lies on', () => {
    const w = make()
    const a = put(w, 'a')
    a.pack.fill(newStack('bat', 0))
    const most = stackOf('bandage')
    a.pack[1] = newStack('bandage', 0, most - 2)
    w.drain()
    const lay = (kind: GearKind, n?: number) => (w as unknown as { lay: (stack: unknown, x: number, y: number, z: number) => { id: number } }).lay(kind === 'bandage' ? newStack(kind, 0, n) : { kind: 'coins', n: 3 }, X, a.y, Z).id
    const [coins, few, more] = [lay('coins' as GearKind), lay('bandage', 1), lay('bandage', 3)]
    const { news, told } = run(w, 2)
    expect(news.flatMap((n) => (n.t === 'dropGone' && n.by ? [n] : []))).toEqual([coins, few].map((id) => ({ t: 'dropGone', id, by: 'a' })))
    expect(told.flatMap(({ msg }) => (msg.t === 'got' ? [msg] : []))).toMatchObject([{ kind: 'bandage', n: 1 }])
    expect(news.filter((n) => n.t === 'drop').at(-1)).toMatchObject({ drop: { id: more, n: 2 } })
    expect([a.coins, a.pack[1]!.n]).toEqual([3, most])
  })
  test('a pistol’s shot strikes the first in its way, robot or player', () => {
    const w = make()
    put(w, 'a', 0, 'pistol')
    const [b, c] = [put(w, 'b', 3), put(w, 'c', 5)]
    shoot(w, 'a')
    expect(HEALTH_MAX - b.health).toBeGreaterThan(GEAR.pistol.damage * SHOT.onPlayers * 0.8)
    expect(c.health).toBe(HEALTH_MAX)
    const was = b.health
    const z = w.horde.add('demolisher', X, b.y, Z + 1.5)
    const full = z.health
    run(w, 1)
    Object.assign(z, { x: X, z: Z + 1.5 })
    shoot(w, 'a')
    expect(z.health).toBeLessThan(full)
    expect(b.health).toBe(was)
  })
  test('what they wear takes off some of it', () => {
    const lost = (worn: Here['worn']) => {
      const w = make()
      put(w, 'a', 0, 'bat')
      const b = put(w, 'b', 1.2)
      b.worn = worn
      swing(w, 'a')
      return HEALTH_MAX - b.health
    }
    expect(lost({ body: 'hoodie' } as Here['worn'])).toBeLessThan(lost({}))
  })
  test('whoever is felled is told by whom and with what, and drops all they had', () => {
    const w = make()
    const a = put(w, 'a', 0, 'katana')
    const b = put(w, 'b', 1.2)
    Object.assign(b, { health: 5, coins: 70 })
    swing(w, 'a')
    const { news, told } = run(w, 0.1)
    const cause = { what: 'player' as const, by: { id: 'a', name: 'a' }, gear: 'katana' as const }
    expect(news.find((n) => n.t === 'died')).toMatchObject({ id: 'b', cause })
    expect(told.find((t) => t.to === 'b' && t.msg.t === 'fell')!.msg).toMatchObject({ cause })
    expect(b).toMatchObject({ isDown: true, coins: 0 })
    expect(a.life.felled).toBe(1)
    expect([...w.drops.values()].find((d) => d.kind === 'coins')).toMatchObject({ n: 70, of: 'b' })
    expect(causeText(cause, 'b')).toBe('a')
    const [a1, b1] = ['a', 'b'].map((id) => ({ id, name: id, side: 'player' as const }))
    expect(killText(killOf(a1, b1, cause))).toBe('a 使用武士刀击倒 b')
    // (The world's own people have no names but what they are.)
    const clerk = { what: 'player', by: { id: 'staff reeds 1-0', name: '' } } as const
    expect(causeText(clerk, 'b')).toBe('店员')
  })
  test('what is no weapon strikes as bare hands do', () => {
    const w = make()
    put(w, 'a', 0, 'bandage')
    put(w, 'b', 0.8).health = 1
    swing(w, 'a')
    const died = run(w, 0.1).news.find((n) => n.t === 'died')
    expect(died).toMatchObject({ id: 'b', cause: { what: 'player' } })
    expect(died!.t === 'died' && died!.cause.gear).toBeUndefined()
  })
  test('no one strikes another where it is safe; in a building left to the robots they do', () => {
    const lost = (isSafe: boolean) => {
      const w = make()
      const place = PLACES.find((p) => planOf(p.id)?.isSafe === isSafe && !planOf(p.id).isPrivate)!.id
      const [a, b] = [put(w, 'a', 0, 'bat'), put(w, 'b', 1.2)]
      for (const p of [a, b]) p.inside = { place, slot: 0, out: { x: X, y: p.y, z: Z, facing: 0 } }
      swing(w, 'a')
      return HEALTH_MAX - b.health
    }
    expect(lost(true)).toBe(0)
    expect(lost(false)).toBeGreaterThan(0)
  })
})

describe('up again after a fall', () => {
  const risen = () => {
    const w = make()
    const [a, b] = [put(w, 'a', 0, 'bat'), put(w, 'b', 1.2)]
    fell(w, b)
    w.hear('b', { t: 'rise' })
    // (Wherever that is.)
    const beside = () => Object.assign(b, { x: X, z: Z + 1.2, y: a.y, fallFrom: a.y })
    beside()
    return { w, a, b, beside }
  }
  test('until their page asks they are down, where they will be up again and out of all harm; only then their 5 seconds begin', () => {
    const w = make()
    const b = put(w, 'b', 1.2)
    w.drain()
    b.health = 0.5
    b.effects.bleeding = 60
    const told = run(w, 3).told.flatMap(({ to, msg }) => (to === 'b' && msg.t === 'fell' ? [msg] : []))
    expect(told).toHaveLength(1)
    const { at } = told[0]
    const near = (p: { x: number; y: number; z: number }) => Math.hypot(p.x - at.x, p.y - at.y, p.z - at.z)
    expect(near(b)).toBeLessThan(0.02)
    // (The loading screen: however long it takes.)
    const a = Object.assign(put(w, 'a', 0, 'bat'), { x: b.x, y: b.y, z: b.z - 1.2 })
    a.fallFrom = a.y
    w.horde.add('humanoid', b.x, b.y, b.z + 1)
    swing(w, 'a')
    run(w, 8)
    expect(b).toMatchObject({ isDown: true, health: HEALTH_MAX })
    w.hear('b', { t: 'rise' })
    w.hear('b', { t: 'here' })
    expect(b.isDown).toBe(false)
    expect(near(b)).toBeLessThan(2)
    expect(b.effects.proof).toBeCloseTo(ARRIVAL.proofS, 1)
  })
  test('what goes on where they fell goes on for them to see it, though no one else is there; not once they are up or gone', () => {
    const alone = (then: (w: World) => void) => {
      const w = new World(sandbox, VILLAGE, undefined, seeded(), () => 0, undefined, { isBuildable: false, hasRobots: true })
      const b = put(w, 'b')
      fell(w, b)
      const { id } = w.horde.add('humanoid', X, b.y, Z + 6)!
      const { news } = run(w, 5)
      expect(w.horde.all.has(id)).toBe(true)
      expect(news.some((n) => n.t === 'robotBlow' || n.t === 'robotGone')).toBe(false)
      then(w)
      run(w, 0.2)
      return w.horde.all.has(id)
    }
    expect(alone(() => {})).toBe(true)
    expect(alone((w) => w.leave('b'))).toBe(false)
  })
  test('nothing hurts one for 5 seconds, then all does', () => {
    const { w, b, beside } = risen()
    expect(ARRIVAL.proofS).toBe(5)
    swing(w, 'a')
    w.horde.add('humanoid', X, b.y, Z + 2)
    run(w, 4.5)
    expect(b.health).toBe(HEALTH_MAX)
    expect(isProof(b.effects)).toBe(true)
    run(w, 0.7)
    expect(isProof(b.effects)).toBe(false)
    beside()
    b.health = HEALTH_MAX
    w.horde.clear(b, 999)
    swing(w, 'a')
    expect(b.health).toBeLessThan(HEALTH_MAX)
  })
  test('whoever attacks has it no more', () => {
    const { w, b } = risen()
    swing(w, 'b', Math.PI)
    expect(isProof(b.effects)).toBe(false)
    swing(w, 'a')
    expect(b.health).toBeLessThan(HEALTH_MAX)
  })
  test('who goes and comes back has none, from the first moment', () => {
    const { w } = risen()
    const kept = structuredClone(w.leave('b')!)
    expect(kept.effects).toEqual({})
    const again = w.join('b', 'b', kept)
    expect(isProof(again.effects)).toBe(false)
    expect(again.sparedUntil).toBeLessThanOrEqual(w.time)
    swing(w, 'a')
    expect(again.health).toBeLessThan(HEALTH_MAX)
  })
})

describe('who is in the world', () => {
  test('everyone hears of what level a player is and which city they are in, and again only once either is another', () => {
    const w = make()
    const [a, b] = [put(w, 'a'), put(w, 'b', 2)]
    const city = cityOf(X, Z)
    expect(city).toBeTruthy()
    expect(w.infoOf(a).profile).toEqual({ level: 1, healthMost: HEALTH_MAX, city })
    run(w, 2)
    b.xp = xpAt(4)
    const told = () => run(w, 2).news.filter((n) => n.t === 'profile')
    expect(told()).toEqual([{ t: 'profile', id: 'b', profile: { level: 4, healthMost: healthMost({ xp: b.xp, effects: {} }).value, city } }])
    expect(told()).toEqual([])
    // (And of how much health they can have, which is told over their head.)
    b.points = { physique: 1 }
    expect(told()).toEqual([{ t: 'profile', id: 'b', profile: { level: 4, healthMost: healthMost(b).value, city } }])
  })
})
