// What WEAT, the alliance, asks of everyone together (the user, 2026-12-24): to bring back the power, the links (what telephones go by) and the network (the internet), and to
// train an open model to stand against The Creator. Four engineers give out the errands of it (errands.ts), which bring in no
// coins but points for their goal; a goal has stages, each of so many points from all players together. How many, and
// how many a player may add in a day, is in the database with the economy's numbers (economy.ts); so is what each has
// added (worker/weatAlliance.ts), and the server and every page are told how far it has come.
//
// What each stage does: the street lamps of some more zones burn by night (POWERED); what is said near by is heard
// farther off (`nearR`); each player may add more in a day (`dailyMost`); and the model has come one step further, which is only told.

import { said, type Said } from '../i18n/keys'
import DEFAULTS from './alliance.json'
import { type AllianceItem, type Economy, EVERYWHERE, valueOf } from './economy'
import type { Errand } from './errands'
import { dateAt } from './sun'
import { ZONE_IDS, type ZoneId, zoneOf } from './zones'

/** Each goal, and how many stages it has. */
export const GOALS = { power: 5, comms: 4, network: 4, training: 5 } as const
export type GoalId = keyof typeof GOALS
export const GOAL_IDS = Object.keys(GOALS) as GoalId[]
export const isGoal = (id: string): id is GoalId => Object.hasOwn(GOALS, id)

export type GoalPoints = Record<GoalId, number>
/** How far it all has come: the points of each goal; and what the model is called. */
export type Goals = { points: GoalPoints; model: string }
export const NO_POINTS: GoalPoints = { power: 0, comms: 0, network: 0, training: 0 }

export const stageItem = (goal: GoalId, stage: number) => `alliance/${goal}/${stage}` as AllianceItem
/** So many points each stage of a goal takes. (Not told of yet, none is ever done.) */
export const stagesOf = (goal: GoalId) => Array.from({ length: GOALS[goal] }, (_, i) => valueOf(stageItem(goal, i + 1)) ?? Infinity)
/** How many of a goal's stages are done, and how far the next is: `done` of `n` points; all done, the last, full. */
export function stageAt(goal: GoalId, points: number, stages: readonly number[] = stagesOf(goal)): { stage: number; done: number; n: number } {
  let left = points
  for (const [stage, n] of stages.entries()) {
    if (left < n) return { stage, done: left, n }
    left -= n
  }
  const last = stages[stages.length - 1]
  return { stage: stages.length, done: last, n: last }
}

/** The zones each stage of power lights, those about where players come in first. */
export const POWERED: readonly (readonly ZoneId[])[] = (
  [
    ['gateway', 'crossroads'],
    ['highline', 'station', 'police'],
    ['martin', 'reed', 'scott', 'benton', 'winchester'],
    ['saintJames', 'plaza', 'university', 'saratoga', 'kiely', 'bowers', 'pruneridge', 'stevensCreek'],
    ['airport', 'central', 'duane', 'bayshore', 'lawrence', 'lochinvar', 'oakmead', 'arques', 'montague', 'trimble', 'agnew', 'tasman', 'missionCollege', 'greatAmerica', 'patrickHenry'],
  ] satisfies ZoneId[][]
).map((stage: ZoneId[]) => stage.filter((id) => ZONE_IDS.includes(id)))
export const poweredAt = (stage: number): ReadonlySet<ZoneId> => new Set(POWERED.slice(0, stage).flat())

/** How far off what is said near by is heard with no links at all (m); and with so many stages of them. */
export const NEAR_R = 500
export const nearR = (stage: number) => NEAR_R + stage * (valueOf('alliance/chatMetres') ?? 0)

// ── What each player adds ──

