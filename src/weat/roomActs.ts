// What is done with the things in the rooms (rooms.ts: a fixture's `does`), on the server: an act by each name, heard
// only from someone at that thing. Each kind of room has its acts in a file of its own.

import type { Say } from '../i18n/keys'
import type { GoalId } from './alliance'
import { errandAct } from './errandActs'
import type { Player } from './game'
import { HOME_ACTS } from './roomActs/home'
import type { Fixture, Place } from './rooms'
import type { Surgery } from './medical'
import type { CoinsBy } from './notes'
import { FARS_M, type Paper } from './range'
import { shopAct } from './shopActs'
import type { Rest } from './spots'
import { SITE_ACTS } from './siteActs'
import { haulAct, stowAct, workAct } from './workActs'

/** What an act may do in the world. What it changes of the player, it says it has (`packNew`, `ownNew`). */
export type ActHost = {
  /** The world's own time (s), the earth's (ms), and chance. */
  time: number
  now: number
  rnd: () => number
  /** How lucky all are now (luck.ts). */
  luck: number
  place: Pick<Place, 'id'>
  fixture: Fixture
  /** Their pack or what is in hand is another; their health, coins, effects or what they own is. */
  packNew: () => void
  ownNew: () => void
  /** They are paid so many coins; so many of theirs are gone, for that, and are written down; and a place is marked for them on the map (null: none). */
  earn: (coins: number, by: CoinsBy) => void
  spent: (coins: number, by: CoinsBy) => void
  /** They have added so many points to one of the alliance's goals (alliance.ts). */
  contribute: (goal: GoalId, points: number) => void
  /** How many points one may add in a day now (alliance.ts). */
  dailyMost: number
  mark: (at: { x: number; z: number } | null) => void
  tellStamina: () => void
  /** So much of their stamina is spent at once. */
  strain: (n: number) => void
  /** They lie down in it to sleep, until they are rested or do anything else; or sit down on it, until they get up. */
  rest: (how: Exclude<Rest, 'surgery'>) => void
  /** They are operated on, if they have the coins. */
  operate: (what: Surgery) => void
  /** To this player alone: a refusal in words; or what the thing has to show, for its panel (components/WeatRoom.tsx). */
  no: Say
  show: (what: unknown) => void
  /** The paper of the lane they are at (range.ts): sent so far off, or a new one there. */
  paper: (to: Partial<Paper>) => void
  /** What is kept of this room, for everyone (a shelf half taken): an object, told that it is changed by `stateNew`. */
  state: Record<string, unknown>
  stateNew: () => void
}
/** `ask`: what the page sent with it, not to be trusted. */
export type Act = (p: Player, ask: Record<string, unknown>, host: ActHost) => void

export const ROOM_ACTS: Record<string, Act> = {
  ...SITE_ACTS,
  shop: shopAct,
  lane: (_, { far }, host) => host.paper(far === undefined ? { holes: [] } : FARS_M.some((m) => m === far) ? { far: far as number } : {}),
  talk: (p, ask, host) => (ask.works === true ? workAct : errandAct)(p, ask, host),
  haul: haulAct,
  stow: stowAct,
  ...HOME_ACTS,
}
