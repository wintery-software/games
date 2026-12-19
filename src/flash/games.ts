import data from './games.json'
import { type Action, type ButtonAction, isWay, type Way } from './actions'

// The Flash games, as games.json lists them (games.schema.json says what it may hold; test/flash.test.ts checks
// it): each the original SWF (public/flash/<id>.swf) played in Ruffle (ruffle.ts) at /flash/<id>/, its tile's
// picture public/icons/games/flash/<id>.png, and what each key it uses does (actions.ts), which is how a phone
// plays it without a keyboard (FlashPad.tsx): the stick's four ways, and a round button for every other key.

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

/** A round button on the phone's pad: the key it holds down while pressed, and what it does (actions.ts). */
export type PadButton = { key: string; action: ButtonAction }

export type Game = {
  /** Its address (/flash/<id>/), its SWF and its tile's picture. */
  id: string
  name: string
  /** The size of its stage (px). */
  width: number
  height: number
  /** The stick: the key each way holds; four ways (one key at a time) or eight (two together). */
  stick: { ways: 4 | 8 } & Record<Way, string>
  /** The game's other keys, a button each, in games.json's order. */
  buttons: PadButton[]
}

type Listed = { id: string; name: string; width: number; height: number; stick: 4 | 8; keys: Record<string, Action> }

/** A game as games.json writes it (each key and what it does), as the pad takes it. */
function gameFrom({ keys, stick, ...g }: Listed): Game {
  const entries = Object.entries(keys)
  const way = (w: Way) => entries.find(([, a]) => a === w)![0]
  return {
    ...g,
    stick: { ways: stick, up: way('up'), right: way('right'), down: way('down'), left: way('left') },
    buttons: entries.flatMap(([key, a]) => (isWay(a) ? [] : [{ key, action: a }])),
  }
}

// (Checked against games.schema.json by test/flash.test.ts, not by the compiler.)
export const GAMES = (data.games as unknown as Listed[]).map(gameFrom)

export const gameOf = (id: string) => GAMES.find((g) => g.id === id)!

/** A game's SWF, and its address. */
export const swfOf = (g: Game) => `/flash/${g.id}.swf`
export const hrefOf = (g: Game) => `/flash/${g.id}/`