export type ByGoal = Partial<GoalPoints>
/** What a player has added: on that day (by the clocks there), and in all. */
export type Gave = { day: string; today: ByGoal; all: ByGoal }
const sum = (by: ByGoal) => GOAL_IDS.reduce((n, goal) => n + (by[goal] ?? 0), 0)
/** How many points one may add in a day, with so many stages of the network. */
export const dailyMost = (stage: number) => (valueOf('alliance/dailyMost') ?? 0) + stage * (valueOf('alliance/networkMost') ?? 0)
export const todayOf = (gave: Gave | undefined, now: number) => (gave?.day === dateAt(now) ? sum(gave.today) : 0)
/** `most`: as many as they may (`dailyMost`). */
export const leftToday = (gave: Gave | undefined, now: number, most: number) => Math.max(0, most - todayOf(gave, now))
export function gaveMore(gave: Gave | undefined, goal: GoalId, points: number, now: number): Gave {
  const day = dateAt(now)
  const [today, all] = [gave?.day === day ? gave.today : {}, gave?.all ?? {}]
  return { day, today: { ...today, [goal]: (today[goal] ?? 0) + points }, all: { ...all, [goal]: (all[goal] ?? 0) + points } }
}
/** What an errand of theirs is worth. */
export const pointsFor = (is: Errand['is']) => (is === 'carry' ? 0 : (valueOf(`alliance/${is}`) ?? 0))

/** What a player has added to a goal in a day, all told: as it is kept until the database has it (which then has no less: weatAlliance.ts). */
export type Contribution = { id: string; goal: GoalId; day: string; points: number }
export const contributionKey = ({ id, goal, day }: Contribution) => `${id}/${goal}/${day}`

// ── What its admins are told (worker/weatAlliance.ts) ──

/** What the model is called unless an admin has given it another name. */
export const MODEL_DEFAULT = DEFAULTS.model
export const MODEL_MOST = 40
export type AllianceDay = { day: string } & GoalPoints
export type AlliancePlayer = { id: string; name: string | null; username: string | null; /** In the time asked for. */ lately: number } & GoalPoints
export const PLAYERS_PAGE = 20
/** `count`: of all who have added anything. */
export type AllianceNow = { model: string; points: GoalPoints; days: AllianceDay[]; count: number; canEdit: boolean }

// ── What everyone is told ──

export const STEPS = ['1', '2', '3', '4', '5'] as const
/** A stage is done, and what has come of it. */
export function stageSaid(goal: GoalId, stage: number, model: string): Said {
  if (goal === 'power') return said('weat.alliance.done.power', { stage, zones: POWERED[stage - 1].map((id) => zoneOf(id).name).join(' / ') })
  if (goal === 'comms') return said('weat.alliance.done.comms', { stage, metres: nearR(stage) })
  if (goal === 'network') return said('weat.alliance.done.network', { stage, n: dailyMost(stage) })
  return said('weat.alliance.done.training', { model, step: said(`weat.alliance.step.${STEPS[stage - 1]}`) })
}
/** What an admin has changed of it, from one economy to the next. */
export function allianceChanges(was: Economy, now: Economy): Said[] {
  const [a, b] = [was[EVERYWHERE], now[EVERYWHERE]]
  const isNew = (item: AllianceItem) => a?.[item] !== undefined && b?.[item] !== undefined && a[item] !== b[item]
  return [
    ...GOAL_IDS.filter((goal) => stagesOf(goal).some((_, i) => isNew(stageItem(goal, i + 1)))).map((goal) => said('weat.alliance.new.target', { goal: said(`weat.alliance.goal.${goal}`) })),
    ...((['alliance/gather', 'alliance/clear', 'alliance/scout'] as const).some(isNew) ? [said('weat.alliance.new.points')] : []),
    ...(isNew('alliance/dailyMost') ? [said('weat.alliance.new.daily', { n: b['alliance/dailyMost'] })] : []),
    ...(isNew('alliance/networkMost') ? [said('weat.alliance.new.network', { n: b['alliance/networkMost'] })] : []),
    ...(isNew('alliance/chatMetres') ? [said('weat.alliance.new.comms', { n: b['alliance/chatMetres'] })] : []),
  ]
}
