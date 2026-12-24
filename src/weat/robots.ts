// The kinds of robots, each its own numbers: what horde.ts moves them by, and stage and page show.

import type { EffectKind } from './effectKinds'
import { gearOf, newStack, type GearKind, type Stack } from './gear'
import { numbers, numbersAt, onNumbers } from './numbers'
import { rollQuality } from './quality'

/**
 * `v`: how fast it comes once it has seen someone (m/s; one walks at 2 and runs at 5.4), and `strollV` before.
 * `damage` and `everyS`: its blow. `mass`: how hard it is to throw back, and to stop as it strikes (1: a man's).
 * `gives`: what its blow may leave one with: how likely, and for how long (s). `share`: how many of it there are among
 * the rest, once someone has lived so long (`fromS`); `xp`: the experience it brings (attributes.ts); coins it never does (errands.ts).
 */
export type RobotInfo = {
  health: number
  v: number
  strollV: number
  damage: number
  everyS: number
  reach: number
  mass: number
  h: number
  xp: number
  share: number
  fromS: number
  gives?: readonly { effect: EffectKind; chance: number; s: number }[]
  /** Blows from the front do it only so much harm. */
  guard?: number
  /** It sprays at what is so far off (m), and stays there. */
  sprayR?: number
  /** It bursts as it dies, or beside someone: so far (m), so hard. */
  burst?: { r: number; damage: number }
  /** Its siren calls those within so far (m). */
  callR?: number
  /** How likely it leaves something, how good that is (`luck`: quality.ts; 1 without it), what, by how many shares each has, and how many things (`things`; one without it): from, and so many more at the most. `parts`: the same of its parts, where those are what it leaves. */
  dropChance: number
  luck?: number
  drops: Shares
  things?: Many
  parts?: Many
}
type Shares = Partial<Record<GearKind, number>>
type Many = readonly [least: number, more: number]

/** What a courier was on its way with. (It is most of the food and medicine that robots leave: many carry none.) */
const GOODS: Shares = {
  water: 14, energyBar: 12, chips: 8, soda: 8, jerky: 6, cannedBeans: 6, apple: 5, bread: 4, sportsDrink: 6, sandwich: 4, duckNeck: 3,
  bandage: 16, painkiller: 4, splint: 3, antibiotics: 3, firstAidKit: 1.5,
}
/** What one with hands may hold. */
const HELD: Shares = { kitchenKnife: 3, fryingPan: 3, wrench: 3, bat: 3, golfClub: 2, crowbar: 2, shovel: 2, machete: 1, baton: 1, fireAxe: 0.5, sledgehammer: 0.4, katana: 0.2 }

const CUT = { effect: 'bleeding', chance: 0.12, s: 25 } as const
/** (Rust and filth in the wound.) */
const FILTH = { effect: 'infection', chance: 0.03, s: 0 } as const
/** What only a doctor ends. */
const NERVE_DAMAGE = { effect: 'nerveDamage', chance: 0.05, s: 0 } as const
const TRAUMA = { effect: 'trauma', chance: 0.18, s: 0 } as const
/** (Torn open.) */
const GASH = { effect: 'hemorrhage', chance: 0.04, s: 0 } as const
/** (What more than one kind does.) */
const SHARED: readonly object[] = [CUT, FILTH, NERVE_DAMAGE, TRAUMA, GASH]
numbersAt('wounds', {
  bleeding: [CUT, 'chance', 0, 1],
  bleedingS: [CUT, 's', 0, 3600, 'whole'],
  hemorrhage: [GASH, 'chance', 0, 1],
  infection: [FILTH, 'chance', 0, 1],
  nerveDamage: [NERVE_DAMAGE, 'chance', 0, 1],
  trauma: [TRAUMA, 'chance', 0, 1],
})

