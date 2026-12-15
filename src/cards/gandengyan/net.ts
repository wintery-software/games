// What an online gan deng yan table and its players say to each other over the WebSocket (see
// worker/gandengyan.ts). (The page's end of making one and going back to it: online.ts.)

import type { Phase, Snap, TableEvent } from './game'

export type ToTable =
  /** Ready for the next deal. */
  | { t: 'ready' }
  /** The host's choice of how many play (2 to SEATS), between deals. */
  | { t: 'size'; size: number }
  /** A skill card cast, by its id. */
  | { t: 'cast'; id: number }
  | { t: 'play'; ids: number[] }
  | { t: 'pass' }
  /** 托管: a robot plays for this player till they take over again. */
  | { t: 'auto'; on: boolean }
  /** Up from the seat (退出游戏): a deal on is played out at once if nobody else here plays in it, else up once it is over. */
  | { t: 'leave' }
  | { t: 'refill' }
  /** Watching, sat at another table still: that seat given up, to sit here (留在本桌; worker/seats.ts). */
  | { t: 'release' }

/** Who sits in a seat (a seat nobody sits in is a robot's: null). */
export type Player = {
  id: string
  /** Their account's name. */
  name: string
  online: boolean
  ready: boolean
  /** A robot is playing for them (托管). */
  auto: boolean
}

/** Each turn's clock (ms). */
export const TURN_MS = 30_000

/** The clock that runs: for a turn, or everyone to be ready for the next deal. */
export type Clock = { kind: 'play' | 'ready'; left: number }

/** The table's state beyond its cards. `clock.left` is in ms from when it was sent. */
export type Info = {
  players: (Player | null)[]
  /** The seat of the player it is sent to (-1: watching, till a seat is free between deals). */
  seat: number
  phase: Phase
  turn: number
  clock: Clock | null
  /** The seat of the table's host, who says how many play (-1: nobody sits here). */
  host: number
}

export type FromTable =
  | { t: 'hello'; snap: Snap; info: Info }
  | { t: 'play'; events: TableEvent[]; info: Info }
  | { t: 'info'; info: Info }
  | { t: 'error'; code: 'missing' | 'replaced' }
  /** The player's account is sat at another table still: its page. `later`: that seat is given up, but only once the round there is over. */
  | { t: 'elsewhere'; href: string; later?: boolean }

/** About how long the room takes to show each kind of step (ms): the table's clocks start once it has all been shown. */
export const STEP_MS: Partial<Record<TableEvent['kind'], number>> & { other: number } = {
  deal: 2400,
  settle: 1600,
  clear: 700,
  shuffle: 700,
  sweep: 600,
  cast: 1100,
  reveal: 1100,
  hide: 600,
  effect: 500,
  give: 700,
  hit: 400,
  die: 500,
  skip: 500,
  seat: 0,
  size: 0,
  turn: 0,
  other: 450,
}
