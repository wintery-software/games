// The luck there is in Weat's world (src/weat/luck.ts), as set on its admin page (WeatAdminLuck.tsx), on a local server
// only (DEV_ORIGINS), by its admins (admin.ts): the rules it goes by, or one it stays at. The world itself keeps them
// (weat.ts), and they hold at once for everyone there. What it changes to by its rules is in the log too, as done by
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
import { isLuckSet, type LuckFacts, type LuckLast, type LuckMade, type LuckPolicy, type LuckSet } from '../src/weat/luck'
import { givesText, JOIN_NAMES, percentText, policyFrom, ruleName, whenText } from '../src/weat/luckPolicy'
import { type Forecast, FORECAST_URL, forecastFrom } from '../src/weat/weather'
import { logged } from './adminLog'
import { isAdmin, type AdminEnv } from './admin'
import type { User } from './auth'

export type LuckNow = { set: LuckSet; policy: LuckPolicy; version: number; now: number; last: LuckLast; facts: LuckFacts }
export type LuckAsk = Pick<LuckNow, 'set' | 'policy' | 'version'>
/** An area of the world, as far as luck goes. */
export type LuckArea = { luck(): Promise<LuckNow>; setLuck(ask: LuckAsk): Promise<LuckNow | null> }

class Stale extends Error {}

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

/** What it was set to, in words. */
const told = ({ set, policy }: LuckAsk) =>
  set !== null
    ? `手动 ${percentText(set * 100)}`
    : [...policy.rules.filter((r) => r.isOn).map((r) => `${ruleName(r)}（${[r.kind !== 'fixed' && whenText(r), givesText(r), r.join !== 'add' && JOIN_NAMES[r.join]].filter(Boolean).join('，')}）`), `范围 ${percentText(policy.low)} 至 ${percentText(policy.high)}`].join('；')

const inArea = (name: string | undefined) => (!name || name === FIRST_AREA ? '' : `（${name}）`)
/** What it changed to by itself, and by which rules, in words. */
export function changeTold(was: number | undefined, now: number, { rules }: LuckPolicy, { steps }: LuckMade, area: string | undefined) {
  const by = steps.flatMap((s, i) => (s.by ? [ruleName(rules[i])] : []))
  return `${was === undefined ? '' : `${percentText(was * 100)} → `}${percentText(now * 100)}${by.length ? `：${by.join('、')}` : ''}${inArea(area)}`
}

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
  const area = areaOf(name)
  const stale = () => Response.json({ error: 'stale' }, { status: 409 })
  if ((await area.luck()).version !== ask.version) return stale()
  const detail = told(ask) + inArea(name)
  try {
    return Response.json(
      await logged(env.DB, { by: user.id, task: 'luck', detail, at: Date.now() }, async () => {
        const now = await area.setLuck(ask)
        // (Set by another in between: it stays in the log as begun.)
        if (!now) throw new Stale()
        return now
      }),
    )
  } catch (e) {
    if (e instanceof Stale) return stale()
    throw e
  }
}
