// Things bought with an account's chips, kept with the account: anycube's Cubicos, kept for good, and its hints,
// kept until used. The prices are the games' own (each item's `price`), read here, never from the page.
//
//   GET  /api/shop        { owned: string[], stock: { [item]: number } }: the items this account has, and how many
//                         of each kind that is used up it has left
//   POST /api/shop/buy    { item }: bought, the chips taken off: { user, owned }; 402 if the chips are too few,
//                         409 if it is had already, 404 if there is no such item, or it is not for sale
//   POST /api/shop/stock  { item, n }: n more of what is used up (anycube's hints), the chips taken off:
//                         { user, stock }; 402 if the chips are too few, 404 if there is no such thing
//   POST /api/shop/use    { item }: one of them used: { stock }; 409 if none is left

import { HINT_ITEM, HINT_PRICE } from '../src/puzzles/anycube/hint'
import { SKINS } from '../src/puzzles/anycube/skins'
import type { AuthEnv, User } from './auth'

/** What is for sale, by name (`<game>/<item>`), and its price in chips. */
export const PRICES: Record<string, number> = Object.fromEntries(SKINS.filter((s) => s.price > 0).map((s) => [`anycube/${s.id}`, s.price]))

/** What is used up one at a time, by name, and the price of one in chips. */
export const STOCKED: Record<string, number> = { [HINT_ITEM]: HINT_PRICE }

/** The most of one kind bought at once. */
const STOCK_MOST = 99

async function ownedBy(env: AuthEnv, id: string) {
  const { results } = await env.DB.prepare('SELECT item FROM owned WHERE user_id = ? ORDER BY bought_at').bind(id).all<{ item: string }>()
  return results.map((r) => r.item)
}

async function stockOf(env: AuthEnv, id: string) {
  const { results } = await env.DB.prepare('SELECT item, count FROM stock WHERE user_id = ?').bind(id).all<{ item: string; count: number }>()
  return Object.fromEntries(results.map((r) => [r.item, r.count])) as Record<string, number>
}

/** The shop's answer to `request`, or null if it is not the shop's. */
export async function handleShop(request: Request, env: AuthEnv, user: User): Promise<Response | null> {
  const { pathname } = new URL(request.url)
  if (pathname === '/api/shop' && request.method === 'GET') return Response.json({ owned: await ownedBy(env, user.id), stock: await stockOf(env, user.id) })
  if (pathname === '/api/shop/stock' && request.method === 'POST') {
    const { item, n } = ((await request.json().catch(() => null)) ?? {}) as { item?: unknown; n?: unknown }
    const price = typeof item === 'string' ? STOCKED[item] : undefined
    if (price === undefined || typeof n !== 'number' || !Number.isInteger(n) || n < 1 || n > STOCK_MOST) return new Response('Not found', { status: 404 })
    // (The chips taken and the stock grown together, or neither.)
    const [taken] = await env.DB.batch([
      env.DB.prepare('UPDATE users SET chips = chips - ? WHERE id = ? AND chips >= ? RETURNING chips').bind(price * n, user.id, price * n),
      env.DB.prepare('INSERT INTO stock (user_id, item, count) SELECT ?, ?, ? WHERE changes() > 0 ON CONFLICT (user_id, item) DO UPDATE SET count = count + excluded.count').bind(user.id, item, n),
    ])
    const row = (taken.results as { chips: number }[])[0]
    if (!row) return Response.json({ error: 'chips' }, { status: 402 })
    return Response.json({ user: { ...user, chips: row.chips }, stock: await stockOf(env, user.id) })
  }
  if (pathname === '/api/shop/use' && request.method === 'POST') {
    const { item } = ((await request.json().catch(() => null)) ?? {}) as { item?: unknown }
    if (typeof item !== 'string' || STOCKED[item] === undefined) return new Response('Not found', { status: 404 })
    const row = await env.DB.prepare('UPDATE stock SET count = count - 1 WHERE user_id = ? AND item = ? AND count > 0 RETURNING count').bind(user.id, item).first<{ count: number }>()
    if (!row) return Response.json({ error: 'none' }, { status: 409 })
    return Response.json({ stock: await stockOf(env, user.id) })
  }
  if (pathname !== '/api/shop/buy' || request.method !== 'POST') return null
  const { item } = ((await request.json().catch(() => null)) ?? {}) as { item?: unknown }
  const price = typeof item === 'string' ? PRICES[item] : undefined
  if (typeof item !== 'string' || price === undefined) return new Response('Not found', { status: 404 })
  // (The chips taken and the item given together, or neither: taken only if there are enough and it is not had.)
  const [taken] = await env.DB.batch([
    env.DB.prepare('UPDATE users SET chips = chips - ? WHERE id = ? AND chips >= ? AND NOT EXISTS (SELECT 1 FROM owned WHERE user_id = ? AND item = ?) RETURNING chips').bind(price, user.id, price, user.id, item),
    env.DB.prepare('INSERT INTO owned (user_id, item, bought_at) SELECT ?, ?, ? WHERE changes() > 0').bind(user.id, item, Date.now()),
  ])
  const row = (taken.results as { chips: number }[])[0]
  if (!row) {
    const owned = await ownedBy(env, user.id)
    return owned.includes(item) ? Response.json({ error: 'owned' }, { status: 409 }) : Response.json({ error: 'chips' }, { status: 402 })
  }
  return Response.json({ user: { ...user, chips: row.chips }, owned: await ownedBy(env, user.id) })
}
