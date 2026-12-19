import data from './games.json'
import type { ButtonIcon } from './icons'

// The Flash games, as games.json lists them (games.schema.json says what it may hold; test/flash.test.ts checks
// it): each the original SWF (public/flash/<id>.swf) played in Ruffle (ruffle.ts) at /flash/<id>/, its tile's
// picture public/icons/games/flash/<id>.png, and how a phone plays it without a keyboard (FlashPad.tsx): a stick
// for four keys and a round button for each other key the game uses.

/** A key on the keyboard, as the browser names it (KeyboardEvent `key` and the old `keyCode`), by its `code`. */
export type Key = { key: string; code: string; keyCode: number }

const key = (code: string, name: string, keyCode: number): Key => ({ key: name, code, keyCode })

/** The keys a Flash game may be given (games.schema.json lists these codes). */
export const KEYS: Record<string, Key> = Object.fromEntries(
  [
    key('ArrowLeft', 'ArrowLeft', 37),
    key('ArrowUp', 'ArrowUp', 38),
    key('ArrowRight', 'ArrowRight', 39),
    key('ArrowDown', 'ArrowDown', 40),
    key('Space', ' ', 32),
    key('Enter', 'Enter', 13),
    key('ShiftLeft', 'Shift', 16),
    key('ControlLeft', 'Control', 17),
    ...[...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].map((c) => key(`Key${c}`, c.toLowerCase(), c.charCodeAt(0))),
    ...[...'0123456789'].map((d) => key(`Digit${d}`, d, d.charCodeAt(0))),
  ].map((k) => [k.code, k]),
)

export type Way = 'up' | 'right' | 'down' | 'left'

/** A button on the phone's pad: the key it holds down while pressed, its name, and what it does, which gives its icon (icons.ts). */
export type PadButton = { key: string; label: string; icon: ButtonIcon }

export type Game = {
  /** Its address (/flash/<id>/), its SWF and its tile's picture. */
  id: string
  name: string
  /** The size of its stage (px). */
  width: number
  height: number
  /** The stick: the key each way holds; four ways (one key at a time) or eight (two together). */
  stick: { ways: 4 | 8 } & Record<Way, string>
  buttons: PadButton[]
}

export const GAMES = data.games as Game[]

export const gameOf = (id: string) => GAMES.find((g) => g.id === id)!

/** A game's SWF, and its address. */
export const swfOf = (g: Game) => `/flash/${g.id}.swf`
export const hrefOf = (g: Game) => `/flash/${g.id}/`
