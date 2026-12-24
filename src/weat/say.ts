// What the things in Weat's tables are called, in the player's language (src/i18n, weat/names.ts): for the page alone,
// while drawing. The tables themselves hold no names, and the server says keys (`said`).

import { listOf, localeNow, t, textOf } from '@/i18n'
import type { Locale } from '@/i18n/locales'
import { byName, inGroups } from '@/shared/nameOrder'
import type { AffixId } from './affixes'
import type { AttributeKind } from './attributes'
import { type BikeKind, bikeOf } from './bikes'
import { carName } from './carNames'
import { type TaxiKind, taxiOf } from './cars'
import type { WearPlace } from './clothes'
import type { CodexSection } from './codex'
import type { Doing } from './doings'
import { effectOf, type EffectKind } from './effectKinds'
import { gearOf, isGraded, type Gear, type GearKind, type Stack } from './gear'
import { GEAR_GROUPS, type GearGroup, gearGroupOf, isArmGroup } from './gearGroups'
import { type Landmark, landmarksOf } from './landmarks'
import type { Cause } from './net'
import type { Fixture } from './rooms'
import { placeOfId } from './rooms/all'
import { hoursText, isAllDay, isSuspended, nextOpenAt, openHoursAt } from './hours'
import { givenName, namesIn } from './shopNames'
import { shopOf, type Shelf } from './shops'
import type { Quality } from './quality'
import type { Category } from './weaponAffixes'
import type { WeatherKind } from './weather'
import type { RobotKind } from './robots'

namesIn(localeNow)

export const gearName = (kind: GearKind) => t(`weat.gear.${kind}`)
/** What a thing weighs (kg), where there is room for a number alone: to the 0.1 kg the load is told in, always with its decimal, which tells it from a count; what is lighter, in one figure. */
export const weightText = (kg: number) => (kg >= 0.1 ? kg.toFixed(1) : `${+kg.toPrecision(1)}`)
export const effectName = (kind: EffectKind) => t(`weat.effect.${kind}`)
export const robotName = (kind: RobotKind) => t(`weat.robot.${kind}`)
export const taxiName = (kind: TaxiKind) => t(`weat.taxi.${kind}`)
export const bikeName = (kind: BikeKind) => t(`weat.bike.${kind}`)
export const attributeName = (kind: AttributeKind) => t(`weat.attribute.${kind}`)
export const weatherName = (kind: WeatherKind) => t(`weat.weather.${kind}`)
export const wearName = (place: WearPlace) => t(`weat.wear.${place}`)
export const kindName = (kind: Shelf | CodexSection['key']) => t(`weat.kind.${kind}`)
export const groupName = (group: GearGroup) => (isArmGroup(group) ? t(`weat.gearGroup.${group}`) : kindName(group))
export const affixName = (id: AffixId) => t(`weat.affix.${id}`)
export const categoryName = (category: Category) => t(`weat.category.${category}`)
/** A place's: what an admin named it, its own, as on its sign, or what it is called here. */
export function placeName(id: string): string {
  const given = givenName(id)
  if (given) return given
  const key = `weat.place.${id}`
  return t.has(key) ? t(key as 'weat.place.aid') : (placeOfId(id)?.name ?? '')
}
/** Of what one drives or rides, by its look: a car's own, the same in every language; a taxi and what has two wheels go by what they are. */
export function vehicleName(look: number): string {
  const [taxi, bike] = [taxiOf(look), bikeOf(look)]
  return carName(look) ?? (bike ? bikeName(bike) : taxi ? taxiName(taxi) : '')
}
/** Things of any sort as they are listed: by their names in the player's language. */
export const named = <T>(all: readonly T[], nameOf: (one: T) => string) => byName(all, nameOf, localeNow())
/** Gear as it is listed: in its groups (gearGroups.ts), and by name in each. */
export const gearGrouped = <K extends GearKind>(kinds: readonly K[]) => inGroups(kinds, gearGroupOf, GEAR_GROUPS, gearName, localeNow()).map(({ group, all }) => ({ name: groupName(group), kinds: all }))
export const gearListed = <K extends GearKind>(kinds: readonly K[]) => gearGrouped(kinds).flatMap((g) => g.kinds)
/** What may be done at a thing (doings.ts). */
export const doingName = ({ name, values }: Doing) => textOf([name, values])
/** Several of them, in a row; of many, the first. */
export const doingNames = (doings: readonly Doing[]) => [...doings.slice(0, doings.length > 3 ? 1 : 3).map(doingName), ...(doings.length > 3 ? ['…'] : [])].join(' / ')
/** The places on the map of one who lives there, by the names they have in the player's language where they have none of their own. */
export const placesOnMap = (flat: string | null): readonly Landmark[] => landmarksOf(flat).map((l) => ({ ...l, name: givenName(l.id) ?? l.name ?? (placeName(l.id) || undefined) }))
/** One of the world's own people, by their id (game.ts `newFolk`); null: a player. */
export function folkName(id: string): string | null {
  const of = /^(staff|driver|guard) /.exec(id)?.[1] as 'staff' | 'driver' | 'guard' | undefined
  return of ? t(`weat.folk.${of}`) : null
}
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const
/** What a shop's door tells: its hours as it is open, or when it opens next; null: it is no shop's. */
export function hoursAtDoor(id: string | undefined, ms: number): string | null {
  if (!shopOf(id)) return null
  const hours = openHoursAt(id!, ms)
  if (hours) return isAllDay(hours) ? t('weat.hours.allDay') : hoursText(hours)
  if (isSuspended(id!)) return t('weat.hours.suspended')
  const next = nextOpenAt(id!, ms)
  if (!next) return t('weat.hours.closed')
  const { inDays, day, time } = next
  return inDays ? t('weat.hours.opensOn', { day: inDays === 1 ? t('weat.hours.tomorrow') : t(`weat.hours.day.${DAYS[day]}`), time }) : t('weat.hours.opensAt', { time })
}
/** What a thing in a room, or a door, is called. */
export const thingName = ({ name, place }: Pick<Fixture, 'name' | 'place'>) => (place ? placeName(place) : name ? textOf([name]) : '')

