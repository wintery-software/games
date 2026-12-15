// What an online blackjack table and its players say to each other over the WebSocket (see
// worker/cards.ts). The table deals and settles; the players only say what they do.

import type { Chip, Move, Phase, Snap, TableEvent } from './blackjack'

/** Chips a player is given again when they have run out (an account starts with as many). */
export const START = 1000
/** How many times an account is given them (领取), in all. */
export const CLAIMS = 3

export type ToTable =
  /** `release`: the account's seat at another table given up first (留在本桌; worker/seats.ts). */
  | { t: 'sit'; seat: number; release?: boolean }
  /** Up from the seat (退出游戏): a round on is played out at once if nobody else here is in it, else up once it is over. */
  | { t: 'leave' }
  | { t: 'chip'; chip: Chip; off?: boolean }
  | { t: 'clear' }
  | { t: 'rebet'; times: 1 | 2 }
  /** All the player's chips on their circle (as many as the limit takes). */
  | { t: 'allIn' }
  /** Ready for the deal: with nothing on the circle, the last round's bet is put there first. */
  | { t: 'ready' }
  | { t: 'insure'; take: boolean }
  | { t: 'move'; move: Move }
  | { t: 'refill' }

/** Who sits in a seat, and how they stand. */
export type Player = {
  id: string
  /** Their account's name. */
  name: string
  online: boolean
  /** Has said they are ready for the deal. */
  ready: boolean
  /** The bet of the last round they were dealt (for 重复下注). */
  lastBet: number
  /** In the insurance phase, still to say whether they take it. */
  asked: boolean
}

/** The clock that runs: for the bets (the deal comes when it runs out), insurance, or the turn. */
export type Clock = { kind: 'bet' | 'insurance' | 'turn'; left: number }

/** The table's state beyond the cards and chips. `clock.left` is in ms from when it was sent. */
export type Info = {
  players: (Player | null)[]
  phase: Phase
  turn: number
  clock: Clock | null
  /** What the seat whose turn it is may do besides hit and stand. */
  moves: { double: boolean; split: boolean } | null
}

export type FromTable =
  | { t: 'hello'; snap: Snap; info: Info }
  | { t: 'play'; events: TableEvent[]; info: Info }
  | { t: 'info'; info: Info }
  | { t: 'error'; code: 'missing' | 'replaced' }
  /**
   * The player's account is sat at another table still (its code, and its page: it may be another game's): it cannot
   * sit here too, in the seat it tried (`seat`). `later`: that seat is given up, but only once the round there is over.
   */
  | { t: 'elsewhere'; code: string; href?: string; seat?: number; later?: boolean }
