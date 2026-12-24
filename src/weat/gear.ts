// What a survivor carries: weapons, food and medicine, each with its own numbers (its name: src/i18n, weat/names.ts), and the pack they are carried in. The
// page and the server go by the same. Shelf lives are the real ones (USDA FoodKeeper), in days, in a room and in a
// fridge: the world's days are the earth's own.

import { type Affix, withAffixes } from './affixes'
import { CLOTHES, type Clothing } from './clothes'
import { DISHES } from './dishes'
import type { EffectKind, Powers } from './effectKinds'
import { food, GROCERIES, remedyOf, TO_COOK } from './groceries'
import { AMMO, GUNS, type Ammo, type Gun } from './guns'
import { type At, type KindOf, numbers, numbersAt, onNumbers, presetFor, presetOf } from './numbers'
import { graded, QUALITIES, type Quality } from './quality'

/** `damage`: to health, of 100. `reach` (m, from the middle of whoever swings it to the skin of whom it strikes) and `arcDeg`: what a swing covers. `hands`: how many hold it as it is swung. `everyS`: from one swing to the next. `hits`: how many it lasts. `push`: how far it throws one back (m). `most`: how many it strikes at once: a long one sweeps through all it can, a short one strikes one. `leap`: so much more it does struck with coming down from a jump (a share), a long or heavy one the most. By its affixes (affixes.ts): `critical`, how often it does twice the harm; `rending` and `stunning`, how often it leaves a robot bleeding, or standing; `moreXp`, so much more experience a kill with it brings; `easy`, so much less it takes to swing, or more where it is less than none (shares). */
export type Weapon = { is: 'weapon'; damage: number; reach: number; hands: 1 | 2; arcDeg: number; everyS: number; hits: number; kg: number; push: number; most: number; isSharp: boolean; leap: number; critical?: number; moreXp?: number; rending?: number; stunning?: number; easy?: number }
/** `gives`: an effect, for so long (s), and `powers`, how strong, of one that may be more or less so. `cures`: those it ends. `takesS`: how long it takes to eat, drink or put on (s). */
type Remedy = { kg: number; health: number; stamina: number; takesS: number; gives?: Partial<Record<EffectKind, number>>; powers?: Powers; cures?: readonly EffectKind[] }
export type Food = Remedy & { is: 'food'; roomDays: number; fridgeDays: number; /** Drunk, not chewed. */ isDrink?: true }
/** `isSwallowed`: taken by mouth, not put on. */
export type Medicine = Remedy & { is: 'medicine'; isSwallowed?: boolean }
/** What weapons are made better with: taken out of others at the workbench, as good as those were. Or (`isSupply`) what the alliance's engineers ask for (alliance.ts): one is as good as another, and no shop has or takes any. */
export type Material = { is: 'material'; kg: number; isSupply?: true }
export type Gear = Weapon | Gun | Ammo | Food | Medicine | Clothing | Material

/**
 * How far a blow goes (m), one rule for every weapon and for bare fists. `ARM`: from the middle of the body to the hand, as
 * it is drawn swinging (motion.ts): with both hands to it the whole trunk goes into the blow, and the hand farther out.
 * `STEP`: the half step gone in with it. And then all of the weapon that is out past the hand.
 */
const ARM = { 1: 0.62, 2: 0.72 } as const
const STEP = 0.3
export const reachOf = (hands: 1 | 2, past: number) => Math.round((ARM[hands] + STEP + past) * 20) / 20

/** `held`: by how many hands, and how much of it is out past the hand that leads (m): its real length, which its model has too (gearModel.ts; the smallest are a little larger there, and count as they are seen). */
const weapon = <K extends string>(kind: `weapon-${K}` extends Parameters<typeof presetOf>[0] ? K : never, [hands, past]: readonly [hands: 1 | 2, past: number], isSharp = false): Weapon => ({ is: 'weapon', reach: reachOf(hands, past), hands, isSharp, ...presetOf(`weapon-${kind}` as 'weapon-knife') })
const medicine = (kind: KindOf<'medicine'>, more: Partial<Medicine> = {}): Medicine => ({ is: 'medicine', ...remedyOf(presetFor('medicine', kind)), ...more })
const material = (kind: KindOf<'material'>, isSupply?: true): Material => ({ is: 'material', kg: 0, ...presetFor('material', kind), ...(isSupply && { isSupply }) })

