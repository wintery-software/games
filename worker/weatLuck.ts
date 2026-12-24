// The luck there is in Weat's world (src/weat/luck.ts), as set on its admin page (WeatAdminLuck.tsx), on a local server
// only (DEV_ORIGINS), by its admins (admin.ts): the rules it goes by, or one it stays at. The world itself keeps them
// (weat.ts), and they hold at once for everyone there. What it changes to by its rules is in the audit log too, as done by
// the site itself (weat.ts, `tellLuck`).
//
//   GET /api/weat/luck    { set, policy, version, now, last, facts, forecast, canEdit }: what it is set to, null while it
//                         goes by the rules; the rules; which setting that is; what luck is now; and what the page
//                         reckons what is to come from
//   PUT /api/weat/luck    { set, policy, version }: the same but the forecast; 400 if it is none (luckPolicy.ts), 409 if
//                         it was set anew since that version, 403 for anyone who may not, 404 on the site
//
// `?area=`: of another area than the one all play in.

import { FIRST_AREA } from '../src/weat/grid'
import { FIRST_POLICY, isLuckSet, type LuckFacts, type LuckLast, type LuckMade, type LuckPolicy, type LuckRule, type LuckSet } from '../src/weat/luck'
import { policyFrom, ruleName } from '../src/weat/luckPolicy'
import { type Forecast, FORECAST_URL, forecastFrom } from '../src/weat/weather'
import { isAdmin, type AdminEnv } from './admin'
import { type Act, actOf, type Entry, entriesBetween, noReason } from './audit'
import type { User } from './auth'

export type LuckNow = { set: LuckSet; policy: LuckPolicy; version: number; now: number; last: LuckLast; facts: LuckFacts }
export type LuckAsk = Pick<LuckNow, 'set' | 'policy' | 'version'>
/** An area of the world, as far as luck goes. */
export type LuckArea = { luck(): Promise<LuckNow>; setLuck(ask: LuckAsk, act: Act): Promise<LuckNow | null> }

const FORECAST_EVERY_MS = 3600_000
const FORECAST_WAIT_MS = 5000
let forecast: { at: number; hours: Forecast } = { at: 0, hours: [] }
/** The weather of the days to come, asked for once an hour; as last heard, or none, while there is no answer. */
async function forecastNow(): Promise<Forecast> {
  if (Date.now() - forecast.at < FORECAST_EVERY_MS) return forecast.hours
  try {
    const answer = await fetch(FORECAST_URL, { signal: AbortSignal.timeout(FORECAST_WAIT_MS) })
    const hours = answer.ok ? forecastFrom(await answer.json()) : []
    if (hours.length) forecast = { at: Date.now(), hours }
  } catch (e) {
    console.warn('forecast:', e)
  }
  return forecast.hours
}

const percentOf = (luck: number | null | undefined) => (luck === null || luck === undefined ? null : Math.round(luck * 1000) / 10)
/** What of a rule may be another, and which it is in order. */
const fieldsOf = ({ id: _, ...rule }: LuckRule, i: number) => ({ order: i + 1, ...Object.fromEntries(Object.entries(rule).map(([k, v]) => [k, Array.isArray(v) ? JSON.stringify(v) : typeof v === 'boolean' ? +v : v])) }) as Record<string, string | number>
/** What differs between two settings: of all, and of each rule (`id/name`). In percent. */
function between(was: Pick<LuckAsk, 'set' | 'policy'>, now: Pick<LuckAsk, 'set' | 'policy'>): Entry[] {
  const all = ({ set, policy: { low, high } }: Pick<LuckAsk, 'set' | 'policy'>) => ({ set: percentOf(set), low, high })
  const at = (rules: readonly LuckRule[], id: string) => rules.findIndex((r) => r.id === id)
  const [old, rules] = [was.policy.rules, now.policy.rules]
  return [
    ...entriesBetween('luck', '', all(was), all(now)),
    ...[...rules, ...old.filter((r) => at(rules, r.id) < 0)].flatMap((rule) => {
      const [i, j] = [at(old, rule.id), at(rules, rule.id)]
      return entriesBetween('luck', `${rule.id}/${ruleName(rule)}`, i < 0 ? {} : fieldsOf(old[i], i), j < 0 ? {} : fieldsOf(rules[j], j))
    }),
  ]
}
/** What an admin has set anew, for the audit log; what is as by default again, as restored. */
export function luckEntries(was: Pick<LuckAsk, 'set' | 'policy'>, now: Pick<LuckAsk, 'set' | 'policy'>): Entry[] {
  const first = { set: null, policy: FIRST_POLICY }
  const isChanged = new Set(between(first, now).map((e) => `${e.object}/${e.attribute}`))
  const isPreset = (e: Entry) => !isChanged.has(`${e.object}/${e.attribute}`) && (e.after !== null || e.attribute === 'set')
  return between(was, now).map((e) => (isPreset(e) ? { ...e, action: 'restore' } : e))
}
/** What it has changed to by itself, and by which rules. */
export const luckNowEntry = (was: number | undefined, now: number): Entry => ({ action: 'update', type: 'luck', object: '', attribute: 'now', before: percentOf(was), after: percentOf(now) })
export const luckReason = ({ rules }: LuckPolicy, { steps }: LuckMade) => steps.flatMap((s, i) => (s.by ? [ruleName(rules[i])] : [])).join('、') || '无生效规则'

/** Luck's answer to `request`, or null if it is not its own. */
export async function handleWeatLuck(request: Request, env: AdminEnv, user: User, areaOf: (name: string) => LuckArea): Promise<Response | null> {
  const url = new URL(request.url)
  if (url.pathname !== '/api/weat/luck') return null
  if (!env.DEV_ORIGINS || !['GET', 'PUT'].includes(request.method)) return new Response('Not found', { status: 404 })
  const name = url.searchParams.get('area') ?? FIRST_AREA
  if (!/^[a-z0-9-]{1,24}$/.test(name)) return Response.json({ error: 'area' }, { status: 400 })
  const canEdit = await isAdmin(env, user)
  if (request.method === 'GET') {
    const [luck, hours] = await Promise.all([areaOf(name).luck(), canEdit ? forecastNow() : []])
    return Response.json({ ...luck, forecast: hours, canEdit })
  }
  if (!canEdit) return Response.json({ error: 'admin' }, { status: 403 })
  const sent = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const policy = policyFrom(sent.policy)
  if (!isLuckSet(sent.set) || !policy || !Number.isInteger(sent.version)) return Response.json({ error: 'luck' }, { status: 400 })
  const ask = { set: sent.set, policy, version: sent.version as number }
  const act = await actOf(request, env, user)
  if (!act) return noReason()
  const now = await areaOf(name).setLuck(ask, act)
  return now ? Response.json(now) : Response.json({ error: 'stale' }, { status: 409 })
}
