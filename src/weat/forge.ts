// The workbench at home: what it is asked, what it takes and what it gives. The page and the server go by the same.
//
// An affix put on a weapon comes with a chance, or does not: the more a weapon has, the smaller it is; the more one's
// craft, the better the bench and the parts, and the luck there is (luck.ts), the greater. Where it does not, the parts
// are gone, and nothing else: the weapon and the affixes it has stay as they are.

import { affixesMost, type Affix } from './affixes'
import { gainOf, type Points } from './attributes'
import { affixKey, gearOf, type Pack, type Stack } from './gear'
import { QUALITIES, type Quality } from './quality'

/** What the first affix of a weapon costs in parts, and each after it; and the same to have that one made another. */
export const AFFIX_COST = [5, 10, 20, 35, 50] as const
/** How often each succeeds of itself, with the plainest parts at a bench as it came. */
const AFFIX_CHANCE = [0.9, 0.75, 0.6, 0.45, 0.3] as const
/** So much oftener with parts of each quality; and with the bench each level better. */
const PARTS_MORE = [0, 0.05, 0.1, 0.15, 0.25] as const
const BENCH_MORE = 0.05
/** However unlucky one is, it may succeed. */
const CHANCE_LEAST = 0.05
/** What the bench costs in parts, of any quality, from each level to the next. */
const BENCH_COST = [20, 50, 100, 200] as const
export const BENCH_MOST = BENCH_COST.length + 1
/** What comes of a weapon taken apart, by its quality: so many parts of that same quality. */
const SCRAP = [2, 5, 10, 20, 40] as const

/** A weapon or a gun: what the workbench is for. */
export const canForge = (s: Stack | null | undefined): s is Stack => !!s && ['weapon', 'gun'].includes(gearOf(s.kind).is)
export const scrapOf = (s: Stack) => SCRAP[s.q ?? 0]
/** Whether there is room for one more on it. */
export const isOpen = (s: Stack) => (s.affixes?.length ?? 0) < affixesMost(gearOf(s.kind).is, s.q)
/** How many parts there are, of that quality; or of all. */
export const partsIn = (pack: Pack, q?: Quality) => pack.reduce((n, s) => n + (s?.kind === 'parts' && (q === undefined || (s.q ?? 0) === q) ? s.n : 0), 0)
/** The plainest parts there are enough of; or else those there are the most of. */
export const partsFor = (pack: Pack, n: number): Quality => QUALITIES.find((q) => partsIn(pack, q) >= n) ?? QUALITIES.reduce((a, b) => (partsIn(pack, b) > partsIn(pack, a) ? b : a))
/** What the next level of the bench costs; null: there is none. */
export const benchCost = (bench: number): number | null => BENCH_COST[bench - 1] ?? null

/** How much oftener an affix succeeds with parts of that quality. */
export const partsGive = (q: Quality) => PARTS_MORE[q]
/** How much oftener an affix succeeds at a bench of that level. */
export const benchGives = (bench: number) => BENCH_MORE * (bench - 1)

/** What the chance goes by besides which affix it is. */
export type Odds = { points?: Points; bench: number; parts: Quality; luck: number }
/** What each of them adds to it. */
export const oddsParts = ({ points, bench, parts, luck }: Odds) =>
  [
    ['craft', gainOf(points, 'craft')],
    ['bench', benchGives(bench)],
    ['parts', partsGive(parts)],
    ['luck', luck],
  ] as const
export type Odd = ReturnType<typeof oddsParts>[number][0]
/** How often a weapon's `nth` affix succeeds, in whole hundredths. */
export const chanceOf = (nth: number, odds: Odds) => Math.round(Math.min(1, Math.max(CHANCE_LEAST, oddsParts(odds).reduce<number>((v, [, by]) => v + by, AFFIX_CHANCE[nth]))) * 100) / 100

/** What it was as it was asked for: it may have been moved, or made another, since. */
export const lookOf = (s: Stack) => `${s.kind}/${s.q ?? 0}/${affixKey(s)}`
type Of = { slot: number; look: string }
/** With parts of that quality, at that chance as it was seen. */
type With = { parts: Quality; chance: number }
/** Of the weapon in that place of the pack, as it was seen (`look`): one more affix; its `nth` made another; or all of it taken apart. Or the bench made a level better than the one it was seen at. */
export type ForgeAsk = (Of & ({ do: 'scrap' } | ({ do: 'add' } & With) | ({ do: 'reset'; nth: number } & With))) | { do: 'bench'; bench: number }
/** How good the bench is, and how lucky all are; and what just came of what was asked: an affix, and which of the weapon's it is, or that it failed; or so many parts, of that quality. */
export type ForgeShows = { bench: number; luck: number; affix?: Affix; nth?: number; hasFailed?: boolean; parts?: number; q?: Quality }
