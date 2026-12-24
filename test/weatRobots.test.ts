import variant from '@jitl/quickjs-ng-wasmfile-release-sync'
import { beforeAll, beforeEach, describe, expect, test } from 'vitest'
import { lookOf } from '@/weat/look'
import { HEALTH_MAX, type Rules } from '@/weat/day'
import { type Effects, give, isLame, restOf } from '@/weat/effectKinds'
import { type Kept, World } from '@/weat/game'
import { addTo, FISTS, GEAR, gearOf, isSpoiled, move, newPack, newStack, type Pack, PACK_SLOTS, STACK_N, swingCost, takesOf, weaponAt } from '@/weat/gear'
import { chunkOf, HEIGHT } from '@/weat/grid'
import { cellOf } from '@/weat/kinds'
import { isLyingSeen, LIES_MS } from '@/weat/lying'
import type { FromWorld, News } from '@/weat/net'
import { Sandbox } from '@/weat/sandbox'
import { STAMINA_MAX } from '@/weat/stamina'
import { dropsOf, nextKind, ROBOT_KINDS, robotOf } from '@/weat/robots'
import { VILLAGE } from './weatVillage'

let sandbox: Sandbox
beforeAll(async () => {
  sandbox = await Sandbox.make(variant)
})
const seeded = (seed = 3) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32
const NOON = Date.UTC(2026, 11, 21, 20)
const LOCKED: Rules = { isBuildable: false, hasRobots: true }
/** The land left as it is; and nothing comes by itself, but where a test asks for it. */
const make = (kept?: Kept, rules: Rules = { ...LOCKED, hasRobots: false }) => new World(sandbox, VILLAGE, kept, seeded(), () => NOON, undefined, rules)
function run(w: World, s: number, each?: () => void) {
  const news: News[] = []
  const told: FromWorld[] = []
  for (let i = 0; i < s * 10; i++) {
    each?.()
    w.tick(0.1)
    const d = w.drain()
    news.push(...d.all.news)
    told.push(...d.each.map((e) => e.msg))
  }
  return { news, told }
}
const has = (news: News[], t: News['t']) => news.some((n) => n.t === t)
function put(w: World, x: number, z: number) {
  const p = w.join('a', '甲')
  Object.assign(p, { x, z, y: w.grid.floorUnder(x, z, HEIGHT), facing: 0, sparedUntil: 0 })
  return p
}
const robotAt = (w: World, kind: (typeof ROBOT_KINDS)[number], x: number, z: number) => w.horde.add(kind, x, w.grid.floorUnder(x, z, HEIGHT), z)
/** Open, level ground of the village. */
const [X, Z] = [47.5, 47.5]

describe('one whose page is still loading', () => {
  const beside = (w: World, x: number, isComing: boolean) => Object.assign(w.join('b', '乙', null, isComing), { gender: 'female' as const, look: lookOf('b'), x, z: Z, y: w.grid.floorUnder(x, Z, HEIGHT) })
  test('is met by no one while it does; and by all, a while after it has', () => {
    const w = make(undefined, LOCKED)
    const p = beside(w, X, true)
    robotAt(w, 'hound', X + 3, Z)
    const loading = run(w, 20)
    expect(p.health).toBe(HEALTH_MAX)
    expect(has(loading.news, 'came')).toBe(false)
    w.blast(X, p.y, Z + 1, 3, null, { what: 'bomb', by: null })
    expect(p.health).toBe(HEALTH_MAX)
    w.horde.all.clear()
    w.hear('b', { t: 'here' })
    robotAt(w, 'hound', X + 3, Z)
    expect(has(run(w, 4).news, 'came')).toBe(true)
    expect(p.health).toBe(HEALTH_MAX)
    run(w, 12)
    expect(p.health).toBeLessThan(HEALTH_MAX)
  })
  test('has so long for it and no longer, and one who has been here before is let be no more once it has', () => {
    const met = (until: (w: World) => void) => {
      const w = make(undefined, LOCKED)
      const kept = structuredClone(w.playerKept(beside(w, X, false)))
      w.leave('b')
      const p = Object.assign(w.join('b', '乙', kept, true), { gender: 'female' as const, look: lookOf('b'), x: X, z: Z, y: w.grid.floorUnder(X, Z, HEIGHT) })
      until(w)
      w.horde.all.clear()
      robotAt(w, 'hound', X + 3, Z)
      run(w, 4)
      return p.health < HEALTH_MAX
    }
    expect(met((w) => run(w, 30))).toBe(false)
    expect(met((w) => run(w, 41))).toBe(true)
    expect(met((w) => w.hear('b', { t: 'here' }))).toBe(true)
  })
  test('is not among the others until then, nor taken for one who is here', () => {
    const w = make()
    const a = put(w, X, Z)
    beside(w, X + 2, true)
    expect(w.hello(a).players).toEqual([])
    // (What a page without the word does is as good as it.)
    w.hear('b', { t: 'swing', facing: 0 })
    expect(w.hello(a).players.map((q) => q.id)).toEqual(['b'])
  })
})