export const ROBOTS = {
  humanoid: { health: 48, v: 1.35, strollV: 0.5, damage: 9, everyS: 1.5, reach: 0.95, mass: 1, h: 1.7, xp: 10, share: 50, fromS: 0, gives: [CUT, FILTH], dropChance: 0.35, drops: { ...HELD, parts: 26, bandage: 4 }, parts: [1, 1] },
  courier: { health: 26, v: 0.8, strollV: 0.3, damage: 8, everyS: 1.3, reach: 0.9, mass: 0.7, h: 0.6, xp: 8, share: 12, fromS: 30, gives: [{ effect: 'bleeding', chance: 0.35, s: 30 }, FILTH], dropChance: 0.95, drops: GOODS, things: [2, 1] },
  hound: { health: 32, v: 3.9, strollV: 0.8, damage: 8, everyS: 1, reach: 0.95, mass: 0.8, h: 0.95, xp: 16, share: 12, fromS: 90, gives: [CUT, FILTH, GASH], dropChance: 0.4, luck: 1.5, drops: { parts: 1 }, parts: [1, 2] },
  charger: { health: 70, v: 1, strollV: 0.4, damage: 0, everyS: 2, reach: 1.2, mass: 1.6, h: 1.65, xp: 20, share: 7, fromS: 150, burst: { r: 2.6, damage: 34 }, dropChance: 0.6, drops: { parts: 1 }, parts: [3, 3] },
  sprayer: { health: 40, v: 1.25, strollV: 0.5, damage: 7, everyS: 2.6, reach: 0.95, mass: 0.9, h: 1.6, xp: 20, share: 8, fromS: 180, gives: [{ effect: 'poison', chance: 1, s: 0 }, NERVE_DAMAGE], sprayR: 8, dropChance: 0.45, drops: { antibiotics: 20, parts: 40 }, parts: [1, 2] },
  patrol: { health: 36, v: 1.7, strollV: 0.4, damage: 6, everyS: 1.2, reach: 0.95, mass: 0.8, h: 1.6, xp: 20, share: 5, fromS: 240, gives: [CUT], callR: 40, dropChance: 0.5, drops: { painkiller: 30, bandage: 30, splint: 10, parts: 20 }, parts: [1, 2] },
  riot: { health: 110, v: 1.2, strollV: 0.5, damage: 14, everyS: 1.6, reach: 1, mass: 1.8, h: 1.75, xp: 40, share: 6, fromS: 240, guard: 0.4, gives: [CUT, NERVE_DAMAGE], dropChance: 0.8, luck: 1.5, drops: { baton: 90, firstAidKit: 25, pistolRounds: 40, bandage: 20, parts: 60 }, parts: [2, 2] },
  demolisher: { health: 200, v: 1.15, strollV: 0.4, damage: 26, everyS: 2.2, reach: 1.25, mass: 3.5, h: 2.1, xp: 60, share: 4, fromS: 300, gives: [{ effect: 'fracture', chance: 0.2, s: 0 }, TRAUMA, GASH], dropChance: 1, luck: 2, drops: { sledgehammer: 20, fireAxe: 20, firstAidKit: 25, parts: 60 }, parts: [5, 5] },
} satisfies Record<string, RobotInfo>

export type RobotKind = keyof typeof ROBOTS
export const ROBOT_KINDS = Object.keys(ROBOTS) as RobotKind[]
for (const kind of ROBOT_KINDS) {
  const is: RobotInfo = ROBOTS[kind]
  is.luck ??= 1
  numbersAt(`robot-${kind}`, {
    health: [is, 'health', 1, 5000, 'whole'],
    damage: [is, 'damage', 0, 500, 'whole'],
    everyS: [is, 'everyS', 0.3, 20],
    v: [is, 'v', 0.1, 8],
    xp: [is, 'xp', 0, 1000, 'whole'],
    share: [is, 'share', 0, 200],
    fromS: [is, 'fromS', 0, 3600, 'whole'],
    dropChance: [is, 'dropChance', 0, 1],
    luck: [is, 'luck', 0, 10],
    ...(is.burst && { burstDamage: [is.burst, 'damage', 0, 500, 'whole'] as const, burstR: [is.burst, 'r', 0.5, 12] as const }),
    ...(is.guard !== undefined && { guard: [is, 'guard', 0, 1] as const }),
    ...Object.fromEntries((is.gives ?? []).filter((g) => !SHARED.includes(g)).flatMap((g) => [[g.effect, [g, 'chance', 0, 1] as const], ...(g.s ? [[`${g.effect}S`, [g, 's', 0, 3600, 'whole'] as const] as const] : [])])),
  })
}

