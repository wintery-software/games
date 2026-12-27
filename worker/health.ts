// Whether what the online games need works, at GET /api/health/parts: { database, rooms }, for the company's status page
// (status.wintery.io). Anyone may ask, so it says nothing else, and each running copy of the Worker keeps an answer for CACHE_MS.

import type { AuthEnv } from './auth'
import type { EightBallRoom } from './billiards'

const CACHE_MS = 10_000
const TIMEOUT_MS = 4000
/** The room asked: no room's code (isCode), so it is never one that is played in. */
const PROBE_ROOM = 'health'

type HealthEnv = Pick<AuthEnv, 'DB'> & { EIGHT_BALL_ROOMS: DurableObjectNamespace<EightBallRoom> }

/** Whether `ask` is answered in time, whatever the answer. */
function answers(ask: () => Promise<unknown>) {
  let timer: ReturnType<typeof setTimeout>
  const timeout = new Promise<boolean>((resolve) => void (timer = setTimeout(resolve, TIMEOUT_MS, false)))
  const answered = (async () => (await ask(), true))().catch(() => false)
  return Promise.race([answered, timeout]).finally(() => clearTimeout(timer))
}

// (The answer itself, never its promise: a Worker may not wait on what another request has begun.)
let last = { checkedAt: 0, parts: { database: false, rooms: false } }

/** The health check's answer to `request`, or null if it is not its. */
export async function handleHealth(request: Request, env: HealthEnv): Promise<Response | null> {
  if (request.method !== 'GET' || new URL(request.url).pathname !== '/api/health/parts') return null
  if (Date.now() - last.checkedAt >= CACHE_MS) {
    const [database, rooms] = await Promise.all([
      answers(() => env.DB.prepare('SELECT 1').first()),
      // (Reads the object's storage as it wakes, and writes nothing: no room is made.)
      answers(async () => await env.EIGHT_BALL_ROOMS.getByName(PROBE_ROOM).back('')),
    ])
    last = { checkedAt: Date.now(), parts: { database, rooms } }
  }
  return Response.json(last.parts, { headers: { 'Cache-Control': 'no-store' } })
}
