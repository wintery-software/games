// Work (work.ts) on the server: a crate taken up, or put back, at the pile; put down where it is wanted, and paid for.

import { roundOf } from './errands'
import type { Act } from './roomActs'
import { CRATE_COST, isWorkLeft, movedNow, PAY_CRATE } from './work'

/** At the pile. */
export const haulAct: Act = (p, _ask, host) => {
  if (!p.isLoaded && !isWorkLeft(p.work, host.now)) return
  p.isLoaded = !p.isLoaded
  if (p.isLoaded) host.strain(CRATE_COST)
  host.packNew()
}
/** Where it is wanted. */
export const stowAct: Act = (p, _ask, host) => {
  if (!p.isLoaded) return
  p.isLoaded = false
  host.packNew()
  // (Taken up in the half hour before, it counts in this one.)
  if (!isWorkLeft(p.work, host.now)) return
  p.work = { round: roundOf(host.now), n: movedNow(p.work, host.now) + 1 }
  host.earn(PAY_CRATE)
}
