// Whether what the online games need works, for the company's status page (status.wintery.io). Anyone may ask, so it says nothing
// else, and each running copy of the Worker keeps an answer for CACHE_MS.
//
//   GET /api/health         as every site of wintery.io says it: { status, checks: { rooms: [{ status }], database: [{ status }] } },
//                           each 'pass' or 'fail'; 503 if any fails
//   GET /api/health/parts   { database, rooms }, true or false: what the status page read first, kept till it does no more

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
  const { pathname } = new URL(request.url)
  if (request.method !== 'GET' || !['/api/health', '/api/health/parts'].includes(pathname)) return null
  if (Date.now() - last.checkedAt >= CACHE_MS) {
    const [database, rooms] = await Promise.all([
      answers(() => env.DB.prepare('SELECT 1').first()),
      // (Reads the object's storage as it wakes, and writes nothing: no room is made.)
      answers(async () => await env.EIGHT_BALL_ROOMS.getByName(PROBE_ROOM).back('')),
    ])
    last = { checkedAt: Date.now(), parts: { database, rooms } }
  }
  const { database, rooms } = last.parts
  if (pathname === '/api/health/parts') return Response.json({ database, rooms }, { headers: { 'Cache-Control': 'no-store' } })
  const said = (isWorking: boolean) => ({ status: isWorking ? 'pass' : 'fail' })
  const isWorking = database && rooms
  return Response.json(
    { ...said(isWorking), checks: { rooms: [said(rooms)], database: [said(database)] } },
    { status: isWorking ? 200 : 503, headers: { 'Content-Type': 'application/health+json', 'Cache-Control': 'no-store' } },
  )
}