export const GEAR = {
  knife: weapon('knife', [1, 0.32], true),
  kitchenKnife: weapon('kitchenKnife', [1, 0.37], true),
  fryingPan: weapon('fryingPan', [1, 0.44]),
  baton: weapon('baton', [1, 0.49]),
  stunBaton: weapon('stunBaton', [1, 0.4]),
  wrench: weapon('wrench', [1, 0.41]),
  bat: weapon('bat', [2, 0.73]),
  crowbar: weapon('crowbar', [2, 0.72]),
  golfClub: weapon('golfClub', [2, 0.96]),
  shovel: weapon('shovel', [2, 1.22]),
  machete: weapon('machete', [1, 0.54], true),
  katana: weapon('katana', [2, 0.91], true),
  fireAxe: weapon('fireAxe', [2, 0.74], true),
  sledgehammer: weapon('sledgehammer', [2, 0.74]),
  ram: weapon('ram', [2, 0.5]),

  water: food('water', { isDrink: true, cures: ['poison'] }),
  soda: food('soda', { isDrink: true }),
  sportsDrink: food('sportsDrink', { isDrink: true, cures: ['poison'] }),
  energyBar: food('energyBar'),
  chips: food('chips'),
  jerky: food('jerky'),
  cannedBeans: food('cannedBeans'),
  bread: food('bread'),
  apple: food('apple', { cures: ['poison'] }),
  sandwich: food('sandwich'),

  bandage: medicine('bandage', { cures: ['bleeding'] }),
  firstAidKit: medicine('firstAidKit', { cures: ['bleeding', 'hemorrhage', 'poison'] }),
  painkiller: medicine('painkiller', { isSwallowed: true }),
  splint: medicine('splint', { cures: ['fracture'] }),
  antibiotics: medicine('antibiotics', { isSwallowed: true, cures: ['infection'] }),

  ...GROCERIES,
  ...DISHES,
  ...CLOTHES,
  ...GUNS,
  ...AMMO,

  parts: material('parts'),
  cable: material('cable', true),
  battery: material('battery', true),
  circuitBoard: material('circuitBoard', true),
  gpu: material('gpu', true),
} satisfies Record<string, Gear>

