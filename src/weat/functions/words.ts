// The game's own words, in the Chinese the admin page is in: the server, which writes them in the log, has no player whose
// language they would be in.

import facts from '../../i18n/zh-CN/weat/facts'
import names from '../../i18n/zh-CN/weat/names'
import things from '../../i18n/zh-CN/weat/things'
import type { BikeKind } from '../bikes'
import { SOURCE_LOCALE } from '../../i18n/locales'
import { byName, inGroups } from '../../shared/nameOrder'
import { WEAPON_KINDS, type GearKind } from '../gear'
import type { AffixId } from '../affixes'
import { GEAR_GROUPS, type GearGroup, gearGroupOf, isArmGroup } from '../gearGroups'
import { GUNS, type GunKind } from '../guns'
import type { EffectKind } from '../effectKinds'
import type { Surgery } from '../medical'
import { QUALITIES } from '../quality'
import type { BoxKind } from '../loot'
import { ROBOT_KINDS, type RobotKind } from '../robots'
import { placeOfId } from '../rooms/all'
import { givenName } from '../shopNames'
import { type Armed, type StatId, statName } from '../weaponAffixes'
import type { Input } from './kinds'

export const gearWord = (kind: GearKind) => names.gear[kind]
/** What a number of a weapon's is called (weaponAffixes.ts); and what a part, or what is of a dish, is. */
export const statWord = (stat: StatId, is: Armed['is']) => facts.fact[statName(stat, is).slice('weat.fact.'.length) as keyof typeof facts.fact]
export const affixWord = (id: AffixId) => names.affix[id]
export const effectWord = (kind: EffectKind) => names.effect[kind]
/** (What a gender is given by is called the same for each.) */
export const surgeryWord = (what: Surgery) => `${things.surgery[what]}${what === 'female' ? '（男变女）' : what === 'male' ? '（女变男）' : ''}`
export const bikeWord = (kind: BikeKind) => names.bike[kind]
export const robotWord = (kind: RobotKind) => names.robot[kind]
export const boxWord = (kind: BoxKind) => names.thing[kind]
export const placeWord = (id: string) => givenName(id) ?? (names.place as Record<string, string>)[id] ?? placeOfId(id)?.name ?? id
export const QUALITY_WORDS: readonly string[] = QUALITIES.map((q) => names.quality[q])

const pick = (key: string, name: string, words: readonly string[], first = 0): Input => ({ key, name, first, options: words.map((word, value) => ({ value, name: word })) })
export const pickOf = pick
/** The same of what has no order of its own: listed by name, and the first of `words` first picked. */
export const pickNamed = (key: string, name: string, words: readonly string[], first = 0): Input => ({ key, name, first, options: byName(words.map((word, value) => ({ value, name: word })), (o) => o.name, SOURCE_LOCALE) })
const groupWord = (group: GearGroup) => (isArmGroup(group) ? names.gearGroup[group] : names.kind[group])
/** Gear to pick from, each by its place in `kinds`: in its groups, and by name in each. */
export const gearOptions = (kinds: readonly GearKind[]) => inGroups([...kinds.keys()], (i) => gearGroupOf(kinds[i]), GEAR_GROUPS, (i) => gearWord(kinds[i]), SOURCE_LOCALE).flatMap(({ group, all }) => all.map((value) => ({ value, name: gearWord(kinds[value]), group: groupWord(group) })))
export const pickGear = <K extends GearKind>(key: string, name: string, kinds: readonly K[], first: K): Input => ({ key, name, first: kinds.indexOf(first), options: gearOptions(kinds) })
/** What is tried with: which of the game's own things. */
export const ROBOT_INPUT = pickNamed('robot', '智械', ROBOT_KINDS.map(robotWord))
export const WEAPON_INPUT = pickGear('weapon', '武器', WEAPON_KINDS, 'bat')
export const GUN_KINDS = Object.keys(GUNS) as GunKind[]
export const gunInput = (first: GunKind) => pickGear('gun', '枪械', GUN_KINDS, first)
