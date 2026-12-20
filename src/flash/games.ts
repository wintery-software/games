import data from './games.json'
import { type Action, type ButtonLayout, isWay, LEAST_HOLD_MS, type PadLayout, type Stick, STICK_DEFAULTS } from '@/shared/pad'

// The Flash games, as games.json lists them (games.schema.json says what it may hold; test/flash.test.ts checks
// it): each the original SWF (public/flash/<id>.swf) played in Ruffle (ruffle.ts) at /flash/<id>/, its tile's
// picture public/icons/games/flash/<id>.png, and what each key it uses does (an action of the pad's, shared/pad.ts),
// which is how a phone plays it without a keyboard: the stick's four ways, and a round button for every other key;
// and, for a game that keeps no progress itself, how it is kept for it (`save`, save.ts).
//
// A game may be one of a series (`series`): the Flash room then lists the series, a menu of its own at
// /flash/<series id>/ (with its own tile's picture, as a game's), and the series lists its games.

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

/** An encoding a game's text may be in (games.schema.json `encoding`). */
export type Encoding = 'gbk' | 'big5' | 'shift_jis'

export type Game = {
  /** Its address (/flash/<id>/), its SWF and its tile's picture. */
  id: string
  name: string
  /** The series it is one of (games.json `series`), if any. */
  series?: string
  /** The encoding its text is in, for a game of version 5 or earlier with text that is not English: it is served remade in UTF-8 (scripts/flash-remake.mjs). */
  encoding?: Encoding
  /** The parts taken out of it, by sprite (0, the root): the depths in it whose things are never placed, as its own key settings, which would break the pad. */
  remove?: Record<string, number[]>
  /** Its other names and its kinds (action, puzzle…), for the site's search (components/search.ts). */
  aliases: string[]
  tags: string[]
  /** The size of its stage (px). */
  width: number
  height: number
  /** The pad a phone plays it with (shared/pad.ts), and the key each of the pad's actions holds down. */
  pad: PadLayout
  keyOf: Partial<Record<Action, string>>
  /** How its progress is kept (save.ts), for a game that keeps none itself. */
  save?: SaveRule
  /** A game with music, turned on and off apart from its effects (sound.ts). */
  music?: Music
}

/**
 * A game's music: what a script starts that is long is music (scripts/flash-shell.mjs); music laid on its root's
 * timeline is told by the frames it plays over (`frames`, from and to), where nothing but it plays.
 */
export type Music = { frames?: [number, number] }

/**
 * A game's progress, as save.ts keeps it: the variable holding its level (`level`) and others kept with it
 * (`values`), named under the game's root, kept whenever the level changes while the root's timeline is on the
 * frame a level is played on (`playing`); taken up again by the steps of `resume`, which also take the player to
 * any of its `levels` once the game waits at its title frame (`title`).
 */
export type SaveRule = { level: string; values: string[]; levels: number; title: number; playing: SaveFrame; resume: SaveStep[] }

/** A frame: its number, or the level's number plus `plusLevel` (a game with a frame for each level). */
export type SaveFrame = number | { plusLevel: number }

/** A step in taking progress up again: a timeline (the root's, or `clip`'s) sent to a frame, or the kept values written back. */
export type SaveStep = { goto: SaveFrame; clip?: string } | { write: true }

type Listed = {
  id: string
  name: string
  series?: string
  encoding?: Encoding
  remove?: Record<string, number[]>
  aliases?: string[]
  tags?: string[]
  width: number
  height: number
  stick?: Partial<Stick>
  buttons: ButtonLayout
  leastHoldMs?: number
  keys: Record<string, Action>
  save?: SaveRule
  music?: Music
}

/** A game as games.json writes it (each key and what it does): its pad, the stick's ways then a button for every other key, in order. */
function gameFrom({ keys, stick, buttons, leastHoldMs, aliases = [], tags = [], ...g }: Listed): Game {
  const entries = Object.entries(keys)
  return {
    ...g,
    aliases,
    tags,
    pad: {
      // A stick only for a game that gives its four ways keys (games.json gives all four or none).
      stick: entries.some(([, a]) => isWay(a)) ? { ...STICK_DEFAULTS, ...stick } : null,
      buttons: entries.flatMap(([, a]) => (isWay(a) ? [] : [a])),
      buttonLayout: buttons,
      leastHoldMs: leastHoldMs ?? LEAST_HOLD_MS,
    },
    keyOf: Object.fromEntries(entries.map(([key, a]) => [a, key])),
  }
}

// (Checked against games.schema.json by test/flash.test.ts, not by the compiler.)
export const GAMES = (data.games as unknown as Listed[]).map(gameFrom)

export const gameOf = (id: string) => GAMES.find((g) => g.id === id)!

/** A series of games (games.json `series`): its own menu, listing them. */
export type Series = { id: string; name: string; games: Game[] }

export const SERIES: Series[] = ((data as { series?: { id: string; name: string }[] }).series ?? []).map((s) => ({
  ...s,
  games: GAMES.filter((g) => g.series === s.id),
}))

/** What the Flash room lists, in games.json's order: each game of no series, and each series where its first game is. */
export const ROOM: (Game | Series)[] = GAMES.flatMap<Game | Series>((g) => {
  if (!g.series) return [g]
  const series = SERIES.find((s) => s.id === g.series)!
  return series.games[0] === g ? [series] : []
})

export const isSeries = (item: Game | Series): item is Series => 'games' in item

/** Where a game's back button goes: its series' menu, or the Flash room. */
export const parentOf = (g: Game) => (g.series ? seriesHrefOf(SERIES.find((s) => s.id === g.series)!) : '/flash/')

/** A game's SWF, the shell it is played in (scripts/flash-shell.mjs), and its address. */
/** Its SWF: the original, or remade (`encoding`, `remove`; scripts/flash-remake.mjs). */
export const swfOf = (g: Game) => (g.encoding || g.remove ? `/flash/${g.id}/game.swf` : `/flash/${g.id}.swf`)
export const shellOf = (g: Game) => `/flash/${g.id}/shell.swf`
export const hrefOf = (g: Game, level?: number) => `/flash/${g.id}/${level ? `?level=${level}` : ''}`
export const seriesHrefOf = (s: Series) => `/flash/${s.id}/`
