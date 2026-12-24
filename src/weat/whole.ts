// A player with all there is a most of at its most (worker/weatGifts.ts, a script alone asks for it): the last level, each
// attribute as high as it goes, nothing that ails them, the best workbench, all of
// the codex, as many coins as are given at once; all they have full and as new, and the best of each sort of gear besides.
// Nothing they had is lost.

import { ATTRIBUTE_KINDS, POINTS_MAX, type Points, xpMost } from './attributes'
import { bestKit } from './bestKit'
import { WEAR_PLACES } from './clothes'
import { CODEX_ENTRIES, meet } from './codex'
import { BENCH_MOST } from './forge'
import { addTo, gearIn, isAlike, newStack, type Pack, type Stack, stackOf } from './gear'
import { chilled, newStore } from './home'
import { rested } from './stamina'
import { healthMost, staminaMost } from './stats'
import type { Player } from './game'

export type Whole = Pick<Player, 'pack' | 'worn' | 'wornLeft' | 'store' | 'coins' | 'effects' | 'powers' | 'health' | 'stamina' | 'xp' | 'points' | 'bench' | 'codex'>

/** As many of it as go in one place (or as there were, if more), new, and a gun loaded. */
function full(s: Stack, now: number): Stack {
  const stack = newStack(s.kind, now, Math.max(s.n, stackOf(s.kind)), s.q, s.affixes)
  const gear = gearIn(stack)
  return gear.is === 'gun' ? { ...stack, loaded: gear.holds } : stack
}

/** Makes them so; false, and nothing changed: there is no room for all of it. */
export function makeAllFull(p: Whole, now: number, coins: number): boolean {
  const fill = (places: Pack) => places.map((s) => s && full(s, now))
  const store = p.store ?? newStore()
  const pack = fill(p.pack)
  const [cupboard, dress] = [fill(store.cupboard), fill(store.dress)]
  const fridge = fill(store.fridge).map((s) => s && chilled(s, now))
  const { stacks, worn } = bestKit(now)
  const isPut = (s: Stack, ...into: Pack[]) => into.some((places) => places.includes(null) && !addTo(places, s, now, places !== pack))
  for (const s of stacks) if (![pack, cupboard, fridge].some((places) => places.some((o) => o && isAlike(o, s))) && !isPut(s, pack, cupboard)) return false
  for (const place of WEAR_PLACES) {
    const had = p.worn[place]
    if (had && had !== worn[place] && !isPut(newStack(had, now), dress, pack, cupboard)) return false
  }
  const codex = [...(p.codex ?? [])]
  meet(codex, CODEX_ENTRIES)
  const points: Points = Object.fromEntries(ATTRIBUTE_KINDS.map((k) => [k, POINTS_MAX]))
  const xp = Math.max(p.xp ?? 0, xpMost())
  Object.assign(p, { pack, store: { cupboard, fridge, dress }, worn, wornLeft: {}, coins: Math.max(p.coins, coins), effects: {}, powers: {}, xp, points, bench: BENCH_MOST, codex })
  // (By the level and the points they have now.)
  p.health = healthMost({ xp, points, effects: {} }).value
  p.stamina = rested(staminaMost({ xp }).value)
  return true
}
