// How much a thing's affixes (affixes.ts) come to in its own numbers: 12 more damage, not 15% more. What is told of
// them is what the thing does: both are read from `gearIn`.

import type { Affix, AffixId } from './affixes'
import { gearIn, swingCost, type Food, type Gear, type Stack, type Weapon } from './gear'
import type { Gun } from './guns'

type Change = { of: (gear: Gear) => number; text?: (much: string, gear: Gear) => string }
const armed = (g: Gear) => g as Weapon | Gun
const minutes = (s: string) => `${Math.floor(+s / 60)}:${String(Math.round(+s % 60)).padStart(2, '0')}`
/** The number each one changes, no two the same; none: it is a chance, or lies with whoever is struck or eats. */
const CHANGES: Partial<Record<AffixId, Change>> = {
  sharp: { of: (g) => armed(g).damage, text: (n, g) => (g.is === 'gun' && g.pellets > 1 ? `${n} × ${g.pellets}` : n) },
  quick: { of: (g) => 1 / armed(g).everyS },
  sturdy: { of: (g) => armed(g).hits },
  long: { of: (g) => (g as Weapon).reach },
  easy: { of: (g) => swingCost(g as Weapon) },
  steady: { of: (g) => (g as Gun).spreadDeg, text: (n) => `${n}°` },
  deft: { of: (g) => (g as Gun).reloadS },
  roomy: { of: (g) => (g as Gun).holds },
  silent: { of: (g) => (g as Gun).heard },
  filling: { of: (g) => (g as Food).gives?.fed ?? 0, text: minutes },
}

/** By how much `affixes`, all the thing has unless told, change the number that this one is about: `+12`, with no unit where that is told beside it; '' for not at all. */
export function gainOf({ kind, q, affixes: all }: Pick<Stack, 'kind' | 'q' | 'affixes'>, id: AffixId, affixes: readonly Affix[] = all ?? []): string {
  const change = CHANGES[id]
  if (!change || !affixes.some((a) => a.id === id)) return ''
  const bare = gearIn({ kind, q })
  // (Of the numbers as they are told, to two places. What never wears out is ∞ either way.)
  const more = +(+change.of(gearIn({ kind, q, affixes })).toFixed(2) - +change.of(bare).toFixed(2)).toFixed(2)
  if (!more) return ''
  const much = `${Math.abs(more)}`
  return `${more > 0 ? '+' : '−'}${change.text?.(much, bare) ?? much}`.replaceAll(' ', '\u00a0')
}
