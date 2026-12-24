// How a function of the game is shown on the admin page (components/WeatAdminFunctions.tsx): what it and its numbers are
// called, how it is written, what is drawn of it, and what may be tried with it. What is drawn and tried is always the
// game's own function, called there; none of it is written again here.

import { HEALTH_MAX } from '../day'
import type { Quality } from '../quality'

/** How a number is told. `isShare`: kept as a share of 1, and told in hundredths. */
export type Told = { unit?: string; isShare?: boolean }

export type Param = Told & { name: string }

/** `names`: of the whole numbers from `from` on, in place of numbers. */
export type Axis = Told & { name: string; from: number; to: number; names?: readonly string[]; /** Only whole ones. */ isWhole?: boolean }
/** `of`: null where there is nothing to draw. */
export type Line = { name: string; of: (x: number) => number | null }
/** Lines over an axis. `lines` is asked with the numbers as they are to be drawn, and all of each line before they are changed again. */
export type Curve = { name: string; x: Axis; y: Told & { name: string }; lines: () => readonly Line[]; /** From one value to the next at once. */ isStepped?: boolean }
/** So much of each. */
export type Bars = { name: string; y: Told; of: () => readonly { name: string; value: number }[] }

/** What is given to try it with: a number, or one of several. `first`: what it is as long as it is not set; asked with the rest where it goes by that. */
export type Input = Told & { key: string; name: string; first: number | ((given: Given) => number) } & ({ from: number; to: number; step: number } | { options: readonly { value: number; name: string; /** What it is listed under. */ group?: string }[] })
export type Given = Readonly<Record<string, number>>
/** What comes of it; null: there is none (`none`: in words). */
export type Fact = Told & { name: string; value: number | string | null; none?: string }
/** What comes by chance, tried over and over. `each`: what is done once. `of`: what came of that, by name; one thing, several, or none. */
export type Draw = { name: string; each: string; times: number; of: (given: Given, rnd: () => number) => readonly string[]; /** All there may be, in this order; without it, by how often each came. */ among?: (given: Given) => readonly string[]; /** The quality each is of, whose colour it is told in. */ qualityOf?: (name: string) => Quality | undefined }
/** `curve`: drawn for what is given. */
export type Trial = { inputs: readonly Input[]; facts?: (given: Given) => readonly Fact[]; curve?: (given: Given) => Curve; draw?: Draw }
/** What is given: what is set of it, and the rest as it first is. */
export function givenOf({ inputs }: Pick<Trial, 'inputs'>, set: Given = {}): Given {
  const given: Record<string, number> = {}
  for (const { key, first } of inputs) given[key] = set[key] ?? (typeof first === 'function' ? first(given) : first)
  return given
}

export type GroupId = 'body' | 'medical' | 'prices' | 'combat' | 'weapons' | 'cars' | 'growth' | 'robots' | 'chance' | 'boxes' | 'home' | 'trade' | 'food' | 'medicine' | 'clothes' | 'ammo' | 'materials' | 'recipes' | 'affixes' | 'drops' | 'zones'
/** A number it goes by that is set on a page of its own. */
export type Other = Param & { now: () => number }
/** `formula`: a line each, in words; what varies stands in it as `[name]`, a number of the function's as `{key}`, one of the `others` too. `terms`: what is meant by the words in it. `pages`: where else it is set. */
export type GameFunction = { id: string; name: string; group: GroupId; formula: readonly string[]; terms?: readonly { name: string; text: string }[]; params: Readonly<Record<string, Param>>; others?: Readonly<Record<string, Other>>; pages?: readonly { id: string; name: string }[]; curves?: readonly Curve[]; bars?: readonly Bars[]; trial?: Trial }

export const HEALTH = '血量'
/** What is told of a body as if it had the health of the first level (stats.ts `bodyTimes`), and what it is then for one who has more. */
export const BODY_TIMES = '[血量上限倍数]'
export const BODY_TERM = { name: '血量上限倍数', text: `玩家的血量上限 ÷ ${HEALTH_MAX}。各等级玩家损失的比例相同。` }
export const share: Told = { isShare: true }
export const times: Told = { unit: '倍' }

/** A number as it is told: never more digits than are of use. */
export function toldOf({ isShare }: Told, v: number) {
  const n = isShare ? v * 100 : v
  const size = Math.abs(n)
  return +n.toFixed(size >= 100 ? 1 : size >= 1 ? 2 : 4)
}
export function textOf(told: Told, v: number) {
  const text = toldOf(told, v).toLocaleString('zh-CN', { maximumFractionDigits: 4 })
  return told.isShare ? `${text}%` : told.unit ? `${text} ${told.unit}` : text
}

/** How something goes on, step by step, as a line: `step` is called every `everyS` till `toS`, and gives how it is then. */
export function over(everyS: number, toS: number, first: number, step: (s: number) => number): (s: number) => number | null {
  const all = [first]
  for (let i = 1; i * everyS <= toS + 1e-9; i++) all.push(step(i * everyS))
  return (s) => {
    const at = Math.min(all.length - 1, s / everyS)
    const [before, after] = [all[Math.floor(at)], all[Math.ceil(at)]]
    return before + (after - before) * (at % 1)
  }
}
/** A thing that goes on till it is so: how long that took (s); null: it did not come to it within `mostS`. */
export function until(everyS: number, mostS: number, step: () => boolean): number | null {
  for (let i = 1; i * everyS <= mostS; i++) if (step()) return i * everyS
  return null
}
export const optionsOf = (names: readonly string[], from = 0) => names.map((name, i) => ({ value: from + i, name }))
/** The km/h of so many m/s, and back. */
export const KMH = 3.6
