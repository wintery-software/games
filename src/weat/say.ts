// What the things in Weat's tables are called, in the player's language (src/i18n, weat/names.ts): for the page alone,
// while drawing. The tables themselves hold no names, and the server says keys (`said`).

import type { ReactNode } from 'react'

import { listOf, t, textOf } from '@/i18n'
import { affixGives, boundsOf, STUN_S, type AffixId } from './affixes'
import type { AttributeKind } from './attributes'
import type { WearPlace } from './clothes'
import type { CodexSection } from './codex'
import { effectOf, type EffectKind } from './effectKinds'
import { gearOf, isGraded, type Gear, type GearKind, type Stack } from './gear'
import type { Fixture } from './rooms'
import { placeOfId } from './rooms/all'
import type { Shelf } from './shops'
import type { Quality } from './quality'
import type { ZombieKind } from './zombies'

export const gearName = (kind: GearKind) => t(`weat.gear.${kind}`)
export const effectName = (kind: EffectKind) => t(`weat.effect.${kind}`)
export const zombieName = (kind: ZombieKind) => t(`weat.zombie.${kind}`)
export const attributeName = (kind: AttributeKind) => t(`weat.attribute.${kind}`)
export const wearName = (place: WearPlace) => t(`weat.wear.${place}`)
export const kindName = (kind: Shelf | CodexSection['key']) => t(`weat.kind.${kind}`)
export const affixName = (id: AffixId) => t(`weat.affix.${id}.name`)
export const cityName = (city: string) => (t.has(`weat.city.${city}`) ? t(`weat.city.${city}` as 'weat.city.San Jose') : city)
/** A place's: its own, as on its sign, or what it is called here. */
export function placeName(id: string): string {
  const key = `weat.place.${id}`
  return t.has(key) ? t(key as 'weat.place.aid') : (placeOfId(id)?.name ?? '')
}
/** What a thing in a room, or a door, is called. */
export const thingName = ({ name, place }: Pick<Fixture, 'name' | 'place'>) => (place ? placeName(place) : name ? textOf([name]) : '')

/** Of a graded thing, the word before its name; the plainest has one too. */
const qualityWord = (is: Gear['is'], q: Quality) => t(`weat.${is === 'food' ? 'foodQuality' : 'quality'}.${q}`)
/** (Two words stand apart, but for two Chinese ones.) */
const LATIN_END = /[\x21-\x7e]$/
const LATIN_START = /^[\x21-\x7e]/
/** A thing's name in two: its quality's word, which alone has the quality's colour ('' for the plainest), and all after it. */
export function namePartsOf({ kind, q }: Pick<Stack, 'kind' | 'q'>): [word: string, rest: string] {
  const name = gearName(kind)
  if (!q || !isGraded(kind)) return ['', name]
  const word = qualityWord(gearOf(kind).is, q)
  return [word, LATIN_END.test(word) || LATIN_START.test(name) ? ` ${name}` : name]
}
export const stackName = (stack: Pick<Stack, 'kind' | 'q'>) => namePartsOf(stack).join('')

const MINUTE_S = 60
const share = (v: number) => `${Math.round(v * 100)}%`
/** So much of an affix; none told: between which bounds. */
function amountOf(id: AffixId, by?: number) {
  const { from, to, step } = boundsOf(id)
  if (step) return by === undefined ? `${from}~${to}` : `${by}`
  return by === undefined ? `${Math.round(from * 100)}~${share(to)}` : share(by)
}
/** What an affix does, its numbers as values; with no `by`, between which bounds. */
export const affixText = (id: AffixId, is: Gear['is'], by?: number): ReactNode =>
  t.rich(id === 'quick' && is === 'gun' ? 'weat.affix.quick.doesOfGun' : `weat.affix.${id}.does`, { n: amountOf(id, by), seconds: STUN_S, minutes: (affixGives(id).s ?? 0) / MINUTE_S })

/** What an effect does more or less of, by so much, or between two bounds: of what, and how much; null: none of that. */
export function powerFact(kind: EffectKind, by: number | readonly [number, number]): readonly [of: string, many: string] | null {
  const { power, keepsOff } = effectOf(kind)
  if (keepsOff) return [t('weat.fact.immuneTo'), listOf(keepsOff.map((k) => effectName(k as EffectKind)))]
  if (!power) return null
  const many = (v: number) => (power.unit === '%' ? Math.round(v * 100) : v)
  return [textOf([power.of]), `${power.sign}${typeof by === 'number' ? many(by) : by.map(many).join('~')}${power.unit}`]
}
