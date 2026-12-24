// Work (work.ts) on the server: taken on, and given up; a crate taken up, or put back, at the pile; put down where it is
// wanted, and paid for.

import { roundOf } from './errands'
import type { Player } from './game'
import type { Act } from './roomActs'
import { CRATE_COST, cratePay, CRATES_MOST, hasWork, isWorkLeft, movedNow } from './work'

/** Taken on from who gives it out. */
export const workAct: Act = (p, _ask, host) => {
  if (p.job || !hasWork(host.place.id) || !isWorkLeft(p.work, host.now)) return
  p.job = host.place.id
  host.ownNew()
}
/** Given up: what is moved is paid for. (A crate in hand is put down first.) */
export const quitWork = (p: Player) => void (p.job = null)

/** At the pile. */
export const haulAct: Act = (p, _ask, host) => {
  if (!p.isLoaded && p.job !== host.place.id) return
  p.isLoaded = !p.isLoaded
  if (p.isLoaded) host.strain(CRATE_COST)
  host.packNew()
}
/** Where it is wanted. */
export const stowAct: Act = (p, _ask, host) => {
  if (!p.isLoaded || p.job !== host.place.id) return
  p.isLoaded = false
  // (Taken up in the half hour before, it counts in this one.)
  const n = movedNow(p.work, host.now) + 1
  p.work = { round: roundOf(host.now), n }
  // (All of them moved, it is done.)
  if (n >= CRATES_MOST) p.job = null
  host.packNew()
  host.earn(cratePay(), { why: 'work' })
}
