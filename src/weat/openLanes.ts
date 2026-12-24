// The lanes that cars still drive (traffic.ts): those of the streets (lanes.json) that no wall shuts (cordonLand.ts),
// and that lead on to one that none does. Of one that comes in through the wall what is within is driven.

import { isWithinCordon } from './cordon'
import { CROSSINGS } from './cordonLand'
import LANES from './lanes.json'
import type { Lane } from './traffic'

const ALL = LANES as Lane[]
/** What comes in through the wall is driven from so far within it on, if so much of it is left (m). */
const FROM_IN = 24
const LEFT_LEAST = 20

/** What there is of a lane from so far within the wall on, to its end; null: too little. */
function restOf(at: number[]): number[] | null {
  const rest: number[] = []
  let long = 0
  for (let i = at.length - 2; i >= 0; i -= 2) {
    const [bx, bz] = rest.length ? rest : at.slice(i)
    const far = Math.hypot(at[i] - bx, at[i + 1] - bz)
    for (let s = Math.min(1, far); ; s = Math.min(s + 1, far)) {
      const [x, z] = far ? [bx + ((at[i] - bx) * s) / far, bz + ((at[i + 1] - bz) * s) / far] : [bx, bz]
      if (!isWithinCordon(x, z, FROM_IN)) {
        if (s > 1) rest.unshift(bx + ((at[i] - bx) * (s - 1)) / far, bz + ((at[i + 1] - bz) * (s - 1)) / far)
        return long + s - 1 < LEFT_LEAST ? null : rest
      }
      if (s >= far) break
    }
    long += far
    rest.unshift(at[i], at[i + 1])
  }
  return rest
}

const crossing = new Set(CROSSINGS.map((c) => c.lane))
const ways = ALL.map(({ at }, n) => (crossing.has(n) ? restOf(at) : isWithinCordon(at[0], at[1]) ? at : null))
const shut = new Set(ways.flatMap((at, n) => (at ? [] : [n])))
/** The lanes no one can drive into: into what is left of one that comes in there is no way but from beyond the wall. */
const ended = new Set([...shut, ...crossing])
const into = new Map<number, number[]>()
ALL.forEach(({ to }, n) => to.forEach((next) => (into.get(next) ?? into.set(next, []).get(next)!).push(n)))
for (const n of ended) for (const before of into.get(n) ?? []) if (!shut.has(before) && ALL[before].to.every((next) => ended.has(next))) shut.add(before), ended.add(before)

const left = ALL.flatMap((_, n) => (shut.has(n) ? [] : [n]))
const placeOf = new Map(left.map((n, i) => [n, i]))
/** `to` tells of them by their places here. */
export const OPEN_LANES: readonly Lane[] = left.map((n) => ({ ...ALL[n], at: ways[n]!, to: ALL[n].to.flatMap((next) => (ended.has(next) ? [] : [placeOf.get(next)!])) }))
