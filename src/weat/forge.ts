// The workbench at home: what it is asked, what it takes and what it gives. The page and the server go by the same.

import { affixesMost, type Affix } from './affixes'
import { affixKey, gearOf, type Pack, type Stack } from './gear'

/** What the first affix of a weapon costs in parts, and each after it; and the same to have that one made another. */
export const AFFIX_COST = [5, 10, 20, 35, 50] as const
/** What comes of a weapon taken apart, by its quality. */
const SCRAP = [2, 5, 10, 20, 40] as const

/** A weapon or a gun: what the workbench is for. */
export const canForge = (s: Stack | null | undefined): s is Stack => !!s && ['weapon', 'gun'].includes(gearOf(s.kind).is)
export const scrapOf = (s: Stack) => SCRAP[s.q ?? 0]
/** Whether there is room for one more on it. */
export const isOpen = (s: Stack) => (s.affixes?.length ?? 0) < affixesMost(gearOf(s.kind).is, s.q)
export const partsIn = (pack: Pack) => pack.reduce((n, s) => n + (s?.kind === 'parts' ? s.n : 0), 0)

/** What it was as it was asked for: it may have been moved, or made another, since. */
export const lookOf = (s: Stack) => `${s.kind}/${s.q ?? 0}/${affixKey(s)}`
/** Of the weapon in that place of the pack, as it was seen (`look`): one more affix; its `nth` made another; or all of it taken apart. */
export type ForgeAsk = { slot: number; look: string; do: 'add' | 'scrap' } | { slot: number; look: string; do: 'reset'; nth: number }
/** What just came of it: an affix, and which of the weapon's it is; or so many parts. */
export type ForgeShows = { affix?: Affix; nth?: number; parts?: number }
