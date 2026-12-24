// When the survival guide's new lines are translated (weatTranslation.ts): by themselves every so often, 24 hours unless
// an admin sets another time, and at once when one asks for it. Both are in the audit log (audit.ts), and what it translates,
// as done by the site itself; how it last went is on the admin page (WeatAdminTranslation.tsx).
//
// One object for all of it: its alarm is the schedule, which a restart of the server does not lose, and no two runs are at once.
//
//   GET  /api/weat/translation   Translation (src/weat/translation.ts)
//   POST /api/weat/translation   a TranslationAct: the same, as it is then; 400 if it is none
//
// For admins (403 for anyone else), on a local server only (404 on the site).

import { DurableObject } from 'cloudflare:workers'

import { type EveryHours, isEveryHours, type Schedule, type Translation } from '../src/weat/translation'
import { isAdmin, type AdminEnv } from './admin'
import { type Act, actOf, entriesBetween, noReason, pending, sendPending } from './audit'
import type { User } from './auth'
import { tipsNow, translate, type TranslationEnv, translationsOf } from './weatTranslation'

const HOUR_MS = 3_600_000
/** One not over after so long never will be: the server was stopped in it. */
const RUN_MOST_MS = 15 * 60_000

export interface TranslatorEnv extends AdminEnv, TranslationEnv {
  WEAT_TRANSLATOR: DurableObjectNamespace<WeatTranslator>
}
type Kept = Omit<Schedule, 'isRunning'> & { runningSince: number | null }
const seen = ({ runningSince, ...schedule }: Kept): Schedule => ({ ...schedule, isRunning: runningSince !== null })

export class WeatTranslator extends DurableObject<TranslatorEnv> {
  private async kept(): Promise<Kept> {
    return (await this.ctx.storage.get<Kept>('schedule')) ?? { everyHours: 24, nextAt: Date.now() + 24 * HOUR_MS, runningSince: null, last: null }
  }
  /** Keeps it, and wakes for what is next; and with it, why it was changed. */
  private async keep(kept: Kept, why: ReturnType<typeof pending> = {}): Promise<Schedule> {
    await this.ctx.storage.put({ schedule: kept, ...why })
    const at = kept.runningSince ?? kept.nextAt
    await (at === null ? this.ctx.storage.deleteAlarm() : this.ctx.storage.setAlarm(at))
    return seen(kept)
  }

  /** The schedule as it is now: begun if it never was, or was lost in a run. (There is no alarm while one runs.) */
  async schedule(): Promise<Schedule> {
    const kept = await this.kept()
    const isLost = kept.runningSince === null ? (await this.ctx.storage.getAlarm()) === null : Date.now() - kept.runningSince > RUN_MOST_MS
    return isLost ? this.keep({ ...kept, runningSince: null }) : seen(kept)
  }
  async setEvery(everyHours: EveryHours, act: Act): Promise<Schedule> {
    const was = await this.kept()
    const kept = { ...was, everyHours, nextAt: everyHours ? Date.now() + everyHours * HOUR_MS : null }
    const why = pending(act, entriesBetween('tip', '', { everyHours: was.everyHours }, { everyHours }))
    if (kept.runningSince === null) await this.keep(kept, why)
    // (Woken for when the run is over.)
    else await this.ctx.storage.put({ schedule: kept, ...why })
    await this.told()
    return seen(kept)
  }
  /** (What does not come through goes with the next.) */
  private told = () => sendPending(this.ctx.storage, this.env.DB).catch((e) => console.warn('audit:', e))
  /** Now, whoever asked goes on waiting or not: by the alarm, as at any other time. */
  async run(act: Act): Promise<Schedule> {
    const now = await this.schedule()
    if (now.isRunning) return now
    const begun = await this.keep({ ...(await this.kept()), runningSince: Date.now() }, pending(act, [{ action: 'run', type: 'tip', object: '', attribute: 'translate', before: null, after: 1 }]))
    await this.told()
    return begun
  }

  async alarm() {
    await this.told()
    const before = await this.kept()
    await this.ctx.storage.put('schedule', { ...before, runningSince: before.runningSince ?? Date.now() } satisfies Kept)
    const last = await translate(this.env).catch((e) => (console.warn('translation:', e), { at: Date.now(), done: 0, failed: 0, trouble: '翻译任务出错' }))
    // (As it is by then: another time may have been set meanwhile.)
    const { everyHours, nextAt } = await this.kept()
    const late = nextAt === null ? 0 : Math.max(0, Math.floor((Date.now() - nextAt) / (everyHours * HOUR_MS)) + 1)
    await this.keep({ everyHours, nextAt: nextAt === null ? null : nextAt + late * everyHours * HOUR_MS, runningSince: null, last })
  }
}

export const translatorOf = (env: TranslatorEnv) => env.WEAT_TRANSLATOR.getByName('weat')

/** The answer to `request`, or null if it is not about this. */
export async function handleWeatTranslation(request: Request, env: TranslatorEnv, user: User): Promise<Response | null> {
  if (new URL(request.url).pathname !== '/api/weat/translation') return null
  if (!env.DEV_ORIGINS || !['GET', 'POST'].includes(request.method)) return new Response('Not found', { status: 404 })
  if (!(await isAdmin(env, user))) return Response.json({ error: 'admin' }, { status: 403 })
  const translator = translatorOf(env)
  let schedule: Schedule
  if (request.method === 'GET') schedule = await translator.schedule()
  else {
    const { act, everyHours } = ((await request.json().catch(() => null)) ?? {}) as { act?: unknown; everyHours?: unknown }
    const why = await actOf(request, env, user)
    if (!why) return noReason()
    if (act === 'run') schedule = await translator.run(why)
    else if (act === 'schedule' && isEveryHours(everyHours)) schedule = await translator.setEvery(everyHours, why)
    else return Response.json({ error: 'act' }, { status: 400 })
  }
  const { said, waiting } = await translationsOf(env.DB, await tipsNow(env.DB))
  return Response.json({ ...schedule, hasKey: !!env.ANTHROPIC_API_KEY, waiting, said: Object.fromEntries(said), now: Date.now() } satisfies Translation)
}
