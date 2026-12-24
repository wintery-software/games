// Work (工作): crates moved from where they were unloaded to where they are wanted, at the places still open. It pays
// less than any errand (errands.ts), and never runs out for long: whoever has nothing earns a meal by it. One crate at
// a time, in both hands; and no more of them in each half hour, at all the places together, than CRATES_MOST. What is
// done about it on the server is in workActs.ts.

import { payOf } from './economy'
import { roundOf } from './errands'

/** What a player has moved in a half hour. */
export type Work = { round: number; n: number }

export const cratePay = () => payOf('pay/crate')
export const CRATES_MOST = 10
/** What each takes of one's stamina; and with one in hand, no one runs, and one walks so much more slowly. */
export const CRATE_COST = 3
export const LOADED_PACE = 0.8

export const movedNow = (work: Work | undefined, now: number) => (work?.round === roundOf(now) ? work.n : 0)
export const isWorkLeft = (work: Work | undefined, now: number) => movedNow(work, now) < CRATES_MOST