/** What each level after the first adds, as a share of what one of the first has. (`xp` grows as what a player's own level takes: attributes.ts. `v` keeps the quickest of the last slower than a survivor worn out who runs.) */
const EACH_LEVEL = numbers('robotLevels', { health: 0.1, damage: 0.06, v: 0.005, xp: 0.125, dropChance: 0.02, luck: 0.02 }, { health: [0, 2], damage: [0, 2], v: [0, 0.1], xp: [0, 2], dropChance: [0, 1], luck: [0, 1] })
export const ROBOT_LEVEL_MAX = 20
const grown = new Map<string, RobotInfo>()
onNumbers(() => grown.clear())
/** A kind's numbers, at a level: that of the zone it comes from (zones.ts). */
export function robotOf(kind: RobotKind, level = 1): RobotInfo {
  const info: RobotInfo = ROBOTS[kind]
  if (level <= 1) return info
  const key = `${kind}${level}`
  const known = grown.get(key)
  if (known) return known
  const more = (what: keyof typeof EACH_LEVEL, v: number) => v * (1 + EACH_LEVEL[what] * (level - 1))
  const whole = (what: 'health' | 'damage' | 'xp', v: number) => Math.round(more(what, v))
  const is: RobotInfo = {
    ...info,
    health: whole('health', info.health),
    damage: whole('damage', info.damage),
    v: more('v', info.v),
    xp: whole('xp', info.xp),
    dropChance: Math.min(1, more('dropChance', info.dropChance)),
    luck: more('luck', info.luck ?? 1),
    ...(info.burst && { burst: { ...info.burst, damage: whole('damage', info.burst.damage) } }),
  }
  grown.set(key, is)
  return is
}

/** One so many levels under whoever kills it still brings all its experience; each more takes a share of it, down to the least. */
const WORTH = numbers('worth', { evenGap: 3, each: 0.2, least: 0.1, countsFrom: 0.5 }, { evenGap: [0, 20, 'whole'], each: [0, 1], least: [0, 1], countsFrom: [0, 1] })
/** How much of its experience a robot brings a player: the less, the farther they are past it. */
export const shareOf = (playerLevel: number, robotLevel: number) => Math.max(WORTH.least, Math.min(1, 1 - WORTH.each * (playerLevel - robotLevel - WORTH.evenGap)))
/** The experience one brings them, with so much more by what it was killed with: something, always. */
export const xpOf = (kind: RobotKind, level: number, playerLevel: number, moreXp = 0) => Math.max(1, Math.round(robotOf(kind, level).xp * shareOf(playerLevel, level) * (1 + moreXp)))
/** What a blow of its leaves one with. */
export const woundsBy = (kind: RobotKind, rnd: () => number) => (robotOf(kind).gives ?? []).filter((g) => rnd() < g.chance)
/** Whether one worth so much to them counts toward its zone's level (zones.ts). */
export const isCounted = (share: number) => share >= WORTH.countsFrom

/** A weapon found has been used: from so much of its hits left to so much. */
const USED = [0.35, 0.9]
/** Of rounds, so many at once. */
const ROUNDS: [least: number, more: number] = [4, 8]
numbersAt('drops', { least: [USED, 0, 0.01, 1], most: [USED, 1, 0.01, 1], rounds: [ROUNDS, 0, 1, 200, 'whole'], roundsMore: [ROUNDS, 1, 0, 200, 'whole'] })
const manyOf = ([least, more]: Many, rnd: () => number) => least + Math.floor(rnd() * (more + 1))

/** One of these, by how many shares each has. */
export function pick<K extends string>(shares: Partial<Record<K, number>>, rnd: () => number): K {
  const all = Object.entries(shares) as [K, number][]
  let at = rnd() * all.reduce((sum, [, n]) => sum + n, 0)
  for (const [k, n] of all) if ((at -= n) < 0) return k
  return all[0][0]
}

/** What one leaves as it is done for: nothing, or one thing or more. */
export function dropsOf(kind: RobotKind, now: number, rnd: () => number, level = 1): Stack[] {
  const { dropChance, drops, things = [1, 0], parts = [1, 0], luck = 1 } = robotOf(kind, level)
  if (rnd() >= dropChance) return []
  return Array.from({ length: manyOf(things, rnd) }, () => {
    const what = pick(drops, rnd)
    const { is } = gearOf(what)
    const stack = newStack(what, now, is === 'ammo' ? manyOf(ROUNDS, rnd) : what === 'parts' ? manyOf(parts, rnd) : 1, rollQuality(luck, rnd))
    if (stack.left !== undefined && is === 'weapon') stack.left = Math.ceil(stack.left * (USED[0] + rnd() * (USED[1] - USED[0])))
    return stack
  })
}

/** Which comes next, for someone who has lived `s` seconds; `times`: so many times as many of a kind as elsewhere. */
export function nextKind(s: number, night: boolean, rnd: () => number, times: Partial<Record<RobotKind, number>> = {}): RobotKind {
  const shares: Partial<Record<RobotKind, number>> = {}
  for (const k of ROBOT_KINDS) {
    const { share, fromS } = robotOf(k)
    if (s >= fromS) shares[k] = share * (night && k === 'hound' ? 2 : 1) * (times[k] ?? 1)
  }
  return pick(shares, rnd)
}