describe('the land is left as it is', () => {
  test('what was built and broken before is gone, and kept no more', () => {
    const built = (kept?: Kept) => make(kept, { isBuildable: true, hasRobots: false })
    const was = built()
    const p = put(was, X, Z)
    const at = { x: 47, y: p.y - 1, z: 48 }
    for (let i = 0; i < 4; i++) was.tick(0.2), was.hear('a', { t: 'dig', ...at })
    was.hear('a', { t: 'dig', ...at })
    expect(was.grid.get(at.x, at.y, at.z)).toBe(0)
    const kept = was.save() as Kept
    const c = `chunk:${chunkOf(at.x, at.z)}`
    expect(kept[c]).toBeInstanceOf(Uint8Array)
    expect(built(structuredClone(kept)).grid.get(at.x, at.y, at.z)).toBe(0)
    const w = make(structuredClone(kept))
    expect(w.grid.get(at.x, at.y, at.z)).not.toBe(0)
    expect(w.save()[c]).toBeNull()
  })
  test('it is not dug, built on or blown up', () => {
    const w = make()
    const p = put(w, X, Z)
    const y = p.y
    const before = [w.grid.get(47, y - 1, 48), w.grid.get(47, y, 48)]
    w.hear('a', { t: 'dig', x: 47, y: y - 1, z: 48 })
    w.hear('a', { t: 'put', x: 47, y, z: 48, cell: cellOf('brick') })
    w.hear('a', { t: 'bomb', x: X, y: y + 0.4, z: Z + 1 })
    const { news } = run(w, 6)
    expect([w.grid.get(47, y - 1, 48), w.grid.get(47, y, 48)]).toEqual(before)
    expect(has(news, 'blast')).toBe(false)
    expect(p.health).toBe(HEALTH_MAX)
  })
  test('health does not come back by itself', () => {
    const w = make()
    const p = put(w, X, Z)
    p.health = 40
    run(w, 60)
    expect(p.health).toBe(40)
  })
})

