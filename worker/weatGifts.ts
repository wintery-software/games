// Things given to a player in Weat by a script that acts as `system` (system.ts; scripts/weat-gift.mjs), whether the
// player is there or not, while the world goes on. On a local server only.
//
//   POST /api/weat/gifts    { run, to, things | isFull: true, area? }: `things` (src/weat/gifts.ts) to the player of that username:
//                           { result: 'ok' }, or why none was given, 409 (RESULTS, src/shared/audit.ts); 400 if it
//                           is no such thing, 403 to anyone else, 404 if no account has that username.
//                           `isFull`: everything of theirs at its most instead (src/weat/whole.ts)
//
// `run` names this one giving. Asked for again by the same name, it is given only if it was not yet: the world keeps the
// name with the things (weat.ts, change). Why it is given is said as with every change (audit.ts).

import { FIRST_AREA } from '../src/weat/grid'
import { type Change, isRun } from '../src/weat/changes'
import { giftsOf } from '../src/weat/gifts'
import { actOf, noReason } from './audit'
import { cleanUsername } from './auth'
import { isSystem, SYSTEM_ID, type SystemEnv } from './system'
import type { WeatArea } from './weat'

type Env = SystemEnv & { ASSETS?: Fetcher; WEAT_AREAS: DurableObjectNamespace<WeatArea> }

/** The answer to `request`, or null if it is not about this. */
export async function handleWeatGifts(request: Request, env: Env): Promise<Response | null> {
  if (new URL(request.url).pathname !== '/api/weat/gifts') return null
  if (!env.DEV_ORIGINS || request.method !== 'POST') return new Response('Not found', { status: 404 })
  if (!(await isSystem(request, env))) return Response.json({ error: 'system' }, { status: 403 })
  const { run, to, things, isFull, area = FIRST_AREA } = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const gifts = giftsOf(things)
  if (!isRun(run)) return Response.json({ error: 'run' }, { status: 400 })
  const change: Change | null = isFull === true ? (things === undefined ? { do: 'full' } : null) : gifts && { do: 'give', gifts }
  if (!change) return Response.json({ error: 'things' }, { status: 400 })
  if (typeof area !== 'string' || !/^[a-z0-9-]{1,24}$/.test(area)) return Response.json({ error: 'area' }, { status: 400 })
  const player = await env.DB.prepare('SELECT id FROM users WHERE username = ?').bind(cleanUsername(to)).first<{ id: string }>()
  if (!player) return Response.json({ error: 'to' }, { status: 404 })
  const act = await actOf(request, env, SYSTEM_ID)
  if (!act) return noReason()
  const result = await env.WEAT_AREAS.getByName(area).change(run, player.id, change, act)
  // (By this name before, and something else: a mistake.)
  if (!result) return Response.json({ error: 'run' }, { status: 409 })
  return Response.json({ result }, { status: result === 'ok' ? 200 : 409 })
}
