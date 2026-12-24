// What the dev panel arms a player with: of each sort of thing the best there is, at the best quality, a weapon with
// every part it may have, each of the best quality too, and a gun with something to aim by. What is best is reckoned
// from the numbers (guns.ts, gear.ts, clothes.ts), as they are edited: no thing is named here.

import { affixAt, affixCategory, affixesMost, affixQuality, STRIKES, type Affix } from './affixes'
import { CLOTHES, type Clothing, isClothing, type Worn, WEAR_PLACES } from './clothes'
import { addTo, GEAR_KINDS, gearIn, gearOf, type GearKind, isAlike, LOAD, newStack, type Pack, PACK_SLOTS, type Stack, stackOf } from './gear'
import { TO_COOK } from './groceries'
import { type AmmoKind, type Gun, mostOf } from './guns'
import type { Quality } from './quality'
import { type Armed, openTo } from './weaponAffixes'

const BEST: Quality = 4
/** How many of a thing the dev panel fills up to, where as many go in one place (`stackOf`). */
export const FILL_N = 99

/** What a long gun is, by what it fires; a short one is a handgun, whatever it fires. */
const LONG_GUNS: Record<AmmoKind, 'submachineGun' | 'shotgun' | 'rifle' | 'marksmanRifle' | 'sniperRifle'> = {
  pistolRounds: 'submachineGun',
  heavyPistolRounds: 'submachineGun',
  magnumRounds: 'submachineGun',
  shells: 'shotgun',
  rimfireRounds: 'rifle',
  carbineRounds: 'rifle',
  shortRifleRounds: 'rifle',
  blackoutRounds: 'rifle',
  rifleRounds: 'marksmanRifle',
  longRifleRounds: 'marksmanRifle',
  springfieldRounds: 'marksmanRifle',
  sniperRounds: 'sniperRifle',
  heavyRounds: 'sniperRifle',
}
export const gunSort = (g: Gun) => (g.isLong ? LONG_GUNS[g.ammo] : 'handgun')

/** How good a weapon is: the harm it does a second, filling it told in, and critical blows; a gun's the more the farther and the straighter it shoots, another's the farther it reaches and the more it strikes at once. */
export function powerOf(g: Armed) {
  const harm = g.damage * (1 + (g.critical ?? 0) * (STRIKES.critical - 1))
  return g.is === 'gun' ? ((harm * g.pellets * g.holds) / (g.holds * g.everyS + g.reloadS)) * (mostOf(g) / g.spreadDeg) : (harm / g.everyS) * g.reach * g.most
}
const most = <T>(all: readonly T[], of: (one: T) => number) => all.reduce((a, b) => (of(b) > of(a) ? b : a))

/** A weapon with as many parts as it may have, one after another the one that makes it the best; a gun's first is what it is aimed by, a scope if it takes one. */
export function fullyFitted(kind: GearKind, now: number): Stack {
  const gear = gearOf(kind) as Armed
  const affixes: Affix[] = []
  while (affixes.length < affixesMost(gear.is, BEST)) {
    let open = openTo(kind, gear, BEST, affixes).map((id) => affixAt(id, BEST)).filter((a) => affixQuality(a) === BEST)
    if (gear.is === 'gun' && !affixes.length) open = open.filter((a) => affixCategory(a.id) === 'sight')
    if (!open.length) break
    affixes.push(open.find((a) => a.id === 'scope') ?? most(open, (a) => powerOf(gearIn({ kind, q: BEST, affixes: [...affixes, a] }) as Armed)))
  }
  const stack = newStack(kind, now, 1, BEST, affixes)
  const fitted = gearIn(stack)
  return fitted.is === 'gun' ? { ...stack, loaded: fitted.holds } : stack
}

const clothingWorth = (c: Clothing) => c.guard + c.cover + c.pace + c.carryKg / LOAD.lightKg

/** The best of each sort: one gun of each, full, with what it fires; one weapon; every medicine, which each does what no other does; one thing to eat and one to drink; parts. And what to wear, in each place. */
export function bestKit(now: number): { stacks: Stack[]; worn: Worn } {
  const kinds = (is: ReturnType<typeof gearOf>['is']) => GEAR_KINDS.filter((k) => gearOf(k).is === is)
  const strongest = (all: readonly GearKind[]) => most(all.map((k) => fullyFitted(k, now)), (s) => powerOf(gearIn(s) as Armed))
  const sorts = Map.groupBy(kinds('gun'), (k) => gunSort(gearOf(k) as Gun))
  const guns = [...sorts.values()].map(strongest)
  const full = (k: GearKind) => newStack(k, now, Math.min(FILL_N, stackOf(k)), BEST)
  const foods = Map.groupBy(kinds('food').filter((k) => !Object.hasOwn(TO_COOK, k)), (k) => 'isDrink' in gearOf(k))
  const nourishing = (k: GearKind) => { const f = gearOf(k); return f.is === 'food' ? f.health + f.stamina : 0 }
  return {
    stacks: [
      ...guns,
      strongest(kinds('weapon')),
      ...kinds('medicine').map(full),
      ...[...foods.values()].map((all) => full(most(all, nourishing))),
      ...[...new Set(guns.map((s) => (gearOf(s.kind) as Gun).ammo))].map(full),
      full('parts'),
    ],
    worn: Object.fromEntries(WEAR_PLACES.map((place) => [place, most(kinds('clothing').filter(isClothing).filter((k) => CLOTHES[k].place === place), (k) => clothingWorth(CLOTHES[k]))])),
  }
}

/** A pack with all of these in it, before what it had: of that, a thing like one of them makes way for it (which is then no fewer than it was), and so does any plain weapon with nothing on it. `left`: what there is no room for. */
export function packWith(stacks: readonly Stack[], had: readonly (Stack | null)[]): { pack: Pack; left: Stack[] } {
  const others = had.filter((s): s is Stack => !!s && !(['weapon', 'gun'].includes(gearOf(s.kind).is) && !s.q && !s.affixes?.length))
  const filled = stacks.map((s) => {
    const at = others.findIndex((o) => isAlike(o, s))
    return at < 0 ? s : { ...s, n: Math.max(s.n, others.splice(at, 1)[0].n) }
  })
  const pack: Pack = Array<null>(PACK_SLOTS).fill(null)
  for (const s of filled) addTo(pack, s)
  const left = others.flatMap((s) => { const n = addTo(pack, s); return n ? [{ ...s, n }] : [] })
  return { pack, left }
}