describe('fighting', () => {
  const locked = () => make(undefined, LOCKED)
  test('a robot comes, strikes, and is killed: for experience, never for coins', () => {
    const w = locked()
    const p = put(w, X, Z)
    w.horde.clear(p, 999)
    robotAt(w, 'humanoid', X, Z + 6)
    const first = run(w, 12)
    expect(has(first.news, 'robotBlow')).toBe(true)
    expect(p.health).toBeLessThan(HEALTH_MAX)
    p.isSafe = true
    const left = p.pack[0]!.left!
    const { news, told } = run(w, 12, () => {
      const z = [...w.horde.all.values()].sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]
      if (z) w.hear('a', { t: 'swing', facing: Math.atan2(z.x - p.x, z.z - p.z) })
    })
    expect(has(news, 'robotDied')).toBe(true)
    expect(p.xp).toBeGreaterThanOrEqual(robotOf('humanoid').xp)
    expect(p.coins).toBe(0)
    expect(p.life.slain).toBeGreaterThan(0)
    expect(told.some((m) => m.t === 'got' && m.coins)).toBe(false)
    expect(p.pack[0]!.left).toBeLessThan(left)
  })
  test('a patrol calls for as long as it is after someone: its siren is on from its first call until it has lost them, and whoever comes meanwhile is told', () => {
    const w = make(undefined, LOCKED)
    const p = put(w, X, Z)
    w.horde.all.clear()
    const z = robotAt(w, 'patrol', X, Z + 8)
    const calls = (s: number) => run(w, s, () => (p.health = HEALTH_MAX)).news.flatMap((n) => (n.t === 'robotCalls' && n.id === z.id ? [n.is] : []))
    // (Longer than from one call to the next.)
    expect(calls(30)).toEqual([true])
    expect(w.horde.infoOf(z).isCalling).toBe(true)
    // (Out of its sight, and not so far that it is let go.)
    p.x += 60
    expect(calls(15)).toEqual([false])
    expect(w.horde.infoOf(z).isCalling).toBeUndefined()
  })
  test('a swing strikes what is before one and in reach, no more', () => {
    const w = locked()
    const p = put(w, X, Z)
    w.horde.clear(p, 999)
    const [near, far, back] = [robotAt(w, 'humanoid', X, Z + 1), robotAt(w, 'humanoid', X, Z + 3), robotAt(w, 'humanoid', X, Z - 1)]
    expect(w.horde.swing(p, 0, GEAR.knife, 1)).toBe(1)
    const full = robotOf('humanoid').health
    expect(near.health).toBeLessThan(full)
    expect([far.health, back.health]).toEqual([full, full])
  })
  test('a long weapon sweeps through all before one, each less than the one before; a short one strikes one', () => {
    const w = locked()
    const p = put(w, X, Z)
    const full = robotOf('demolisher').health
    const lost = (kind: 'knife' | 'katana') => {
      w.horde.clear(p, 999)
      const ring = [0, -0.6, 0.6, -1.1, 1.1, Math.PI].map((a, i) => robotAt(w, 'demolisher', X + Math.sin(a) * (1.2 + i * 0.05), Z + Math.cos(a) * (1.2 + i * 0.05)))
      for (const z of ring) z.prey = 'a'
      const n = w.horde.swing(p, 0, GEAR[kind], 1)
      return { n, lost: ring.map((z) => full - z.health), ring }
    }
    const katana = lost('katana')
    expect(katana.n).toBe(5)
    expect(katana.lost[5]).toBe(0)
    expect(Math.min(...katana.lost.slice(0, 5))).toBeGreaterThan(0)
    expect(katana.lost[0]).toBeGreaterThan(katana.lost[4])
    // Each is thrown its own way, from the one who swung.
    expect(katana.ring[3].push.x).toBeLessThan(0)
    expect(katana.ring[4].push.x).toBeGreaterThan(0)
    const knife = lost('knife')
    expect(knife.n).toBe(1)
    expect(knife.lost[0]).toBeGreaterThan(0)
  })
  test('each weapon has its own time between swings, and no one swings sooner', () => {
    for (const kind of ['knife', 'baton', 'bat', 'sledgehammer'] as const) {
      const w = locked()
      const p = put(w, X, Z)
      w.horde.clear(p, 999)
      Object.assign(p, { isTireless: true })
      p.pack[0] = newStack(kind, NOON)
      const { news } = run(w, 12, () => w.hear('a', { t: 'swing', facing: 0 }))
      const swings = news.filter((n) => n.t === 'swing').length
      expect(swings).toBeGreaterThan((12 / GEAR[kind].everyS) * 0.75)
      expect(swings).toBeLessThan((12 / GEAR[kind].everyS) * 1.25)
    }
    const times = (['knife', 'baton', 'bat', 'fireAxe', 'sledgehammer', 'ram'] as const).map((k) => GEAR[k].everyS)
    expect(times).toEqual([...times].sort((a, b) => a - b))
  })
  test('it comes round a wall', () => {
    const w = locked()
    const p = put(w, X, Z)
    w.horde.clear(p, 999)
    p.isSafe = true
    const y = p.y
    for (let x = 43; x <= 51; x++) for (const h of [0, 1, 2]) w.grid.set(x, y + h, 50, cellOf('brick'))
    const z = robotAt(w, 'humanoid', X, Z + 5)
    w.horde.noise(p, 99)
    run(w, 25, () => w.horde.noise(p, 99))
    expect(Math.hypot(z.x - p.x, z.z - p.z)).toBeLessThan(1.6)
  })
  test('they come by themselves near someone, never close by', () => {
    const w = locked()
    const p = put(w, 8.5, 55.5)
    p.isSafe = true
    const came = run(w, 60).news.flatMap((n) => (n.t === 'robot' ? [Math.hypot(n.robot.x - p.x, n.robot.z - p.z)] : []))
    expect(came.length).toBeGreaterThan(0)
    expect(Math.min(...came)).toBeGreaterThan(40)
  })
  test('a weapon worn through breaks, and the next is fists', () => {
    const w = locked()
    const p = put(w, X, Z)
    w.horde.clear(p, 999)
    p.pack[0]!.left = 1
    robotAt(w, 'demolisher', X, Z + 1)
    w.hear('a', { t: 'swing', facing: 0 })
    expect(p.pack[0]).toBeNull()
    expect(weaponAt(p.pack, 0)).toBe(FISTS)
  })
  describe('a death', () => {
    const fall = (w: World) => {
      const p = put(w, X, Z)
      p.pack[1] = newStack('water', NOON, 3)
      p.pack[4] = newStack('bat', NOON)
      p.pack[4]!.left = 7
      Object.assign(p, { coins: 100, hand: 4, health: 1, effects: { bleeding: 60 } })
      run(w, 4)
      expect(p.isDown).toBe(true)
      return p
    }
    const lying = (w: World) => [...w.drops.values()].map((d) => [d.kind, d.n]).sort()
    const ALL = [['bat', 1], ['coins', 100], ['knife', 1], ['water', 3]]

    test('leaves all they had where they fell, and they begin again with a knife', () => {
      const w = locked()
      const p = fall(w)
      expect(lying(w)).toEqual(ALL)
      for (const d of w.drops.values()) expect(Math.hypot(d.x - X, d.z - Z)).toBeLessThan(2.5)
      expect(p).toMatchObject({ coins: 0, hand: 0, effects: {} })
      expect(p.pack.filter(Boolean).map((s) => s!.kind)).toEqual(['knife'])
    })
    test('is kept at once, and what was left is there again after a restart, to be taken up as it was', () => {
      const w = locked()
      const p = put(w, X, Z)
      w.save()
      fall(w)
      expect(w.isMarked).toBe(true)
      const kept = structuredClone(w.save()) as Kept
      expect(kept['player:a']).toMatchObject({ coins: 0 })
      const again = make(kept)
      expect(lying(again)).toEqual(ALL)
      const q = again.join('a', '甲', w.leave('a'))
      expect(again.hello(q).drops.every((d) => d.of === p.id)).toBe(true)
      for (const d of [...again.drops.values()]) Object.assign(q, { x: d.x, y: d.y, z: d.z, sparedUntil: Infinity }), run(again, 0.2)
      expect(again.drops.size).toBe(0)
      expect(q.coins).toBe(100)
      expect(q.pack.find((s) => s?.kind === 'bat')?.left).toBe(7)
      const gone = again.save()
      for (const key of Object.keys(kept).filter((k) => k.startsWith('drop:'))) expect(gone[key]).toBeNull()
    })
    test('is marked where it was, over a restart, until they have been back there', () => {
      const w = locked()
      put(w, X, Z)
      fall(w)
      const kept = structuredClone(w.save()) as Kept
      const again = make(kept)
      const q = again.join('a', '甲', w.leave('a'))
      const { fellAt } = again.hello(q).own
      expect(Math.hypot(fellAt!.x - X, fellAt!.z - Z)).toBeLessThan(1)
      const comeTo = (x: number) => {
        Object.assign(q, { x, y: again.grid.floorUnder(x, Z, 20), z: Z, budget: 9, sparedUntil: Infinity })
        again.hear('a', { t: 'me', x: q.x, y: q.y, z: q.z, facing: 0, isMoving: false })
      }
      comeTo(X - 8)
      expect(q.fellAt).toEqual(fellAt)
      comeTo(X - 3)
      expect(q.fellAt).toBeNull()
      expect(again.drain().each.some((e) => e.to === 'a' && e.msg.t === 'own' && e.msg.fellAt === null)).toBe(true)
      expect(make(structuredClone(again.save()) as Kept).join('a', '甲', again.leave('a')).fellAt).toBeNull()
    })
    test('a place marked on the map is theirs alone, over a restart, until they come there', () => {
      const w = locked()
      const p = put(w, X, Z)
      w.hear(p.id, { t: 'mark', at: { x: X + 30, z: Z } })
      w.hear(p.id, { t: 'mark', at: { x: Infinity, z: Z } })
      expect(p.mark).toEqual({ x: X + 30, z: Z })
      const { all, each } = w.drain()
      expect(JSON.stringify(all)).not.toContain('mark')
      expect(each.filter((e) => e.msg.t === 'own' && e.msg.mark).every((e) => e.to === p.id)).toBe(true)
      const again = make(structuredClone(w.save()) as Kept)
      const q = again.join(p.id, '甲', w.leave(p.id))
      expect(again.hello(q).own.mark).toEqual({ x: X + 30, z: Z })
      const comeTo = (x: number) => {
        Object.assign(q, { x, y: again.grid.floorUnder(x, Z, 20), z: Z, budget: 9, sparedUntil: Infinity })
        again.hear(q.id, { t: 'me', x: q.x, y: q.y, z: q.z, facing: 0, isMoving: false })
      }
      comeTo(X + 20)
      expect(q.mark).not.toBeNull()
      comeTo(X + 27)
      expect(q.mark).toBeNull()
      again.hear(q.id, { t: 'mark', at: { x: X, z: Z } })
      again.hear(q.id, { t: 'mark', at: null })
      expect(q.mark).toBeNull()
    })
    describe('leaves it for ten minutes of the earth', () => {
      let now = NOON
      const at = (kept?: Kept) => new World(sandbox, VILLAGE, kept, seeded(), () => now, undefined, { ...LOCKED, hasRobots: false })
      beforeEach(() => void (now = NOON))

      test('and then it is gone, and the place is marked no more', () => {
        const w = at()
        const p = fall(w)
        expect(w.hello(p).drops.every((d) => d.goesAt === NOON + LIES_MS)).toBe(true)
        now += LIES_MS - 1
        run(w, 1)
        expect(w.drops.size).toBe(4)
        expect(p.fellAt).not.toBeNull()
        w.drain()
        now += 1
        // (One who stands there as it goes has none of it.)
        Object.assign(p, { isDown: false, x: X, z: Z, y: w.grid.floorUnder(X, Z, 20), sparedUntil: Infinity })
        w.tick(0.1)
        expect(w.drops.size).toBe(0)
        expect(p).toMatchObject({ fellAt: null, coins: 0 })
        const gone = w.drain().all.news.filter((n) => n.t === 'dropGone')
        expect(gone).toHaveLength(4)
        expect(gone.some((n) => n.by)).toBe(false)
      })
      test('over a restart, with no one in the world', () => {
        const w = at()
        fall(w)
        const kept = structuredClone(w.save()) as Kept
        const player = w.leave('a')
        now += LIES_MS - 1000
        expect(at(structuredClone(kept)).join('a', '甲', structuredClone(player)).fellAt).not.toBeNull()
        now += 1000
        const again = at(kept)
        const q = again.join('a', '甲', player)
        expect(again.hello(q)).toMatchObject({ drops: [], own: { fellAt: null } })
        run(again, 0.2)
        const saved = again.save()
        const keys = Object.keys(kept).filter((k) => k.startsWith('drop:'))
        expect(keys).toHaveLength(4)
        for (const key of keys) expect(saved[key]).toBeNull()
      })
      test('and what was kept before there was such an end, for ten minutes from then on', () => {
        const w = at()
        fall(w)
        const kept = structuredClone(w.save()) as Kept
        for (const [key, d] of Object.entries(kept)) if (key.startsWith('drop:')) delete (d as { laidAt?: number }).laidAt, Object.assign(d as object, { until: NOON + 24 * 3_600_000 })
        now += 3 * 3_600_000
        const again = at(kept)
        now += LIES_MS - 1000
        // (Started again meanwhile, it is not longer.)
        const once = at({ ...kept, ...(structuredClone(again.save()) as Kept) })
        run(once, 0.2)
        expect(once.drops.size).toBe(4)
        now += 1000
        run(once, 0.2)
        expect(once.drops.size).toBe(0)
      })
      test('and the place is marked no more once others have taken it all', () => {
        const w = at()
        const p = fall(w)
        const q = w.join('b', '乙')
        expect(p.fellAt).not.toBeNull()
        for (const d of [...w.drops.values()]) {
          Object.assign(q, { x: d.x, y: d.y, z: d.z, sparedUntil: Infinity })
          run(w, 0.2)
        }
        expect(w.drops.size).toBe(0)
        expect(p.fellAt).toBeNull()
      })
    })
    test('what lies there blinks as it is about to go, quicker and quicker, and not before', () => {
      const seen = Array.from({ length: 6000 }, (_, i) => isLyingSeen(60_000 - i * 10))
      expect(seen.slice(0, 3000).every(Boolean)).toBe(true)
      const blinks = (from: number, to: number) => seen.slice(from, to).filter((s, i) => i && !s && seen[from + i - 1]).length
      expect(blinks(3000, 3500)).toBeGreaterThan(3)
      expect(blinks(5500, 6000)).toBeGreaterThan(blinks(3000, 3500) * 2)
      expect(blinks(5500, 6000)).toBeLessThanOrEqual(15)
    })
  })
})

