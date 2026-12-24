// Weat's shops as its admin page has them (components/WeatAdminShops.tsx): what each is called, kept with whose it is
// (`weat_shops`), and what it has and has traded, which the world keeps (weat.ts). When it is open, and on what terms it
// trades, are numbers of the economy (weatEconomy.ts).
//
//   GET  /api/weat/shops             { shops: (ShopNow & ShopName)[], places: PlaceNamed[], online, rises, canEdit }; to anyone but
//                                    an admin none of it. `places`: what else may be given a name (NAMED)
//   PUT  /api/weat/shops/:id         { name, was }, both { zh, other }: another name, of a shop or one of those; null: the game's
//                                    own. 409 if it is no longer called what it was seen to be
//   POST /api/weat/shops/:id/stock   { kind, n }: it has so many of a thing it sells, until the next truck
//
// Asked for by an admin (admin.ts); 403 to anyone else.

import { isGear } from '../src/weat/gear'
import { FIRST_AREA } from '../src/weat/grid'
import type { ShopNow } from '../src/weat/shopBooks'
import { isNamed, NAME_MOST, NAMED, type ShopName, type ShopNames } from '../src/weat/shopNames'
import { shopOf, STOCK_MOST } from '../src/weat/shops'
import type { Rises } from '../src/weat/zones'
import { isAdmin } from './admin'
import { logged, logIf } from './adminLog'
import type { User } from './auth'
import { type EconomyEnv, tellEconomy } from './weatEconomy'
import { gearTold, placeTold } from './weatNames'

export type PlaceNamed = { id: string } & ShopName
export type ShopsNow = { shops: (ShopNow & ShopName)[]; places: PlaceNamed[]; online: number; rises: Rises; canEdit: boolean }

export async function shopNamesKept(db: D1Database): Promise<ShopNames> {
  const { results } = await db.prepare('SELECT id, name, name_other FROM weat_shops WHERE name IS NOT NULL OR name_other IS NOT NULL').all<{ id: string; name: string | null; name_other: string | null }>()
  return Object.fromEntries(results.map((r) => [r.id, { zh: r.name, other: r.name_other }]))
}

const isName = (v: unknown): v is string | null => v === null || (typeof v === 'string' && !!v && v === v.trim() && v.length <= NAME_MOST)
const nameOf = (v: unknown): ShopName | null => {
  const { zh, other } = (v ?? {}) as Partial<Record<keyof ShopName, unknown>>
  return isName(zh) && isName(other) ? { zh, other } : null
}
const nameTold = (id: string, { zh, other }: ShopName) => [zh ?? `${placeTold(id)}（默认）`, other].filter(Boolean).join(' / ')

/** The answer to `request`, or null if it is not about this. */
export async function handleWeatShops(request: Request, env: EconomyEnv, user: User): Promise<Response | null> {
  const path = new URL(request.url).pathname.match(/^\/api\/weat\/shops(?:\/([a-z0-9-]+)(\/stock)?)?$/)
  if (!path) return null
  const [, id, isStock] = path
  const canEdit = await isAdmin(env, user)
  const world = () => env.WEAT_AREAS.getByName(FIRST_AREA)
  if (!id && request.method === 'GET') {
    if (!canEdit) return Response.json({ shops: [], places: [], online: 0, rises: {}, canEdit } satisfies ShopsNow)
    const [now, names] = await Promise.all([world().shops(), shopNamesKept(env.DB)])
    const named = <T extends { id: string }>(of: T) => ({ ...of, ...(names[of.id] ?? { zh: null, other: null }) })
    return Response.json({ ...now, shops: now.shops.map(named), places: NAMED.map((id) => named({ id })), canEdit } satisfies ShopsNow)
  }
  if (!canEdit) return Response.json({ error: 'admin' }, { status: 403 })
  const shop = shopOf(id)
  if (!(isStock ? shop : shop || isNamed(id)) || request.method !== (isStock ? 'POST' : 'PUT')) return new Response('Not found', { status: 404 })
  const asked = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>
  const at = Date.now()
  const names = await shopNamesKept(env.DB)
  if (isStock && shop) {
    const { kind, n } = asked
    if (!isGear(kind) || !Number.isInteger(n) || (n as number) < 0 || (n as number) > STOCK_MOST) return Response.json({ error: 'stock' }, { status: 400 })
    await logged(env.DB, { by: user.id, task: 'shop', detail: `${placeTold(shop.id, names)}：${gearTold(kind)} 库存设为 ${n}`, at }, () => world().setStock(shop, kind, n as number))
    return Response.json({ ok: true })
  }
  const [name, was] = [nameOf(asked.name), nameOf(asked.was)]
  if (!name || !was) return Response.json({ error: 'name' }, { status: 400 })
  const isStill = 'SELECT 1 FROM weat_shops WHERE id = ? AND name IS ? AND name_other IS ?'
  const done = await env.DB.batch([
    logIf(env.DB, { by: user.id, task: 'shop', detail: `名称：${nameTold(id, was)} → ${nameTold(id, name)}`, at }, isStill, id, was.zh, was.other),
    env.DB.prepare('UPDATE weat_shops SET name = ?, name_other = ? WHERE id = ? AND name IS ? AND name_other IS ? RETURNING id').bind(name.zh, name.other, id, was.zh, was.other),
  ])
  if (!done[1].results.length) return Response.json({ error: 'changed' }, { status: 409 })
  await tellEconomy(env)
  return Response.json({ ok: true })
}
