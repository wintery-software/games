// Luck: how much likelier than of itself what is left to chance at the workbench succeeds (forge.ts), the same for all
// the world. It goes by rules, one after another, each of which does something to what those before it came to: so much
// on some festivals, in some weather, at some hours, by chance, by a formula, for a while. Or it stays as an admin has
// set it, whatever they say. Both are set on the admin page (WeatAdminLuck.tsx; worker/weatLuck.ts), which reckons what
// is to come with the same code as the server.

import { FESTIVAL_KEYS, isFestival, type Festival } from './festivals'
import { formulaOf, type Formula, type Values } from './formula'
import { hash } from './land'
import { clockAt, isNight, sunHeight, type Clock } from './sun'
import { type Forecast, WEATHER_KEYS, type Weather, type WeatherKind } from './weather'

/** It is reckoned anew so often, on the clock, and at no other time. */
export const LUCK_EVERY_MS = 10 * 60_000
/** It is never more than so much, for better or worse; no more does a rule give. In hundredths, as all here but what comes of it. */
export const PERCENT_MOST = 50

/** What an admin set it to, a share; null: it goes by the rules. */
export type LuckSet = number | null
export const isLuckSet = (v: unknown): v is LuckSet => v === null || (typeof v === 'number' && Math.abs(v) <= PERCENT_MOST / 100 && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6)

/** What a rule does with what those before it came to: adds to it; makes it so much more or less of itself; takes the higher of the two; or takes its place. */
export const JOINS = ['add', 'times', 'most', 'over'] as const
export type Join = (typeof JOINS)[number]
/** By chance it is another every so many hours. */
export const RANDOM_HOURS = [1, 2, 3, 6, 12, 24] as const
/** When it gives `percent`; `random` one between two, `formula` what comes of it. Times are those of the clocks there: `08:00`, `2026-12-24T18:00`; a day of each year is 1225. */
export type RuleKinds = {
  fixed: { percent: number }
  festival: { percent: number; festivals: Festival[]; days: number[] }
  weather: { percent: number; weathers: WeatherKind[] }
  hours: { percent: number; when: 'day' | 'night' | 'hours'; from: string; to: string }
  random: { low: number; high: number; hours: number; seed: number }
  formula: { text: string }
  event: { percent: number; from: string; to: string }
}
export type RuleKind = keyof RuleKinds
export type RuleOf<K extends RuleKind> = { id: string; name: string; isOn: boolean; join: Join; kind: K } & RuleKinds[K]
export type LuckRule = { [K in RuleKind]: RuleOf<K> }[RuleKind]
/** The rules, in order, and the bounds of what comes of them all. */
export type LuckPolicy = { rules: LuckRule[]; low: number; high: number }

/** What it goes by until it is first set: a little either way, another every few hours. */
export const FIRST_POLICY: LuckPolicy = { rules: [{ id: 'first', name: '', isOn: true, join: 'add', kind: 'random', low: -10, high: 10, hours: 6, seed: 77 }], low: -PERCENT_MOST, high: PERCENT_MOST }

/** What is so at a time (ms) that rules go by. */
export type LuckFacts = { at: number; weather: Weather; online: number; killsToday: number }

// ── What a formula may ask for ──

const HOUR_MS = 3600_000
/** A new moon (2000-01-06 18:14 UTC), and how long it is to the next. */
const NEW_MOON_MS = Date.UTC(2000, 0, 6, 18, 14)
const MONTH_MS = 29.530588853 * 24 * HOUR_MS
/** How much of the moon is lit, from 0, new, to 1, full. */
export const moonAt = (ms: number) => (1 - Math.cos((2 * Math.PI * (ms - NEW_MOON_MS)) / MONTH_MS)) / 2

export const VARIABLES = ['hour', 'minute', 'weekday', 'month', 'day', 'isWeekend', 'isHoliday', 'isNight', 'sun', 'moon', 'weather', 'temperature', 'wind', 'cloud', 'rainfall', 'online', 'killsToday', 'random', 'luck'] as const
export type Variable = (typeof VARIABLES)[number]
/** What is not known of a time to come: held to be as it is now. */
export const HELD_VARIABLES: readonly Variable[] = ['online', 'killsToday']
const NAMES: ReadonlySet<string> = new Set([...VARIABLES, ...WEATHER_KEYS])
const RANDOM_SEED = 1201

type Then = LuckFacts & { clock: Clock }
/** The turn of the clock a time is in: what holds at its beginning holds for all of it. */
const thenOf = (facts: LuckFacts): Then => {
  const at = Math.floor(facts.at / LUCK_EVERY_MS) * LUCK_EVERY_MS
  return { ...facts, at, clock: clockAt(at) }
}
/** What a formula would find then, with the rules before it having come to `luck`. */
export const variablesNow = (facts: LuckFacts, luck: number) => variablesOf(thenOf(facts), luck)
const variablesOf = ({ at, weather, online, killsToday, clock }: Then, luck: number): Record<Variable, number> => ({
  hour: clock.hour, minute: clock.minute, weekday: clock.weekday, month: clock.month, day: clock.day,
  isWeekend: +(clock.weekday > 5), isHoliday: +FESTIVAL_KEYS.some((f) => isFestival(f, clock)), isNight: +isNight(at), sun: sunHeight(at), moon: moonAt(at),
  weather: WEATHER_KEYS.indexOf(weather.kind), temperature: weather.temperature, wind: Math.hypot(...weather.wind), cloud: weather.cloud, rainfall: weather.fall,
  online, killsToday, random: hash(Math.floor(at / HOUR_MS), RANDOM_SEED), luck,
})
/** (The weathers by name: `weather == rain`.) */
const WEATHERS: Values = Object.fromEntries(WEATHER_KEYS.map((k, i) => [k, i]))

