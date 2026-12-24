// What whoever gives out errands and work (errands.ts, work.ts) says to a player who talks to them: the same on the page,
// which shows it (components/WeatTasks.tsx), and on the server, which has them heard to say it (indoors.ts).

import { isGoal, leftToday } from './alliance'
import { openOffers, roundOf } from './errands'
import type { Own } from './net'
import { hasWork, isWorkLeft } from './work'

export type TalkKey = 'weat.talk.asks' | 'weat.talk.waits' | 'weat.talk.none' | 'weat.talk.gaveAll'
type Talker = Pick<Own, 'errand' | 'errandsTaken' | 'job' | 'work' | 'gave'>

/** Whether they have added all they may to the alliance's goals that day, and it is one of its engineers. */
const isOver = (giver: string, { gave }: Talker, now: number, most: number) => isGoal(giver) && !leftToday(gave, now, most)
/** What there is to take now, of who gives them out there (errands.ts `giverOf`); `most`: so many points one may add in a day (alliance.ts `dailyMost`). */
export function askedAt(giver: string, id: string, p: Talker, now: number, most: number) {
  const { errand, errandsTaken, job, work } = p
  const offers = errand || isOver(giver, p, now, most) ? [] : openOffers(giver, id, errandsTaken, roundOf(now))
  const isWork = !job && !isGoal(giver) && hasWork(giver) && isWorkLeft(work, now)
  return { offers, isWork, isAsked: isWork || offers.length > 0 }
}
/** They ask for something; or wait for what the player is on; or there is nothing. */
export function talkSaid(giver: string, id: string, p: Talker, now: number, most: number): TalkKey {
  if (askedAt(giver, id, p, now, most).isAsked) return 'weat.talk.asks'
  return isOver(giver, p, now, most) ? 'weat.talk.gaveAll' : p.errand || p.job ? 'weat.talk.waits' : 'weat.talk.none'
}
