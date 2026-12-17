// Things bought with an account's chips, kept with the account: anycube's Cubicos for now. The prices are the games'
// own (each item's `price`), read here, never from the page.
//
//   GET  /api/shop        { owned: string[] }: the items this account has
//   POST /api/shop/buy    { item }: bought, the chips taken off: { user, owned }; 402 if the chips are too few,
//                         409 if it is had already, 404 if there is no such item, or it is not for sale
//   POST /api/shop/spend  { item }: one of what is used up as it is bought (anycube's hints), the chips taken off:
//                         { user }; 402 if the chips are too few, 404 if there is no such thing

import { HINT_ITEM, HINT_PRICE } from '../src/puzzles/anycube/hint'
import { SKINS } from '../src/puzzles/anycube/skins'
import type { AuthEnv, User } from './auth'

/** What is for sale, by name (`<game>/<item>`), and its price in chips. */
export const PRICES: Record<string, number> = Object.fromEntries(SKINS.filter((s) => s.price > 0).map((s) => [`anycube/${s.id}`, s.price]))

/** What is used up as it is bought, never kept, by name, and its price in chips. */
export const SPENT: Record<string, number> = { [HINT_ITEM]: HINT_PRICE }

async function ownedBy(env: AuthEnv, id: string) {
  const { results } = await env.DB.prepare('SELECT item FROM owned WHERE user_id = ? ORDER BY bought').bind(id).all<{ item: string }>()
  return results.map((r) => r.item)
}

/** The shop's answer to `request`, or null if it is not the shop's. */
export async function handleShop(request: Request, env: AuthEnv, user: User): Promise<Response | null> {
  const { pathname } = new URL(request.url)
  if (pathname === '/api/shop' && request.method === 'GET') return Response.json({ owned: await ownedBy(env, user.id) })
  if (pathname === '/api/shop/spend' && request.method === 'POST') {
    const { item } = ((await request.json().catch(() => null)) ?? {}) as { item?: unknown }
    const price = typeof item === 'string' ? SPENT[item] : undefined
    if (price === undefined) return new Response('Not found', { status: 404 })
    const row = await env.DB.prepare('UPDATE users SET chips = chips - ? WHERE id = ? AND chips >= ? RETURNING chips').bind(price, user.id, price).first<{ chips: number }>()
    if (!row) return Response.json({ error: 'chips' }, { status: 402 })
    return Response.json({ user: { ...user, chips: row.chips } })
  }
  if (pathname !== '/api/shop/buy' || request.method !== 'POST') return null
  const { item } = ((await request.json().catch(() => null)) ?? {}) as { item?: unknown }
  const price = typeof item === 'string' ? PRICES[item] : undefined
  if (typeof item !== 'string' || price === undefined) return new Response('Not found', { status: 404 })
  // (The chips taken and the item given together, or neither: taken only if there are enough and it is not had.)
  const [taken] = await env.DB.batch([
    env.DB.prepare('UPDATE users SET chips = chips - ? WHERE id = ? AND chips >= ? AND NOT EXISTS (SELECT 1 FROM owned WHERE user_id = ? AND item = ?) RETURNING chips').bind(price, user.id, price, user.id, item),
    env.DB.prepare('INSERT INTO owned (user_id, item, bought) SELECT ?, ?, ? WHERE changes() > 0').bind(user.id, item, Date.now()),
  ])
  const row = (taken.results as { chips: number }[])[0]
  if (!row) {
    const owned = await ownedBy(env, user.id)
    return owned.includes(item) ? Response.json({ error: 'owned' }, { status: 409 }) : Response.json({ error: 'chips' }, { status: 402 })
  }
  return Response.json({ user: { ...user, chips: row.chips }, owned: await ownedBy(env, user.id) })
}
