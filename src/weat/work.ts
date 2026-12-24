// Work (工作): crates moved from where they were unloaded to where they are wanted, at the places still open. It is given
// out by who works there (rooms.ts `giver`; the user, 2026-12-23): until it is taken the crates only stand there. It pays
// less than any errand (errands.ts), and never runs out for long: whoever has nothing earns a meal by it. One crate at
// a time, in both hands; and no more of them in each half hour, at all the places together, than CRATES_MOST. What is
// done about it on the server is in workActs.ts.

import { payOf } from './economy'
import { roundOf } from './errands'
import type { Fixture } from './rooms'
import { planOf } from './rooms/all'

/** What a player has moved in a half hour. */
export type Work = { round: number; n: number }
/** What tells how far they are with it: `job`, the place whose crates they have taken on to move. */
export type Working = { job: string | null; work?: Work; isLoaded: boolean }

export const cratePay = () => Math.round(payOf('pay/crate'))
export const CRATES_MOST = 10
/** What each takes of one's stamina; and with one in hand, no one runs, and one walks so much more slowly. */
export const CRATE_COST = 3
export const LOADED_PACE = 0.8

export const movedNow = (work: Work | undefined, now: number) => (work?.round === roundOf(now) ? work.n : 0)
export const isWorkLeft = (work: Work | undefined, now: number) => movedNow(work, now) < CRATES_MOST
/** Whether there is any at a place. */
export const hasWork = (place: string) => planOf(place).fixtures.some((f) => f.does === 'haul')
/** Whether a thing is one of the work's, and is of no use to them now: the crates not theirs to move, or nothing in hand to put down. */
export const isIdle = ({ does }: Pick<Fixture, 'does'>, { job, isLoaded }: Working, place: string | undefined) => (does === 'haul' && (!job || job !== place)) || (does === 'stow' && !isLoaded)
/** Where in the room the work has them go now: to the crates, or, with one in hand, to where it is wanted. */
export const nextOf = ({ isLoaded }: Working) => (isLoaded ? 'stow' : 'haul')
