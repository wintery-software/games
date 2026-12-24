// The lanes that cars still drive (traffic.ts): those of the streets (lanes.json) that no wall shuts (cordonLand.ts),
// and that lead on to one that none does.

import { isWithinCordon } from './cordon'
import { CROSSINGS } from './cordonLand'
import LANES from './lanes.json'
import type { Lane } from './traffic'

const shut = new Set(CROSSINGS.map((c) => c.lane))
;(LANES as Lane[]).forEach(({ at }, n) => !isWithinCordon(at[0], at[1]) && shut.add(n))
const into = new Map<number, number[]>()
;(LANES as Lane[]).forEach(({ to }, n) => to.forEach((next) => (into.get(next) ?? into.set(next, []).get(next)!).push(n)))
for (const n of shut) for (const before of into.get(n) ?? []) if (!shut.has(before) && (LANES as Lane[])[before].to.every((next) => shut.has(next))) shut.add(before)

const left = LANES.flatMap((_, n) => (shut.has(n) ? [] : [n]))
const placeOf = new Map(left.map((n, i) => [n, i]))
/** `to` tells of them by their places here. */
export const OPEN_LANES: readonly Lane[] = left.map((n) => {
  const lane = (LANES as Lane[])[n]
  return { ...lane, to: lane.to.flatMap((next) => placeOf.get(next) ?? []) }
})
