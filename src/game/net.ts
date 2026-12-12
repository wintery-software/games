// What an online room and its players say to each other over the WebSocket.

import type { Ball, Spin } from './physics'
import type { Player, Rules, Verdict } from './rules'

/** Seconds a player may have for each shot, set by the room's creator; 0 is no clock. */
export const ROOM_CLOCKS = [0, 15, 30, 45, 60]

/** Room codes: no 0/O, 1/I/L, so a code read out loud or typed from a screen comes out right. */
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const CODE_LENGTH = 6
export const isCode = (s: string) => new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`).test(s)

/** A player's id: their account's, sixteen hex digits (worker/auth.ts). */
export const isUserId = (s: string) => /^[0-9a-f]{16}$/.test(s)

/** The shooter's hands, about ten times a second: aim, power, spin and, with the ball in hand, where the cue ball is. */
export type Live = { a: number; p: number; s: Spin; c: { x: number; y: number } | null; h: boolean }

/** A stroke. The shooter works out the cue ball's velocity; the room and the other player play the shot from the same numbers. */
export type Stroke = { a: number; p: number; s: Spin; vx: number; vy: number; c: { x: number; y: number } | null }

export type Table = { balls: Ball[]; rules: Rules }

export type ToRoom = { t: 'ready' } | ({ t: 'live' } & Live) | ({ t: 'shot' } & Stroke) | { t: 'rematch' } | { t: 'clock'; clock: number } | { t: 'assist'; on: boolean } | { t: 'end' }

export type Seats = { ids: [string | null, string | null]; online: [boolean, boolean] }

/** `left` is the time left for the shot, in ms from when the message was sent; null when no clock runs. */
export type FromRoom =
  | ({ t: 'state'; seat: Player; ready: boolean; started: boolean; clock: number; assist: boolean; left: number | null } & Seats & Table)
  | { t: 'clock'; clock: number }
  | { t: 'assist'; on: boolean }
  | ({ t: 'seats' } & Seats)
  | ({ t: 'start'; left: number | null } & Table)
  | ({ t: 'live' } & Live)
  | ({ t: 'shot'; by: Player; verdict: Verdict; left: number | null } & Stroke & Table)
  | ({ t: 'timeout'; by: Player; left: number | null } & Table)
  | { t: 'error'; code: 'missing' | 'full' | 'replaced' }
  /** A player quit the game: the room is gone, for both. */
  | { t: 'ended' }