describe('what is carried', () => {
  test('one begins with a small knife alone', () => {
    const w = make()
    const p = put(w, X, Z)
    expect(p.pack.filter(Boolean).map((s) => s!.kind)).toEqual(['knife'])
  })
  test('goes on others of its kind, then in the first empty place, and what does not fit is left', () => {
    const pack = newPack(NOON)
    expect(addTo(pack, newStack('water', NOON, STACK_N + 2))).toBe(0)
    expect(pack.slice(1, 3).map((s) => s?.n)).toEqual([STACK_N, 2])
    const full: Pack = Array.from({ length: PACK_SLOTS }, () => newStack('knife', NOON))
    expect(addTo(full, newStack('water', NOON, 3))).toBe(3)
  })
  test('is moved, two alike put together as old as the older', () => {
    const pack = newPack(NOON)
    pack[1] = newStack('apple', NOON, 2)
    pack[2] = newStack('apple', NOON - 86_400_000, 2)
    move(pack, 1, 2)
    expect([pack[1], pack[2]?.n]).toEqual([null, 4])
    expect(pack[2]!.until).toBe(newStack('apple', NOON - 86_400_000).until)
    move(pack, 0, 2)
    expect(pack[0]?.kind).toBe('apple')
  })
  test('medicine heals, ends what it can and is not wasted; food goes bad', () => {
    const w = make()
    const p = put(w, X, Z)
    p.pack[1] = newStack('bandage', NOON, 2)
    w.hear('a', { t: 'use', slot: 1 })
    expect(p.pack[1]!.n).toBe(2)
    Object.assign(p, { health: 50, effects: { bleeding: 20 } })
    // (Bleeding on meanwhile does not break it off.)
    w.hear('a', { t: 'use', slot: 1 })
    run(w, takesOf(GEAR.bandage) - 0.5)
    expect(p.pack[1]!.n).toBe(2)
    expect(p.health).toBeLessThan(50)
    expect(has(run(w, 1).news, 'used')).toBe(true)
    expect(p.pack[1]!.n).toBe(1)
    expect(p.health).toBeGreaterThan(55)
    expect(p.effects.bleeding).toBeUndefined()
    expect(isSpoiled(newStack('sandwich', NOON), NOON + 5 * 3_600_000)).toBe(true)
    expect(isSpoiled(newStack('cannedBeans', NOON), NOON + 365 * 86_400_000)).toBe(false)
  })
  test('one eats and drinks with nothing lacking: it is used up, gives what it gives, and nothing goes over its most', () => {
    const w = make()
    const p = put(w, X, Z)
    const { health, stamina } = p
    const most = stamina.most
    for (const kind of ['apple', 'water', 'soda'] as const) {
      p.pack[1] = newStack(kind, NOON, 2)
      w.hear('a', { t: 'use', slot: 1 })
      expect(run(w, takesOf(GEAR[kind]) + 0.2).news, kind).toContainEqual({ t: 'used', id: 'a', isDone: true })
      expect([p.pack[1]!.n, p.health, p.stamina.left, p.stamina.most], kind).toEqual([1, health, most, most])
    }
    expect(p.effects.energized).toBeGreaterThan(0)
  })
  test('eating takes its time, each thing its own, and is seen by all', () => {
    const w = make()
    const p = put(w, X, Z)
    p.pack[1] = newStack('energyBar', NOON, 2)
    p.pack[2] = newStack('cannedBeans', NOON)
    p.health = 50
    expect(takesOf(GEAR.cannedBeans)).toBeGreaterThan(takesOf(GEAR.energyBar))
    w.hear('a', { t: 'use', slot: 1 })
    const { news } = run(w, 1)
    expect(news).toContainEqual({ t: 'uses', id: 'a', kind: 'energyBar', slot: 1, s: takesOf(GEAR.energyBar), goneS: 0 })
    expect(w.hello(p).uses).toEqual([{ t: 'uses', id: 'a', kind: 'energyBar', slot: 1, s: takesOf(GEAR.energyBar), goneS: 1 }])
    // No running with one's mouth full; and to ask again is not to begin again.
    w.hear('a', { t: 'me', x: p.x, y: p.y, z: p.z, facing: 0, isMoving: true, isRunning: true })
    expect(p.isRunning).toBe(false)
    w.hear('a', { t: 'use', slot: 1 })
    expect(run(w, takesOf(GEAR.energyBar)).news).toContainEqual({ t: 'used', id: 'a', isDone: true })
    expect([p.pack[1]!.n, p.health]).toEqual([1, 54])
    expect(w.hello(p).uses).toEqual([])
    // One thing at a time: the second takes the first's place.
    w.hear('a', { t: 'use', slot: 1 })
    run(w, 1)
    w.hear('a', { t: 'use', slot: 2 })
    run(w, takesOf(GEAR.cannedBeans) + 0.2)
    expect([p.pack[1]!.n, p.pack[2]]).toEqual([1, null])
  })
  test('eating is broken off by a blow, a swing, another thing in hand or its being gone, and nothing is used up', () => {
    const breaks: [string, (w: World) => void][] = [
      ['a blow', (w) => robotAt(w, 'humanoid', X, Z + 0.8)],
      ['a swing', (w) => w.hear('a', { t: 'swing', facing: 0 })],
      ['another in hand', (w) => w.hear('a', { t: 'hand', slot: 3 })],
      ['asked to', (w) => w.hear('a', { t: 'useStop' })],
      ['moved', (w) => w.hear('a', { t: 'move', from: 1, to: 5 })],
      ['thrown away', (w) => w.hear('a', { t: 'discard', slot: 1 })],
    ]
    for (const [what, act] of breaks) {
      const w = make(undefined, what === 'a blow' ? LOCKED : undefined)
      const p = put(w, X, Z)
      Object.assign(p.stamina, { left: 5 })
      p.pack[1] = newStack('cannedBeans', NOON)
      w.hear('a', { t: 'use', slot: 1 })
      run(w, 0.5)
      act(w)
      const { news } = run(w, takesOf(GEAR.cannedBeans) + 1)
      expect(news, what).toContainEqual({ t: 'used', id: 'a', isDone: false })
      expect(news, what).not.toContainEqual({ t: 'used', id: 'a', isDone: true })
      expect(p.effects.fed, what).toBeUndefined()
      if (what !== 'thrown away') expect(p.pack.some((s) => s?.kind === 'cannedBeans'), what).toBe(true)
    }
  })
  test('a heavy weapon takes more to swing', () => {
    expect(swingCost(GEAR.sledgehammer)).toBeGreaterThan(swingCost(GEAR.knife) * 5)
  })
  test('what was thrown away can be picked up again', () => {
    const w = make()
    const p = put(w, X, Z)
    w.hear('a', { t: 'discard', slot: 0 })
    expect(p.pack[0]).toBeNull()
    const [d] = w.drops.values()
    run(w, 4)
    expect(p.pack[0]).toBeNull()
    // (A step to it is enough.)
    Object.assign(p, { x: d.x, z: d.z })
    run(w, 1)
    expect(p.pack[0]?.kind).toBe('knife')
  })
  test('one from before all this has a knife and full stamina', () => {
    const w = make()
    put(w, X, Z)
    const { pack: _, hand: _h, coins: _c, effects: _e, stamina: _s, ...old } = w.leave('a')!
    const p = w.join('a', '甲', old)
    expect(p).toMatchObject({ coins: 0, effects: {}, stamina: { left: STAMINA_MAX } })
    expect(p.pack[0]?.kind).toBe('knife')
  })
})