export type GearKind = keyof typeof GEAR
export const gearOf = (kind: GearKind): Gear => GEAR[kind]
export const isGear = (kind: unknown): kind is GearKind => typeof kind === 'string' && Object.hasOwn(GEAR, kind)
export const GEAR_KINDS = Object.keys(GEAR) as GearKind[]
/** The weapons one swings. (The guns' numbers are edited by themselves: gunEdits.ts.) */
export const WEAPON_KINDS = GEAR_KINDS.filter((k) => GEAR[k].is === 'weapon')
for (const kind of WEAPON_KINDS) {
  const is: Gear = GEAR[kind]
  numbersAt(`weapon-${kind}`, { damage: [is, 'damage', 0, 1000], everyS: [is, 'everyS', 0.15, 10], arcDeg: [is, 'arcDeg', 10, 360], most: [is, 'most', 1, 20, 'whole'], push: [is, 'push', 0, 20], kg: [is, 'kg', 0.01, 100], hits: [is, 'hits', 1, 100_000, 'whole'], leap: [is, 'leap', 0, 10] })
}
{
  const KG = [0.001, 100] as const
  const SHARE = [0, 1] as const
  for (const kind of GEAR_KINDS) {
    const is: Gear = GEAR[kind]
    if (is.is === 'food' || is.is === 'medicine') {
      const { gives = {} } = is
      numbersAt(`${is.is}-${kind}`, {
        health: [is, 'health', 0, 100],
        stamina: [is, 'stamina', 0, 100],
        takesS: [is, 'takesS', 0.1, 60],
        ...(is.is === 'food' && { roomDays: [is, 'roomDays', 0.01, 10_000] as const, fridgeDays: [is, 'fridgeDays', 0.01, 10_000] as const }),
        kg: [is, 'kg', ...KG],
        // (One that lasts until it is cured is given for no time.)
        ...Object.fromEntries(Object.entries(gives).flatMap(([effect, s]) => (s ? [[effect, [gives, effect, 1, 3600, 'whole'] satisfies At]] : []))),
      })
    } else if (is.is === 'clothing')
      numbersAt(`clothes-${kind}`, { guard: [is, 'guard', ...SHARE], cover: [is, 'cover', ...SHARE], pace: [is, 'pace', -0.5, 0.5], carryKg: [is, 'carryKg', 0, 100], kg: [is, 'kg', ...KG], ...(is.lasts && { lasts: [is, 'lasts', 1, 100_000, 'whole'] as const }) })
    else if (is.is === 'ammo') numbersAt(`ammo-${kind}`, { kg: [is, 'kg', ...KG], box: [is, 'box', 1, 999, 'whole'] })
    else if (is.is === 'material') numbersAt(`material-${kind}`, { kg: [is, 'kg', ...KG] })
  }
}
/** Weapons, guns, food and parts are of one quality or another (quality.ts); water is water. */
export const isSupply = (gear: Gear) => gear.is === 'material' && !!gear.isSupply
export const isGraded = (kind: GearKind) => ['weapon', 'gun', 'food', 'material'].includes(gearOf(kind).is) && kind !== 'water' && !isSupply(gearOf(kind))
const gradedAll = new Map<string, Gear>()
let affixedAll = new WeakMap<readonly Affix[], Gear>()
/** What a thing is of itself has been edited (gunEdits.ts): what it comes to is made anew. */
export function forgetGear() {
  gradedAll.clear()
  affixedAll = new WeakMap()
}
onNumbers(forgetGear)
/** Some of a thing as it is, by its quality and its affixes: all it does. */
export function gearIn({ kind, q, affixes }: Pick<Stack, 'kind' | 'q' | 'affixes'>): Gear {
  if (!affixes?.length) return gradedIn(kind, q)
  if (!affixedAll.has(affixes)) affixedAll.set(affixes, withAffixes(gradedIn(kind, q), affixes))
  return affixedAll.get(affixes)!
}
function gradedIn(kind: GearKind, q: Quality = 0): Gear {
  if (!q || !QUALITIES.includes(q)) return gearOf(kind)
  const key = `${kind}/${q}`
  if (!gradedAll.has(key)) gradedAll.set(key, graded(gearOf(kind), q))
  return gradedAll.get(key)!
}
/** While one eats, drinks or puts something on, one does not run, and walks only so fast. */
export const CONSUMING = numbers('consuming', { pace: [0.05, 1] })
/** How much a thing stands before it is broken: strikes, shots, or harm; none: it never is. */
export const lastsOf = (gear: Gear) => (gear.is === 'weapon' || gear.is === 'gun' ? (gear.hits < Infinity ? gear.hits : undefined) : gear.is === 'clothing' ? gear.lasts : undefined)
export const isRemedy = (gear: Gear): gear is Food | Medicine => gear.is === 'food' || gear.is === 'medicine'
/** It goes to the mouth. */
export const isSwallowed = (gear: Food | Medicine) => gear.is === 'food' || !!gear.isSwallowed

/** What cuts, and sounds of it. (An axe is sharp too, but it chops: it is heard as what is heavy is.) */
const BLADES: readonly GearKind[] = ['knife', 'kitchenKnife', 'machete', 'katana']
export const isBlade = (kind: GearKind | null) => !!kind && BLADES.includes(kind)
/** With nothing in hand, or no weapon. */
export const FISTS: Weapon = { is: 'weapon', reach: reachOf(1, 0.06), hands: 1, hits: Infinity, kg: 0, isSharp: false, ...presetOf('fists') }
numbersAt('fists', { damage: [FISTS, 'damage', 0, 1000], everyS: [FISTS, 'everyS', 0.15, 10], arcDeg: [FISTS, 'arcDeg', 10, 360], most: [FISTS, 'most', 1, 20, 'whole'], push: [FISTS, 'push', 0, 20], leap: [FISTS, 'leap', 0, 10] })
/** Whoever holds this strikes with their fists: it is no weapon, and no gun. */
export const isFists = (kind: GearKind | null) => !kind || !['weapon', 'gun'].includes(gearOf(kind).is)

/** All that is used up goes together, so many in one place; the dev panel fills up to as many. */
export const STACKS = numbers('stacks', { n: [1, 999, 'whole'] })
/** How many of it go in one place: weapons, guns and clothes, each worn in its own way, lie one by one. */
export const stackOf = (kind: GearKind) => (['weapon', 'gun', 'clothing'].includes(gearOf(kind).is) ? 1 : STACKS.n)

