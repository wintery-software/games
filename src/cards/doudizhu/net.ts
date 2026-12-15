// What an online dou dizhu table and its players say to each other over the WebSocket (see
// worker/doudizhu.ts). (The page's end of making one and going back to it: online.ts.)

import type { Level } from '../../shared/levels'
import type { Phase, Snap, TableEvent } from './game'

export type ToDdz =
  /** Ready for the next deal: the host's 开始, 底分 thrown; another's 确认, the host's 底分 taken. */
  | { t: 'ready' }
  /** The host's chip of `chip` thrown on the table for 底分 (one of CHIPS). */
  | { t: 'chip'; chip: number }
  /** The host's last chip thrown taken back. */
  | { t: 'unchip' }
  /** The host's chips thrown all taken back. */
  | { t: 'clear' }
  /** Another's 拒绝 of the host's 底分: the host to throw again. */
  | { t: 'refuse' }
  | { t: 'bid'; n: number }
  | { t: 'play'; ids: number[] }
  | { t: 'pass' }
  /** 托管: a robot plays for this player till they take over again. */
  | { t: 'auto'; on: boolean }
  /** Up from the seat (退出游戏): a deal on is played out at once if nobody else here plays in it, else up once it is over. */
  | { t: 'leave' }
  | { t: 'refill' }
  /** Watching, sat at another table still: that seat given up, to sit here (留在本桌; worker/seats.ts). */
  | { t: 'release' }
  /** The robots' level (电脑难度), between deals. */
  | { t: 'level'; level: Level }

/** Who sits in a seat (a seat nobody sits in is a robot's: null). */
export type DdzPlayer = {
  id: string
  /** Their account's name. */
  name: string
  online: boolean
  ready: boolean
  /** A robot is playing for them (托管). */
  auto: boolean
}

/** Each bid's and play's clock (ms). */
export const BID_MS = 30_000
export const TURN_MS = 30_000

/** The clock that runs: for a bid, a play, or everyone to be ready for the next deal. */
export type DdzClock = { kind: 'bid' | 'play' | 'ready'; left: number }

/** The table's state beyond its cards. `clock.left` is in ms from when it was sent. */
export type DdzInfo = {
  players: (DdzPlayer | null)[]
  /** The seat of the player it is sent to (-1: watching, till a seat is free between deals). */
  seat: number
  phase: Phase
  turn: number
  clock: DdzClock | null
  /** The robots' level: the seats nobody sits in, and a player's who has got up. (托管 and a turn run out play as the plain robot.) */
  level: Level
  /** The seat of the table's host, who throws 底分 (-1: nobody sits here). */
  host: number
}

export type FromDdz =
  | { t: 'hello'; snap: Snap; info: DdzInfo }
  | { t: 'play'; events: TableEvent[]; info: DdzInfo }
  | { t: 'info'; info: DdzInfo }
  | { t: 'error'; code: 'missing' | 'replaced' }
  /** The player's account is sat at another table still: its page. `later`: that seat is given up, but only once the round there is over. */
  | { t: 'elsewhere'; href: string; later?: boolean }

/** About how long the room takes to show each kind of step (ms): the table's clocks start once it has all been shown. */
export const STEP_MS: Partial<Record<TableEvent['kind'], number>> & { other: number } = { deal: 2800, settle: 1600, bet: 300, reveal: 1000, take: 800, redeal: 900, clear: 700, sweep: 600, other: 450 }
