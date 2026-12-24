// What whoever gives out errands and work (errands.ts, work.ts) says to a player who talks to them: the same on the page,
// which shows it (components/WeatTasks.tsx), and on the server, which has them heard to say it (indoors.ts).

import { openOffers, roundOf } from './errands'
import type { Own } from './net'
import { hasWork, isWorkLeft } from './work'

export type TalkKey = 'weat.talk.asks' | 'weat.talk.waits' | 'weat.talk.none'
type Talker = Pick<Own, 'errand' | 'errandsTaken' | 'job' | 'work'>

/** What there is to take, at that place now. */
export function askedAt(place: string, id: string, { errand, errandsTaken, job, work }: Talker, now: number) {
  const offers = errand ? [] : openOffers(place, id, errandsTaken, roundOf(now))
  const isWork = !job && hasWork(place) && isWorkLeft(work, now)
  return { offers, isWork, isAsked: isWork || offers.length > 0 }
}
/** They ask for something; or wait for what the player is on; or there is nothing. */
export const talkSaid = (place: string, id: string, p: Talker, now: number): TalkKey => (askedAt(place, id, p, now).isAsked ? 'weat.talk.asks' : p.errand || p.job ? 'weat.talk.waits' : 'weat.talk.none')