describe('what one is under', () => {
  test('a broken leg does not run, but for a painkiller; energy brings stamina back faster', () => {
    const e: Effects = {}
    give(e, 'fracture', 60)
    expect(isLame(e)).toBe(true)
    give(e, 'numb', 60)
    expect(isLame(e)).toBe(false)
    expect(restOf({ energized: 5 })).toBe(2)
  })
  test('an infection stays till it is cured, and does not kill', () => {
    const w = make()
    const p = put(w, X, Z)
    Object.assign(p, { health: 26, effects: { infection: null } })
    run(w, 60)
    expect(p.effects.infection).toBeNull()
    expect(p.health).toBeGreaterThan(24)
  })
})

describe('the kinds', () => {
  test('each can come in time, and leaves only what there is', () => {
    const rnd = seeded(9)
    const seen = new Set(Array.from({ length: 4000 }, () => nextKind(1200, true, rnd)))
    // (But for those that only hold the wall round the land.)
    expect([...seen].sort()).toEqual(ROBOT_KINDS.filter((k) => robotOf(k).share > 0).sort())
    expect(new Set(Array.from({ length: 300 }, () => nextKind(0, false, rnd))).has('demolisher')).toBe(false)
    for (const k of ROBOT_KINDS) for (let i = 0; i < 100; i++) {
      for (const d of dropsOf(k, NOON, rnd)) expect(gearOf(d.kind)).toBeTruthy()
    }
  })
  test('leave, all of them together, about one thing to eat or drink in five, and medicine in ten', () => {
    const rnd = seeded(4)
    const left = Array.from({ length: 20000 }, () => dropsOf(nextKind(1200, false, rnd), NOON, rnd)).flat()
    const share = (...is: string[]) => left.filter((d) => is.includes(gearOf(d.kind).is)).reduce((n, d) => n + d.n, 0) / 20000
    expect(share('food')).toBeGreaterThan(0.17)
    expect(share('food')).toBeLessThan(0.25)
    expect(share('medicine')).toBeGreaterThan(0.09)
    expect(share('medicine')).toBeLessThan(0.17)
    expect(share('material')).toBeLessThan(0.7)
  })
})
