// The kinds of robots, each its own numbers: what horde.ts moves them by, and stage and page show.

import type { EffectKind } from './effectKinds'
import { gearOf, newStack, type GearKind, type Stack } from './gear'
import { type KindOf, numbers, numbersAt, onNumbers, presetFor, presetOf } from './numbers'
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
  /** So many times as many of it by night. */
  byNight?: number
  /** How likely it leaves something, how good that is (`luck`: quality.ts; 1 without it), what, by how many shares each has, and how many things (`things`; one without it): from, and so many more at the most. `parts`: the same of its parts, where those are what it leaves. */
  dropChance: number
  luck?: number
  drops: Shares
  things?: Many
  parts?: Many
}
type Shares = Partial<Record<GearKind, number>>
type Many = [least: number, more: number]

const WOUNDS = presetOf('wounds')
const CUT = { effect: 'bleeding', chance: WOUNDS.bleeding, s: WOUNDS.bleedingS } as const
/** (Rust and filth in the wound.) */
const FILTH = { effect: 'infection', chance: WOUNDS.infection, s: 0 } as const
/** What only a doctor ends. */
const NERVE_DAMAGE = { effect: 'nerveDamage', chance: WOUNDS.nerveDamage, s: 0 } as const
const TRAUMA = { effect: 'trauma', chance: WOUNDS.trauma, s: 0 } as const
/** (Torn open.) */
const GASH = { effect: 'hemorrhage', chance: WOUNDS.hemorrhage, s: 0 } as const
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

/** What of a kind is among its function's numbers. */
const HAS = ['health', 'damage', 'everyS', 'reach', 'v', 'strollV', 'mass', 'xp', 'share', 'fromS', 'dropChance', 'luck'] as const
const own = (kind: KindOf<'drops'>) => {
  const preset: Record<(typeof HAS)[number], number> = presetOf(`robot-${kind}`)
  const { least, more, partsLeast, partsMore, ...drops } = presetFor('drops', kind)
  return {
    ...(Object.fromEntries(HAS.map((what) => [what, preset[what]])) as typeof preset),
    drops: { ...drops } as Shares,
    ...(least !== undefined && { things: [least, more] satisfies Many }),
    ...(partsLeast !== undefined && { parts: [partsLeast, partsMore] satisfies Many }),
  }
}
const [COURIER, CHARGER, SPRAYER, PATROL, DEMOLISHER] = [presetOf('robot-courier'), presetOf('robot-charger'), presetOf('robot-sprayer'), presetOf('robot-patrol'), presetOf('robot-demolisher')]
export const ROBOTS = {
  humanoid: { ...own('humanoid'), h: 1.7, gives: [CUT, FILTH] },
  courier: { ...own('courier'), h: 0.6, gives: [{ effect: 'bleeding', chance: COURIER.bleeding, s: COURIER.bleedingS }, FILTH] },
  hound: { ...own('hound'), byNight: presetOf('robot-hound').byNight, h: 0.95, gives: [CUT, FILTH, GASH] },
  charger: { ...own('charger'), h: 1.65, burst: { r: CHARGER.burstR, damage: CHARGER.burstDamage } },
  sprayer: { ...own('sprayer'), h: 1.6, gives: [{ effect: 'poison', chance: SPRAYER.poison, s: 0 }, NERVE_DAMAGE], sprayR: SPRAYER.sprayR },
  patrol: { ...own('patrol'), h: 1.6, gives: [CUT], callR: PATROL.callR },
  riot: { ...own('riot'), h: 1.75, guard: presetOf('robot-riot').guard, gives: [CUT, NERVE_DAMAGE] },
  sentry: { ...own('sentry'), h: 1.25 },
  demolisher: { ...own('demolisher'), h: 2.1, gives: [{ effect: 'fracture', chance: DEMOLISHER.fracture, s: 0 }, TRAUMA, GASH] },
} satisfies Record<string, RobotInfo>

/** How high over what it stands on the muzzles of a sentry's gun are, and how far out (m). */
export const SENTRY_MUZZLE = { h: 0.8, out: 0.85 } as const

