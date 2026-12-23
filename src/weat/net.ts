// What the page and the world on the server say to each other (worker/weat.ts), as JSON.

import type { Bag } from './kinds'
import type { Piece } from './machine'
import type { Weather } from './weather'

export type PlayerInfo = { id: string; name: string; x: number; y: number; z: number; facing: number; health: number; /** Fallen, and not yet up again. */ isDown: boolean }
/** What felled a player: a bomb, a powder keg, a machine's cannon or a fall, and whose (null: no one's; a fall is that of the machine that dropped them). */
export type Cause = { what: 'bomb' | 'powder' | 'cannon' | 'fall'; by: { id: string; name: string } | null }
/** A player's life so far: how long (s, while in the world), and what they dug, put down, and whom they felled. */
export type Life = { s: number; dug: number; put: number; felled: number }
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
  /** A bomb thrown `from` there comes to rest here. */
  | { t: 'bomb'; id: string; x: number; y: number; z: number; fuse: number; from: [number, number, number] }
  | { t: 'shell'; from: [number, number, number]; to: [number, number, number]; s: number }
  | { t: 'say'; id: string; text: string }
  | { t: 'came'; player: PlayerInfo }
  | { t: 'went'; id: string }
  /** A player lost so much health, here; and, with none left, fell here. */
  | { t: 'hurt'; id: string; x: number; y: number; z: number; damage: number }
  | { t: 'died'; id: string; x: number; y: number; z: number; cause: Cause }
  /** They are up again, where they came in. */
  | { t: 'rose'; id: string; x: number; y: number; z: number }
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
  | { t: 'hello'; you: PlayerInfo; /** Never here before: at the birthplace. */ isNew: boolean; own: Own; /** Which land it is, and the squares of it (grid.ts chunkOf) that are no longer as it began. */ land: string; changed: number[]; time: number; /** The time on the earth (ms). */ now: number; weather: Weather; players: PlayerInfo[]; tablets: TabletInfo[]; sheep: Moves['sheep'] }
  | ({ t: 'tick'; time: number; news: News[] } & Moves)
  /** Squares asked for (`look`), as they are now, packed; one not among them is as the land began. */
  | { t: 'land'; chunks: [c: number, cells: string][] }
  | ({ t: 'own' } & Own)
  /** The player has fallen: how, and the life it ended. They are up again when they ask (`rise`). */
  | { t: 'fell'; cause: Cause; life: Life }
  /** The player is put back where the world has them. */
  | { t: 'back'; x: number; y: number; z: number }
  /** A code stone's code, opened; and again after it is run (`isRun`), with what went wrong. */
  | { t: 'code'; id: string; code: string; owner: string; isOn: boolean; error: string | null; log: string[]; isRun: boolean }
  | { t: 'no'; text: string }
  | { t: 'error'; code: string }

/** What the dev panel asks: heard on a dev machine's server only (worker/weat.ts). */
export type DevAsk =
  /** To stand there, on top of whatever is there. */
  | { do: 'go'; x: number; z: number }
  /** To be well, with all there is to build with. */
  | { do: 'fill' }
  /** To be hurt by nothing, and to walk so many times as fast. */
  | { do: 'be'; isSafe: boolean; speed: number }

export type ToWorld =
  | { t: 'me'; x: number; y: number; z: number; facing: number; isMoving: boolean }
  /** To see squares, those that have changed. */
  | { t: 'look'; chunks: number[] }
  | { t: 'dig'; x: number; y: number; z: number; body?: string }
  | { t: 'put'; x: number; y: number; z: number; cell: number }
  /** A bomb thrown at a point. */
  | { t: 'bomb'; x: number; y: number; z: number }
  | { t: 'free' }
  /** To come in at one of the roads' places (land.ts `roads`), and again there after each fall. */
  | { t: 'arrive'; road: number }
  | { t: 'rise' }
  | { t: 'open'; id: string }
  | { t: 'run'; id: string; code: string }
  | { t: 'stop'; id: string }
  | { t: 'raze'; id: string }
  | ({ t: 'dev' } & DevAsk)
