// What a thing's affixes (affixes.ts) are told to do, and how much that comes to in the thing's own numbers: 12 more
// damage, not 15% more alone. The page tells them by these; what the thing does is `gearIn`'s.

import { foodAffixText, isFoodAffix, type AffixId } from './affixes'
import { gearIn, type Food, type Stack } from './gear'
import { changeOf, effectsOn, hasSight, statName, statOf, type Armed, type StatId } from './weaponAffixes'

type Like = Pick<Stack, 'kind' | 'q' | 'affixes'>
/** One thing an affix does. `gain`: how much that is, `+12`; '' for a chance, or where it lies with whoever eats. `isWorse`: it is no good. */
export type Told = { text: string; gain: string; isWorse: boolean }

const signed = (v: number, unit = '') => `${v > 0 ? '+' : '−'}${Math.abs(v)}${unit}`
const isWorse = (stat: StatId, v: number) => v < 0 !== !!statOf(stat).isLess
/** So much of a number, as it is told; '' for none. (No number breaks from its unit.) */
function gainText(g: Armed, stat: StatId, v: number) {
  const more = +v.toFixed(2)
  if (!more) return ''
  return `${signed(more, statOf(stat).unit)}${stat === 'damage' && g.is === 'gun' && g.pellets > 1 ? ` × ${g.pellets}` : ''}`
}

/** All an affix does, of the thing that has it; with no `by`, between which bounds. */
export function toldOf(id: AffixId, by?: number, stack?: Like): Told[] {
  if (isFoodAffix(id)) {
    const fed = id === 'filling' && stack && by !== undefined ? ((gearIn({ kind: stack.kind, q: stack.q }) as Food).gives?.fed ?? 0) * by : 0
    return [{ text: foodAffixText(id, by).replace(/(?<=\d) /g, ' '), gain: fed ? `+${Math.floor(fed / 60)}:${String(Math.round(fed % 60)).padStart(2, '0')}` : '', isWorse: false }]
  }
  if (!stack || by === undefined) return []
  const bare = gearIn({ kind: stack.kind, q: stack.q }) as Armed
  const numbers = effectsOn(bare, id, by).map(({ stat, by }) => {
    const { is } = statOf(stat)
    const text = `${statName(stat, bare.is)} ${is === 'count' ? signed(by) : signed(Math.round(by * 100), '%')}`
    return { text, gain: is === 'share' ? gainText(bare, stat, changeOf(bare, stat, by)) : '', isWorse: isWorse(stat, by) }
  })
  return hasSight([{ id }]) ? [{ text: '显示弹道', gain: '', isWorse: false }, ...numbers] : numbers
}
/** How much all of a weapon's affixes together do to one of its numbers. */
export function gainOf(stack: Like, stat: StatId): { gain: string; isWorse: boolean } {
  const bare = gearIn({ kind: stack.kind, q: stack.q }) as Armed
  const { of } = statOf(stat)
  // (What never wears out is ∞ either way.)
  const more = of(bare) === Infinity ? 0 : of(gearIn(stack) as Armed) - of(bare)
  return { gain: gainText(bare, stat, more), isWorse: isWorse(stat, more) }
}
