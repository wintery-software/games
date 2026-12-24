// What is done at home, on the server (rooms/home.ts): the stores filled and emptied, food cooked, and the bed slept in. (The workbench: forge.ts.)

import { rollFoodAffixes, type Affix } from '../affixes'
import type { Player } from '../game'
import { addTo, isSpoiled, move as moveIn, newStack, type GearKind, type Pack, type Stack } from '../gear'
import { chilled, isKeptIn, newStore, warmed, type CookShows, type StoreKind, type StoreShows } from '../home'
import { rollQuality, type Quality } from '../quality'
import { INGREDIENTS, RECIPES } from '../recipes'
import type { Act } from '../roomActs'
import { forge } from './forge'
import { planOf } from '../rooms/all'
import { isRested, strain } from '../stamina'

/** What cooking takes of one's stamina. */
const COOK_COST = 0.6
/** How good a dish of the plainest things may be (quality.ts); and so much more for each step up of what goes in it, taken together. */
const COOK_LUCK = 2
const COOK_LUCK_MORE = 0.5

/** What each store takes nothing but, and that there is none of it, in the words of a refusal. */
const ONLY = { cupboard: 'weat.no.onlyFood', fridge: 'weat.no.onlyFood', dress: 'weat.no.onlyClothes' } as const
const NONE = { cupboard: 'weat.no.noFood', fridge: 'weat.no.noFood', dress: 'weat.no.noClothes' } as const

const storeOf = (p: Player) => (p.store ??= newStore())

/** A whole stack from one place to another, as much of it as fits, into the empty place `goal` if it is one; `as`: what becomes of it on the way; `isStore`: it goes into a store, not the pack. Whether any did. */
function carryOver(from: Pack, at: number, to: Pack, now: number, as: (s: Stack, now: number) => Stack, isStore: boolean, goal?: unknown) {
  const s = from[at]!
  if (Number.isInteger(goal) && to[goal as number] === null) {
    to[goal as number] = as(s, now)
    from[at] = null
    return true
  }
  const left = addTo(to, as(s, now), now, isStore)
  if (left === s.n) return false
  from[at] = left ? { ...s, n: left } : null
  return true
}

const store = (kind: StoreKind): Act => (p, { put, putAll, take, move, to }, host) => {
  // (A changing room keeps nothing: there one only looks at what one wears.)
  if (!planOf(host.place.id)?.isPrivate) return host.show({ slots: [] } satisfies StoreShows)
  const slots = storeOf(p)[kind]
  const full = () => host.no('weat.no.storeFull', { store: [host.fixture.name!] })
  const isCold = kind === 'fridge'
  const as = (s: Stack) => s
  const isIn = (pack: Pack, at: unknown): at is number => Number.isInteger(at) && !!pack[at as number]
  if (isIn(p.pack, put)) {
    if (!isKeptIn(kind, p.pack[put]!.kind)) host.no(ONLY[kind], { store: [host.fixture.name!] })
    else if (carryOver(p.pack, put, slots, host.now, isCold ? chilled : as, true, to)) host.packNew()
    else full()
  } else if (putAll === true) {
    const all = p.pack.flatMap((s, i) => (s && isKeptIn(kind, s.kind) ? [i] : []))
    if (all.filter((i) => carryOver(p.pack, i, slots, host.now, isCold ? chilled : as, true)).length) host.packNew()
    if (!all.length) host.no(NONE[kind])
    else if (all.some((i) => p.pack[i])) full()
  } else if (isIn(slots, take)) {
    if (carryOver(slots, take, p.pack, host.now, isCold ? warmed : as, false, to)) host.packNew()
    else host.no('weat.no.packFull')
  } else if (isIn(slots, move) && Number.isInteger(to) && slots[to as number] !== undefined) {
    moveIn(slots, move, to as number)
    host.packNew()
  }
  host.show({ slots } satisfies StoreShows)
}

/** So much of each taken out of `packs`, what is soonest to spoil first, and nothing spoiled; how good they were, taken together; null: there was not enough. */
function takeAll(packs: Pack[], needs: Partial<Record<GearKind, number>>, now: number): number | null {
  let [all, good] = [0, 0]
  for (const [kind, n] of Object.entries(needs)) {
    let left = n
    const fit = packs.flatMap((pack) => pack.flatMap((s, at) => (s?.kind === kind && !isSpoiled(s, now) ? [{ pack, at, s }] : [])))
    for (const { pack, at, s } of fit.sort((a, b) => (a.s.until ?? Infinity) - (b.s.until ?? Infinity))) {
      const used = Math.min(left, s.n)
      left -= used
      all += used
      good += used * (s.q ?? 0)
      pack[at] = s.n > used ? { ...s, n: s.n - used } : null
    }
    if (left) return null
  }
  return good / all
}

const cook: Act = (p, { make }, host) => {
  const all = () => [p.pack, storeOf(p).cupboard, storeOf(p).fridge]
  const show = (made?: GearKind, q?: Quality, affixes?: readonly Affix[]) => {
    const has: CookShows['has'] = {}
    for (const s of all().flat()) if (s && INGREDIENTS.has(s.kind) && !isSpoiled(s, host.now)) has[s.kind] = (has[s.kind] ?? 0) + s.n
    host.show({ has, made, q, affixes } satisfies CookShows)
  }
  const recipe = RECIPES.find((r) => r.id === make)
  if (!recipe) return show()
  // On copies, to be theirs only once all of it is done.
  const [pack, cupboard, fridge] = all().map((slots) => slots.map((s) => s && { ...s }))
  const good = takeAll([pack, cupboard, fridge], recipe.needs, host.now)
  if (good === null) return host.no('weat.no.ingredients'), show()
  const quality = rollQuality(COOK_LUCK + COOK_LUCK_MORE * good, host.rnd)
  const affixes = rollFoodAffixes(recipe.main, quality, host.rnd)
  if (addTo(pack, newStack(recipe.makes, host.now, recipe.n, quality, affixes), host.now)) host.no('weat.no.packFull')
  else {
    p.pack = pack
    p.store = { ...storeOf(p), cupboard, fridge }
    strain(p.stamina, COOK_COST)
    host.tellStamina()
    host.packNew()
    return show(recipe.makes, quality, affixes)
  }
  show()
}

const sleep: Act = (p, _ask, host) => {
  if (isRested(p.stamina)) return host.no('weat.no.rested')
  host.rest('sleep')
}
const sit: Act = (_p, _ask, host) => host.rest('sit')

export const HOME_ACTS: Record<string, Act> = { cupboard: store('cupboard'), fridge: store('fridge'), dress: store('dress'), cook, forge, sleep, sit }