/** Of a graded thing, the word before its name; the plainest has one too. */
export const qualityWord = (is: Gear['is'], q: Quality) => t(`weat.${is === 'food' ? 'foodQuality' : 'quality'}.${q}`)
/** (Two words stand apart, but for two Chinese or Japanese ones.) */
const SPACED = String.raw`[\x21-\x7e\u00c0-\u024f\uac00-\ud7a3]`
const SPACED_END = new RegExp(`${SPACED}$`)
const SPACED_START = new RegExp(`^${SPACED}`)
/** Where the quality's word comes after the name. */
const WORD_LAST: readonly Locale[] = ['es']
/** A thing's name in three: what is before its quality's word, the word, which alone has the quality's colour ('' for the plainest), and what is after it. */
export function namePartsOf({ kind, q }: Pick<Stack, 'kind' | 'q'>): [before: string, word: string, after: string] {
  const name = gearName(kind)
  if (!q || !isGraded(kind)) return ['', '', name]
  const word = qualityWord(gearOf(kind).is, q)
  if (WORD_LAST.includes(localeNow())) return [`${name} `, word, '']
  return ['', word, SPACED_END.test(word) || SPACED_START.test(name) ? ` ${name}` : name]
}
export const stackName = (stack: Pick<Stack, 'kind' | 'q'>) => namePartsOf(stack).join('')

/** What an effect does more or less of, by so much, or between two bounds: of what, and how much; null: none of that. */
export function powerFact(kind: EffectKind, by: number | readonly [number, number]): readonly [of: string, many: string] | null {
  const { power, keepsOff } = effectOf(kind)
  if (keepsOff) return [t('weat.fact.immuneTo'), listOf(keepsOff.map((k) => effectName(k as EffectKind)))]
  if (!power) return null
  const many = (v: number) => (power.unit === '%' ? Math.round(v * 100) : v)
  return [textOf([power.of]), `${power.sign}${typeof by === 'number' ? many(by) : by.map(many).join('~')}${power.unit}`]
}
/** What `id` fell to, by its name alone; `me`: the player at this page. */
export function causeText({ what, by, kind, effect }: Cause, id: string, me?: string) {
  if (what === 'robot') return kind ? robotName(kind) : t('weat.cause.robot')
  if (what === 'car' || what === 'carBlast') return t('weat.cause.car')
  if (what === 'effect') return effect ? effectName(effect) : t('weat.cause.wounds')
  if (by) return by.id === id ? t('weat.cause.self') : by.id === me ? t('weat.cause.you') : (folkName(by.id) ?? by.name)
  return t(`weat.cause.${what === 'cannon' ? 'machine' : what === 'fall' || what === 'powder' ? what : 'bomb'}`)
}
