// The luck there is in Weat's world (src/weat/luck.ts), as set on its admin page (WeatAdmin.tsx), on a local server only
// (DEV_ORIGINS), by its admins (admin.ts). The world itself keeps it (weat.ts), and it holds at once for everyone there.
//
//   GET /api/weat/luck    { set, now, canEdit }: what it is set to, null while it goes by itself; and what it is now
//   PUT /api/weat/luck    { set }: a share, or null: { set, now }; 400 if it is none (isLuckSet), 403 for anyone who
//                         may not, 404 on the site
//
// `?area=`: of another area than the one all play in.

import { FIRST_AREA } from '../src/weat/grid'
import { isLuckSet, type LuckSet } from '../src/weat/luck'
import { logged } from './adminLog'
import { isAdmin, type AdminEnv } from './admin'
import type { User } from './auth'

export type LuckNow = { set: LuckSet; now: number }
/** An area of the world, as far as luck goes. */
type Area = { luck(): Promise<LuckNow>; setLuck(set: LuckSet): Promise<LuckNow> }

/** What it was set to, in words. */
const told = (set: LuckSet) => (set === null ? '自动变化' : `${set > 0 ? '+' : set < 0 ? '−' : ''}${Math.round(Math.abs(set) * 100)}%`)

/** Luck's answer to `request`, or null if it is not its own. */
export async function handleWeatLuck(request: Request, env: AdminEnv, user: User, areaOf: (name: string) => Area): Promise<Response | null> {
  const url = new URL(request.url)
  if (url.pathname !== '/api/weat/luck') return null
  if (!env.DEV_ORIGINS || !['GET', 'PUT'].includes(request.method)) return new Response('Not found', { status: 404 })
  const name = url.searchParams.get('area') ?? FIRST_AREA
  if (!/^[a-z0-9-]{1,24}$/.test(name)) return Response.json({ error: 'area' }, { status: 400 })
  const canEdit = await isAdmin(env, user)
  if (request.method === 'GET') return Response.json({ ...(await areaOf(name).luck()), canEdit })
  if (!canEdit) return Response.json({ error: 'admin' }, { status: 403 })
  const { set } = ((await request.json().catch(() => null)) ?? {}) as { set?: unknown }
  if (!isLuckSet(set)) return Response.json({ error: 'luck' }, { status: 400 })
  const detail = told(set) + (name === FIRST_AREA ? '' : `（${name}）`)
  return Response.json(await logged(env.DB, { by: user.id, task: 'luck', detail, at: Date.now() }, () => areaOf(name).setLuck(set)))
}
