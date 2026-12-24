// Who was killed by whom, and with what, as it is told in a corner of the screen (components/WeatKills.tsx): the killer at
// the left, what they did it with, and the one killed at the right; of a death of one's own doing, or of no one's, only
// what it was and whose. Which of them a player is told of, and how many lines there are at once, is all here.
//
// Told of: every player's death, wherever they are; of robots and of the world's own people, only those the player or their
// team kills: there are far too many of them.

import { t } from '@/i18n'
import type { EffectKind } from './effectKinds'
import type { GearKind } from './gear'
import type { KillIcon } from './killIcons'
import type { Means } from './net'
import { robotOf, type RobotKind } from './robots'
import { causeText, gearName, robotName } from './say'

/** `side`: the player at this page, one of their team, another player, or none of those: a robot, one of the world's own people. */
export type Who = { id: string; name: string; side: 'me' | 'mate' | 'player' | 'none' }
export type Kill = { by: Who | null; of: Who & { robot?: RobotKind }; means: Means }

/** `by`: whose doing it was; a robot's own is read from what is told of it. */
export function killOf(by: Who | null, of: Kill['of'], means: Means): Kill {
  return { by: by ?? (means.what === 'robot' && means.kind ? { id: means.kind, name: robotName(means.kind), side: 'none' } : null), of, means }
}
const isOurs = (who: Who | null) => who?.side === 'me' || who?.side === 'mate'
const isPlayer = (who: Who) => who.side !== 'none'
export const isTold = ({ by, of }: Kill) => isPlayer(of) || isOurs(by)
/** The player at this page is in it: they did it, or it was done to them. */
export const partOf = ({ by, of }: Kill): 'killed' | 'did' | null => (of.side === 'me' ? 'killed' : by?.side === 'me' ? 'did' : null)
/** Who stands at the left: no one, where it was their own doing. */
export const killerOf = ({ by, of }: Kill) => (by && by.id !== of.id ? by : null)

/** What the line shows it was done with: a weapon, by its model; a picture of killIcons.ts; or what they were under. */
export type With = { weapon: GearKind } | { icon: KillIcon } | { effect: EffectKind }
export function withWhat({ by, of, means: { what, gear, kind, effect } }: Kill): With {
  if (what === 'player') return by?.id === of.id ? { icon: 'self' } : gear ? { weapon: gear } : { icon: 'fists' }
  if (what === 'effect') return effect ? { effect } : { icon: 'self' }
  if (what === 'robot') {
    const { burst, sprayR } = kind ? robotOf(kind) : {}
    return { icon: burst ? 'blast' : sprayR ? 'spray' : 'strike' }
  }
  return { icon: what === 'car' || what === 'fall' ? what : 'blast' }
}

/** The line in words, for who hears it read. */
export function killText(kill: Kill): string {
  const { of, means } = kill
  const { name } = of
  const by = killerOf(kill)
  if (!by) {
    if (means.what === 'effect') return t('weat.died.ofEffect', { name, cause: causeText({ ...means, by: null }, '') })
    if (means.what === 'fall') return t('weat.died.fell', { name })
    return kill.by ? t('weat.died.bySelf', { name }) : t('weat.died.byThing', { name, by: causeText({ ...means, by: null }, '') })
  }
  if (means.what === 'robot') return t('weat.died.byThing', { name, by: by.name })
  if (means.what === 'player' && !means.gear) return t('weat.died.byPlayer', { name, by: by.name })
  return t('weat.died.byWith', { name, by: by.name, how: means.gear ? gearName(means.gear) : causeText({ ...means, by: null }, '') })
}

/** So many lines at the most, and each there for so long (ms): the player's own half as long again. */
export const LINES_MOST = 5
const SHOWN_MS = 5000
const OWN_MS = 7500

/** `n`: so many robots of that kind, killed one soon after another in that way. `until`: when it goes (ms). */
export type Line = { key: number; kill: Kill; n: number; until: number }
/** What of two lines must be alike for them to be one: robots of a kind, by the same hand, with the same thing. A player has a line of their own. */
const sortOf = (kill: Kill) => (kill.of.robot && kill.by ? [kill.by.id, kill.of.robot, kill.means.is, JSON.stringify(withWhat(kill))].join() : null)
/** Which line goes first where there are too many: one of a robot, and one the player has no part in. */
const worthOf = ({ kill }: Line) => (isPlayer(kill.of) ? 1 : 0) + (partOf(kill) ? 1 : 0)

let keys = 0
/** The lines with one more at the foot; or, of a robot like one told of just now, that line's number one more. */
export function withKill(lines: readonly Line[], kill: Kill, now: number, most = LINES_MOST): Line[] {
  const until = now + (partOf(kill) ? OWN_MS : SHOWN_MS)
  const left = linesAt(lines, now)
  const sort = sortOf(kill)
  if (sort && left.some((l) => sortOf(l.kill) === sort)) return left.map((l) => (sortOf(l.kill) === sort ? { ...l, n: l.n + 1, until } : l))
  const all = [...left, { key: keys++, kill, n: 1, until }]
  while (all.length > most) {
    // (The new one stays, whatever it is worth, or it would never be seen.)
    const least = Math.min(...all.slice(0, -1).map(worthOf))
    all.splice(all.findIndex((l) => worthOf(l) === least), 1)
  }
  return all
}
export const linesAt = (lines: readonly Line[], now: number) => lines.filter((l) => l.until > now)
