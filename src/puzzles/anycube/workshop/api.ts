// The workshop's levels on the server (worker/workshop.ts): listed, fetched, published, played.

import type { Action, Level } from '../game'
import { written } from './code'
import type { Draft } from './draft'

/**
 * A level as listed: its name, its maker's, its world, the moves its maker won it in, how often begun and won, its
 * stars' average (null with none) and how many gave them, when published, and whether it is the player's own.
 */
export type Listed = { id: string; name: string; maker: string; world: number; fewest: number; plays: number; wins: number; stars: number | null; rated: number; createdAt: number; mine: boolean }

export type Sort = 'new' | 'plays' | 'rated' | 'mine'

/** How many levels a page of the list holds (the server's PAGE). */
export const PAGE = 30

const BASE = '/api/anycube/workshop'

/** A page of the levels, in that order; null if they could not be had. */
export async function listLevels(sort: Sort, page = 0): Promise<Listed[] | null> {
  const r = await fetch(`${BASE}?sort=${sort}&page=${page}`).catch(() => null)
  if (!r?.ok) return null
  return ((await r.json()) as { levels: Listed[] }).levels
}

/** One level, to be played, with the stars the player gave it (null: none); null if there is none (or it could not be had). */
export async function fetchLevel(id: string): Promise<(Listed & { level: Level; myStars: number | null }) | null> {
  const r = await fetch(`${BASE}/${encodeURIComponent(id)}`).catch(() => null)
  if (!r?.ok) return null
  return (await r.json()) as Listed & { level: Level; myStars: number | null }
}

/** The player's stars (1 to 5) for a level: its average and how many gave it, after; null if not taken. */
export async function rateLevel(id: string, stars: number): Promise<{ stars: number | null; rated: number } | null> {
  const r = await fetch(`${BASE}/${encodeURIComponent(id)}/rate`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ stars }) }).catch(() => null)
  if (!r?.ok) return null
  return (await r.json()) as { stars: number | null; rated: number }
}

/** `d` published (again), with the way its maker won it in and the fewest: its id, or why not ('failed': no answer). */
export async function publish(d: Draft, way: Action[], best: Action[]): Promise<{ id: string } | { error: 'level' | 'way' | 'many' | 'failed' }> {
  const r = await fetch(BASE, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ draft: d.id, ...written(d), way, best }) }).catch(() => null)
  if (!r) return { error: 'failed' }
  return ((await r.json().catch(() => ({ error: 'failed' }))) as { id: string } | { error: 'level' | 'way' | 'many' | 'failed' })
}

export async function unpublish(id: string) {
  const r = await fetch(`${BASE}/${encodeURIComponent(id)}`, { method: 'DELETE' }).catch(() => null)
  return !!r?.ok
}

/** A level begun (`won` false), or won. */
export function played(id: string, won: boolean) {
  void fetch(`${BASE}/${encodeURIComponent(id)}/played`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ won }) }).catch(() => {})
}
