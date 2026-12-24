// The world's people: their health, and how far they and its stones reach. The page and the server go by the same.

import { numbers } from './numbers'

export const HEALTH_MAX = 100
/** Up again after a fall, nothing hurts one for so long (s), or until they attack. */
export const ARRIVAL = numbers('arrival', { proofS: [0, 60], clearR: [0, 60] })
/** How near a player comes to a code stone to open it. (How far their hands reach: reach.ts.) */
export const OPEN_REACH = 8
/** How far a bomb is thrown, at most; and the height of its way there over the straight line, for each unit of it. */
export const BOMB_BLAST_R = 2.7
export const THROW_REACH = 7.5
export const THROW_LIFT = 0.22
/** How far a code stone's rules reach. */
export const RULE_R = 8
/** How many times as fast the dev panel lets one walk, at most. */
export const PACE_MAX = 10

/** What there is to do in the world: `isBuildable`, players dig, build on and blow up the land, and code runs its machines (off for now: only what happens in the world changes the land, for good: scar.ts); `hasRobots`; `hasCars`, people flee by car along the streets. Robots `placed`: none come by themselves, and those put there stay. */
export type Rules = { isBuildable: boolean; hasRobots: boolean | 'placed'; hasCars?: boolean }
export const RULES: Rules = { isBuildable: false, hasRobots: true, hasCars: true }