/** Some of one thing: a weapon with how many hits it has left (none told: it is never worn), a gun with how many shots and how many rounds in it; armour with how much harm it still stands; food with when it goes bad (ms, as Date.now). `q`: its quality; none: the plainest. `affixes`: what it has besides (affixes.ts), never changed in place. */
export type Stack = { kind: GearKind; n: number; q?: Quality; affixes?: readonly Affix[]; left?: number; loaded?: number; until?: number }
export type Pack = (Stack | null)[]
/** The first nine are at hand, on the keys 1 to 9. */
export const PACK_SLOTS = 27
export const HAND_SLOTS = 9
/** In hand: none of them, all put away. */
export const NO_SLOT = -1
export const DAY_MS = 86_400_000

export const newStack = (kind: GearKind, now: number, n = 1, quality: Quality = 0, affixes: readonly Affix[] = []): Stack => {
  const what = { kind, ...(quality && isGraded(kind) && { q: quality }), ...(affixes.length && { affixes }) }
  const gear = gearIn(what)
  if (gear.is === 'weapon' || gear.is === 'gun') return { ...what, n: 1, ...(gear.hits < Infinity && { left: gear.hits }), ...(gear.is === 'gun' && { loaded: 0 }) }
  if (gear.is === 'clothing') return { ...what, n, ...(gear.lasts && { left: gear.lasts }) }
  return gear.is === 'food' ? { ...what, n, until: now + gear.roomDays * DAY_MS } : { ...what, n }
}
/** A weapon with these affixes in place of its own, and as worn as it was: the same share left of what it lasts. */
export function withThese(s: Stack, affixes: readonly Affix[], lasted = (gearIn(s) as Weapon | Gun).hits): Stack {
  const { hits } = gearIn({ ...s, affixes }) as Weapon | Gun
  return { ...s, affixes, ...(s.left !== undefined && { left: Math.max(1, Math.min(hits, Math.round((s.left / lasted) * hits))) }) }
}
/** What a survivor begins with. */
export const newPack = (now: number): Pack => [newStack('knife', now), ...Array<null>(PACK_SLOTS - 1).fill(null)]

export const isSpoiled = (s: Stack, now: number) => s.until !== undefined && now > s.until

/** Whether two go in one place: of one kind, and as good as each other in all they do. */
type Like = Pick<Stack, 'kind' | 'q' | 'affixes'>
export const isAlike = (a: Like, b: Like) => a.kind === b.kind && (a.q ?? 0) === (b.q ?? 0) && affixKey(a) === affixKey(b)
export const affixKey = ({ affixes = [] }: Like) => affixes.map(({ id, by }) => `${id} ${by}`).join()
/** How many of a kind, of that quality, there is room for. */
export const roomFor = (pack: Pack, kind: GearKind, q: Quality = 0) => pack.reduce((n, s) => n + (!s ? stackOf(kind) : isAlike(s, { kind, q }) ? Math.max(0, stackOf(kind) - s.n) : 0), 0)

