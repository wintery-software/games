// How the server that runs Weat's world does, for the admin page (components/WeatAdminPerformance.tsx):
//
//   GET /api/weat/performance?time=3h         Performance (src/weat/performance.ts): what the world measured of itself (weatMeter.ts)
//                                             in that time (src/shared/timeRange.ts); without it in the last minutes
//   GET /api/weat/performance/cloudflare      CloudflareUsage: what the account has used of its quotas (cloudflareUsage.ts)
//
// For admins (admin.ts), 403 to anyone else; on the site too, unlike what is edited there. Asked for, the world is loaded
// if it is not: the page asks seldom while nobody plays.

import { timeFrom, type TimeRange } from '../src/shared/timeRange'
import { FIRST_AREA } from '../src/weat/grid'
import type { Performance, WorldPerformance } from '../src/weat/performance'
import { isAdmin, type AdminEnv } from './admin'
import type { User } from './auth'
import { cloudflareUsage, type UsageEnv } from './cloudflareUsage'

export interface PerformanceEnv extends AdminEnv, UsageEnv {
  WEAT_AREAS: { getByName(name: string): { performance(range: TimeRange | null): Promise<WorldPerformance> } }
  VERSION?: WorkerVersionMetadata
}

/** The answer to `request`, or null if it is not about this. */
export async function handleWeatPerformance(request: Request, env: PerformanceEnv, user: User): Promise<Response | null> {
  const url = new URL(request.url)
  const path = url.pathname.match(/^\/api\/weat\/performance(\/cloudflare)?$/)
  if (!path) return null
  if (request.method !== 'GET') return new Response('Not found', { status: 404 })
  if (!(await isAdmin(env, user))) return Response.json({ error: 'admin' }, { status: 403 })
  if (path[1]) return Response.json(await cloudflareUsage(env, FIRST_AREA))
  const range = timeFrom(url.searchParams.get('time'))
  if (!range && url.searchParams.has('time')) return Response.json({ error: 'time' }, { status: 400 })
  // (Cloudflare gives every request a name of its own; the same runtime elsewhere does not.)
  const platform = !env.DEV_ORIGINS && request.headers.has('CF-Ray') ? 'cloudflare' : 'local'
  return Response.json({ ...(await env.WEAT_AREAS.getByName(FIRST_AREA).performance(range)), platform, deployedAt: platform === 'cloudflare' ? (env.VERSION?.timestamp ?? null) : null } satisfies Performance)
}