const READ_MOST = 100
const read = new Map<string, ReturnType<typeof formulaOf>>()
/** A luck formula as written, or what is wrong with it. */
export function luckFormula(text: string): ReturnType<typeof formulaOf> {
  const known = read.get(text)
  if (known) return known
  const made = formulaOf(text, NAMES)
  if (read.size >= READ_MOST) read.clear()
  read.set(text, made)
  return made
}
export const isFormula = (f: ReturnType<typeof formulaOf>): f is Formula => !('error' in f)

// ── What comes of the rules ──

/** Midnight there, winter's time: what changes by chance changes on its hours. */
const MIDNIGHT_MS = 8 * HOUR_MS
const two = (n: number) => `${n}`.padStart(2, '0')
/** A clock as it is written in a rule. */
export const stampOf = (c: Clock) => `${c.year}-${two(c.month)}-${two(c.day)}T${two(c.hour)}:${two(c.minute)}`
/** From one time of day to another, over midnight too; the same twice is all day. */
const isBetween = (now: string, from: string, to: string) => (from < to ? now >= from && now < to : now >= from || now < to)

/** What a rule gives then; null: nothing, it is not its time; NaN: what is no number came of its formula. */
function givenBy(rule: LuckRule, then: Then, luck: number): number | null {
  const { clock } = then
  switch (rule.kind) {
    case 'fixed':
      return rule.percent
    case 'festival':
      return rule.days.includes(clock.month * 100 + clock.day) || rule.festivals.some((f) => isFestival(f, clock)) ? rule.percent : null
    case 'weather':
      return rule.weathers.includes(then.weather.kind) ? rule.percent : null
    case 'hours':
      return (rule.when === 'hours' ? isBetween(stampOf(clock).slice(11), rule.from, rule.to) : isNight(then.at) === (rule.when === 'night')) ? rule.percent : null
    case 'random':
      return rule.low + Math.round(hash(Math.floor((then.at - MIDNIGHT_MS) / (rule.hours * HOUR_MS)), rule.seed) * (rule.high - rule.low))
    case 'event': {
      const now = stampOf(clock)
      return now >= rule.from && now < rule.to ? rule.percent : null
    }
    case 'formula': {
      const formula = luckFormula(rule.text)
      return isFormula(formula) ? formula.run({ ...WEATHERS, ...variablesOf(then, luck) }) : NaN
    }
  }
}
const joined = (join: Join, luck: number, by: number) => (join === 'add' ? luck + by : join === 'times' ? luck * (1 + by / 100) : join === 'most' ? Math.max(luck, by) : by)
const within = (v: number, low: number, high: number) => Math.min(high, Math.max(low, v))

/** What a rule did: what it gave (null: nothing), by how much luck changed with it, and whether that is what its formula last came to, no number having come of it now. */
export type LuckStep = { id: string; gave: number | null; by: number; isOld: boolean }
/** What each formula last came to, by its rule's id. */
export type LuckLast = Record<string, number>
/** `luck`: a share, as all go by it. `sum`: before the bounds. */
export type LuckMade = { luck: number; sum: number; steps: LuckStep[]; last: LuckLast }

export function luckBy({ rules, low, high }: LuckPolicy, facts: LuckFacts, was: LuckLast = {}): LuckMade {
  const then = thenOf(facts)
  const last: LuckLast = {}
  let sum = 0
  const steps = rules.map((rule): LuckStep => {
    const came = rule.isOn ? givenBy(rule, then, sum) : null
    const isOld = came !== null && !Number.isFinite(came)
    const gave = isOld ? (was[rule.id] ?? null) : came === null ? null : within(came, -PERCENT_MOST, PERCENT_MOST)
    if (rule.kind === 'formula') {
      const kept = gave ?? was[rule.id]
      if (kept !== undefined) last[rule.id] = kept
    }
    const next = gave === null ? sum : joined(rule.join, sum, gave)
    const by = next - sum
    sum = next
    return { id: rule.id, gave, by, isOld }
  })
  return { luck: (Math.round(within(sum, low, high)) + 0) / 100, sum, steps, last }
}

/** What it will come to, now and every `everyMs` for so many hours: by the weather foretold, and with as many online, and killed, as now. */
export function luckAhead(policy: LuckPolicy, facts: LuckFacts, forecast: Forecast, was: LuckLast, hours: number, everyMs = LUCK_EVERY_MS): (LuckMade & { at: number })[] {
  const from = Math.floor(facts.at / everyMs) * everyMs
  let last = was
  let i = -1
  return Array.from({ length: (hours * HOUR_MS) / everyMs + 1 }, (_, n) => {
    const at = n ? from + n * everyMs : facts.at
    while (i + 1 < forecast.length && forecast[i + 1].at <= at) i++
    // (Within this hour, what is and not what was foretold.)
    const weather = i >= 0 && forecast[i].at > facts.at ? forecast[i].weather : facts.weather
    const made = luckBy(policy, { ...facts, at, weather }, last)
    last = made.last
    return { ...made, at }
  })
}