/** What one wants at hand: weapons, medicine, and what is eaten or drunk as it is. */
const isForHand = (kind: GearKind) => ['weapon', 'gun', 'medicine', 'food'].includes(gearOf(kind).is) && !Object.hasOwn(TO_COOK, kind)
/** The empty place of a pack a thing goes to by itself: at hand what one wants there, all else behind, while there is room; -1: none. */
export function placeFor(pack: Pack, kind: GearKind) {
  const behind = isForHand(kind) ? -1 : pack.indexOf(null, HAND_SLOTS)
  return behind < 0 ? pack.indexOf(null) : behind
}
/** Puts it in, on others like it first, then in an empty place (`placeFor`; in a store, which is no pack, the first); how many of it there was no room for. `now`: with it, what is good goes on nothing spoiled. */
export function addTo(pack: Pack, stack: Stack, now?: number, isStore = false): number {
  const most = stackOf(stack.kind)
  let { n } = stack
  if (most > 1)
    for (const s of pack) {
      if (!s || !isAlike(s, stack) || s.n >= most || !n) continue
      if (now !== undefined && isSpoiled(s, now) !== isSpoiled(stack, now)) continue
      const more = Math.min(n, most - s.n)
      s.n += more
      n -= more
      // (Together, they are as old as the oldest.)
      if (stack.until !== undefined) s.until = Math.min(s.until ?? Infinity, stack.until)
    }
  while (n > 0) {
    const at = isStore ? pack.indexOf(null) : placeFor(pack, stack.kind)
    if (at < 0) return n
    pack[at] = { ...stack, n: Math.min(n, most) }
    n -= pack[at].n
  }
  return 0
}
/** From one place to another: onto others like it, as many as go; or the two change places. */
export function move(pack: Pack, from: number, to: number) {
  const [a, b] = [pack[from], pack[to]]
  if (!a || from === to) return
  const most = stackOf(a.kind)
  if (b && isAlike(a, b) && b.n < most) {
    const n = Math.min(a.n, most - b.n)
    b.n += n
    a.n -= n
    if (a.until !== undefined) b.until = Math.min(b.until ?? Infinity, a.until)
    if (!a.n) pack[from] = null
    return
  }
  pack[from] = b
  pack[to] = a
}
/** The moves, one after another, by which several things picked go together to where one of them (`from`) is let go of: that one goes there, and the others, in their order, to the empty places after it, or else to those before it; what finds none stays. */
export function movesTogether(pack: Pack, picked: readonly number[], from: number, to: number): { from: number; to: number }[] {
  const after = structuredClone(pack)
  const moves: { from: number; to: number }[] = []
  const go = (from: number, to: number) => (move(after, from, to), moves.push({ from, to }))
  go(from, to)
  let last = to
  for (const at of picked.filter((i) => i !== from).sort((a, b) => a - b)) {
    let next = after.findIndex((s, i) => !s && i > last)
    if (next < 0) next = after.findLastIndex((s, i) => !s && i < to)
    if (next < 0) break
    go(at, next)
    last = Math.max(last, next)
  }
  return moves
}
/** One of it gone. */
export function takeOne(pack: Pack, at: number) {
  const s = pack[at]
  if (s && --s.n < 1) pack[at] = null
}

/** What one place of the pack weighs, a gun with the rounds that are in it. */
export function stackKg(s: Stack) {
  const gear = gearIn(s)
  return gear.kg * s.n + (gear.is === 'gun' ? AMMO[gear.ammo].kg * (s.loaded ?? 0) : 0)
}
export const kgOf = (pack: Pack) => pack.reduce((kg, s) => kg + (s ? stackKg(s) : 0), 0)
/** So much is carried with ease, of oneself (kg). What one carries slows one from the first of it on: `slows` of one's pace at as much as goes with ease, and more by `power`; `heavyTimes` as much as that is all too much (stats.ts). */
export const LOAD = numbers('load', { lightKg: [1, 60], slows: [0, 1], power: [0.5, 4], heavyTimes: [1.1, 6] })

/** How many of a kind are in the pack. */
export const countOf = (pack: Pack, kind: GearKind) => pack.reduce((n, s) => n + (s?.kind === kind ? s.n : 0), 0)
/** The gun in a place of the pack, or null. */
export const gunAt = (pack: Pack, at: number): Gun | null => {
  const gear = pack[at] && gearIn(pack[at])
  return gear?.is === 'gun' ? gear : null
}
/** The gun in a place of the pack filled from the rest of it, as far as it goes. */
export function load(pack: Pack, at: number) {
  const g = gunAt(pack, at)
  if (!g) return
  for (let i = 0; i < pack.length; i++)
    while (pack[i]?.kind === g.ammo && pack[at]!.loaded! < g.holds) {
      pack[at]!.loaded!++
      takeOne(pack, i)
    }
}

/** What a swing takes of one's stamina: so much, and so much more for each kilogram. Tired out, one is `tiredTimes` as slow to swing again, and strikes with so much of a weapon's force (`tiredForce`). Struck with coming down from a jump, it takes `leapCost` times as much; and whoever strikes nothing neither strikes nor walks for `leapStaggerS`. */
export const SWING = numbers(
  'swing',
  { least: [0, 5], eachKg: [0, 5], tiredTimes: [1, 5], tiredForce: [0.05, 1], leapCost: [0, 20], leapStaggerS: [0, 5] },
)
export const swingCost = (w: Weapon) => (SWING.least + w.kg * SWING.eachKg) * (1 - (w.easy ?? 0))

/** The weapon in a place of the pack; anything else there is in the way of no one's fists. */
export const weaponAt = (pack: Pack, at: number): Weapon => {
  const gear = pack[at] && gearIn(pack[at])
  return gear?.is === 'weapon' ? gear : FISTS
}

/** Food gone bad gives so much less, and may poison one. */
export const SPOILED = numbers('spoiled', { gives: [0, 1], chance: [0, 1] })
