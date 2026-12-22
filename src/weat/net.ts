// What the page and the world on the server say to each other (worker/weat.ts), as JSON.

import type { Bag } from './kinds'
import type { Piece } from './machine'
import type { Weather } from './weather'

export type PlayerInfo = { id: string; name: string; x: number; y: number; z: number; facing: number; health: number }
/** A code stone as everyone sees it: whose, whether its code runs, the rules it sets round it, and its machine. */
export type TabletInfo = {
  id: string
  x: number
  y: number
  z: number
  owner: string
  isOn: boolean
  gravity: number
  speed: number
  body: { x: number; y: number; z: number; pieces: Piece[] } | null
}

/** Something that happened, told to everyone, in order. */
export type News =
  /** Cells changed: where (grid.ts indexOf) and what they hold now. */
  | { t: 'cells'; cells: [number, number][] }
  /** A cell struck, or a machine's piece, and not yet out. */
  | { t: 'struck'; x: number; y: number; z: number; cell: number }
  | { t: 'blast'; x: number; y: number; z: number; r: number }
  | { t: 'bomb'; id: string; x: number; y: number; z: number; fuse: number }
  | { t: 'shell'; from: [number, number, number]; to: [number, number, number]; s: number }
  | { t: 'say'; id: string; text: string }
  | { t: 'came'; player: PlayerInfo }
  | { t: 'went'; id: string }
  /** A player lost so much health, here; and, with none left, fell here. */
  | { t: 'hurt'; id: string; x: number; y: number; z: number; damage: number }
  | { t: 'died'; id: string; x: number; y: number; z: number }
  | { t: 'tablet'; tablet: TabletInfo }
  | { t: 'tabletGone'; id: string }
  | { t: 'sheep'; id: string; isHere: boolean; x: number; y: number; z: number }
  | { t: 'weather'; weather: Weather }
  /** Lightning comes down here. */
  | { t: 'bolt'; x: number; y: number; z: number }

/** Where everything that moves is: [id, x, y, z, …]. Only what has moved since the last. */
export type Moves = {
  players: [id: string, x: number, y: number, z: number, facing: number, isMoving: 0 | 1, health: number][]
  sheep: [id: string, x: number, y: number, z: number, facing: number][]
  bodies: [id: string, x: number, y: number, z: number][]
}

/** What a player has: only they are told. */
export type Own = { bag: Bag; bombs: number; health: number; heldBy: string | null }

export type FromWorld =
  | { t: 'hello'; you: PlayerInfo; own: Own; cells: string; time: number; weather: Weather; players: PlayerInfo[]; tablets: TabletInfo[]; sheep: Moves['sheep'] }
  | ({ t: 'tick'; time: number; news: News[] } & Moves)
  | ({ t: 'own' } & Own)
  /** The player is put back where the world has them. */
  | { t: 'back'; x: number; y: number; z: number }
  /** A code stone's code, opened; and again after it is run (`isRun`), with what went wrong. */
  | { t: 'code'; id: string; code: string; owner: string; isOn: boolean; error: string | null; log: string[]; isRun: boolean }
  | { t: 'no'; text: string }
  | { t: 'error'; code: string }

export type ToWorld =
  | { t: 'me'; x: number; y: number; z: number; facing: number; isMoving: boolean }
  | { t: 'dig'; x: number; y: number; z: number; body?: string }
  | { t: 'put'; x: number; y: number; z: number; cell: number }
  | { t: 'bomb' }
  | { t: 'free' }
  | { t: 'open'; id: string }
  | { t: 'run'; id: string; code: string }
  | { t: 'stop'; id: string }
  | { t: 'raze'; id: string }
