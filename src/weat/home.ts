// What a player keeps at home (rooms/home.ts), and what is done there: what the page and the server both go by.

import { DAY_MS, gearOf, isSpoiled, type Food, type GearKind, type Pack, type Stack } from './gear'
import type { Affix } from './affixes'
import type { Quality } from './quality'

/** Where things are kept at home, by the fixture's `does`; and how many places each has. */
export const STORES = { cupboard: 18, fridge: 18, dress: 18 } as const
export type StoreKind = keyof typeof STORES
/** Kept of a player, with the rest of them. */
export type HomeKept = Record<StoreKind, Pack>
/** What goes in each. */
export const isKeptIn = (store: StoreKind, kind: GearKind) => gearOf(kind).is === (store === 'dress' ? 'clothing' : 'food')
const empty = (kind: StoreKind): Pack => Array<null>(STORES[kind]).fill(null)
export const newStore = (): HomeKept => ({ cupboard: empty('cupboard'), fridge: empty('fridge'), dress: empty('dress') })

/**
 * Food put in the fridge, and taken out of it again: what share it has left of its life in the one is what it has left
 * of its life in the other. What the cold keeps no longer than a room does goes on as it was, as does what is spoiled.
 */
export const chilled = (s: Stack, now: number) => elsewhere(s, now, 'roomDays', 'fridgeDays')
export const warmed = (s: Stack, now: number) => elsewhere(s, now, 'fridgeDays', 'roomDays')
/** The cold keeps it longer than a room does. */
const isKeptByCold = (food: Food) => food.fridgeDays > food.roomDays
function elsewhere(s: Stack, now: number, from: 'roomDays' | 'fridgeDays', to: 'roomDays' | 'fridgeDays'): Stack {
  const gear = gearOf(s.kind)
  if (gear.is !== 'food' || s.until === undefined || !isKeptByCold(gear) || isSpoiled(s, now)) return { ...s }
  return { ...s, until: now + Math.min(1, (s.until - now) / (gear[from] * DAY_MS)) * gear[to] * DAY_MS }
}

/** How a food keeps, in the fridge or out of it: the time it has left (ms), what share that is of the most it could have there, and whether the cold makes it longer. Null for what never spoils. */
export function freshness(s: Stack, now: number, isInFridge: boolean): { leftMs: number; share: number; isCold: boolean } | null {
  const gear = gearOf(s.kind)
  if (gear.is !== 'food' || s.until === undefined) return null
  const isCold = isInFridge && isKeptByCold(gear)
  const leftMs = Math.max(0, s.until - now)
  return { leftMs, share: Math.min(1, leftMs / ((isCold ? gear.fridgeDays : gear.roomDays) * DAY_MS)), isCold }
}

/**
 * What each thing at home is asked (net.ts `act`'s `ask`; with none, only to show what it has), and what it then shows.
 * A store: one place of the pack put in, or one of its own taken out (`to`: into this empty place there), or moved to another of its own. (In a changing room, which keeps nothing, `slots` is empty.)
 */
export type StoreAsk = { put: number; to?: number } | { take: number; to?: number } | { move: number; to: number } | { /** All of the pack that it keeps. */ putAll: true }
export type StoreShows = { slots: Pack }
export type CookAsk = { make: string }
/** How much there is to cook with, of each thing: in the pack, the cupboard and the fridge together; and what was just made, how good, and with which affixes. */
export type CookShows = { has: Partial<Record<GearKind, number>>; made?: GearKind; q?: Quality; affixes?: readonly Affix[] }