export type RobotKind = keyof typeof ROBOTS
export const ROBOT_KINDS = Object.keys(ROBOTS) as RobotKind[]
for (const kind of ROBOT_KINDS) {
  const is: RobotInfo = ROBOTS[kind]
  numbersAt(`robot-${kind}`, {
    health: [is, 'health', 1, 5000, 'whole'],
    damage: [is, 'damage', 0, 500, 'whole'],
    everyS: [is, 'everyS', 0.3, 20],
    reach: [is, 'reach', 0, 5],
    v: [is, 'v', 0.1, 8],
    strollV: [is, 'strollV', 0, 8],
    mass: [is, 'mass', 0.1, 20],
    xp: [is, 'xp', 0, 1000, 'whole'],
    share: [is, 'share', 0, 200],
    fromS: [is, 'fromS', 0, 3600, 'whole'],
    dropChance: [is, 'dropChance', 0, 1],
    luck: [is, 'luck', 0, 10],
    ...(is.burst && { burstDamage: [is.burst, 'damage', 0, 500, 'whole'] as const, burstR: [is.burst, 'r', 0.5, 12] as const }),
    ...(is.sprayR !== undefined && { sprayR: [is, 'sprayR', 1, 30] as const }),
    ...(is.callR !== undefined && { callR: [is, 'callR', 0, 200] as const }),
    ...(is.byNight !== undefined && { byNight: [is, 'byNight', 0, 20] as const }),
    ...(is.guard !== undefined && { guard: [is, 'guard', 0, 1] as const }),
    ...Object.fromEntries((is.gives ?? []).filter((g) => !SHARED.includes(g)).flatMap((g) => [[g.effect, [g, 'chance', 0, 1] as const], ...(g.s ? [[`${g.effect}S`, [g, 's', 0, 3600, 'whole'] as const] as const] : [])])),
  })
  numbersAt(`drops-${kind}`, {
    ...(is.things && { least: [is.things, 0, 0, 20, 'whole'] as const, more: [is.things, 1, 0, 20, 'whole'] as const }),
    ...(is.parts && { partsLeast: [is.parts, 0, 1, 100, 'whole'] as const, partsMore: [is.parts, 1, 0, 100, 'whole'] as const }),
    ...Object.fromEntries(Object.keys(is.drops).map((what) => [what, [is.drops, what, 0, 100] as const])),
  })
}

/** What each level after the first adds, as a share of what one of the first has. (`xp` grows as what a player's own level takes: attributes.ts. `v` keeps the quickest of the last slower than a survivor worn out who runs.) */
const EACH_LEVEL = numbers('robotLevels', { health: [0, 2], damage: [0, 2], v: [0, 0.1], xp: [0, 2], dropChance: [0, 1], luck: [0, 1] })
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
const WORTH = numbers('worth', { evenGap: [0, 20, 'whole'], each: [0, 1], least: [0, 1], countsFrom: [0, 1] })
/** How much of its experience a robot brings a player: the less, the farther they are past it. (Past the last of the robots' levels a player is no farther: theirs end sooner.) */
export const shareOf = (playerLevel: number, robotLevel: number) => Math.max(WORTH.least, Math.min(1, 1 - WORTH.each * (Math.min(playerLevel, ROBOT_LEVEL_MAX) - robotLevel - WORTH.evenGap)))
/** The experience one brings them, with so much more by what it was killed with: something, always. */
export const xpOf = (kind: RobotKind, level: number, playerLevel: number, moreXp = 0) => Math.max(1, Math.round(robotOf(kind, level).xp * shareOf(playerLevel, level) * (1 + moreXp)))
/** What a blow of its leaves one with. */
export const woundsBy = (kind: RobotKind, rnd: () => number) => (robotOf(kind).gives ?? []).filter((g) => rnd() < g.chance)
/** Whether one worth so much to them counts toward its zone's level (zones.ts). */
export const isCounted = (share: number) => share >= WORTH.countsFrom

const DROPS = presetOf('drops')
/** A weapon found has been used: from so much of its hits left to so much. */
const USED = [DROPS.least, DROPS.most]
/** Of rounds, so many at once. */
const ROUNDS: [least: number, more: number] = [DROPS.rounds, DROPS.roundsMore]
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
    const { share, fromS, byNight = 1 } = robotOf(k)
    if (s >= fromS) shares[k] = share * (night ? byNight : 1) * (times[k] ?? 1)
  }
  return pick(shares, rnd)
}
