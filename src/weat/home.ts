// What a player keeps at home (rooms/home.ts), and what is done there: what the page and the server both go by.

import type { GearKind, Pack } from './gear'

/** Where things are kept at home, by the fixture's `does`; and how many places each has. */
export const STORES = { cupboard: 18, fridge: 18, dress: 18 } as const
export type StoreKind = keyof typeof STORES
/** Kept of a player, with the rest of them. */
export type HomeKept = Record<StoreKind, Pack>

/**
 * What each thing at home is asked (net.ts `act`'s `ask`; with none, only to show what it has), and what it then shows.
 * A store: one place of the pack put in, or one of its own taken out. (In a changing room, which keeps nothing, `slots` is empty.)
 */
export type StoreAsk = { put: number } | { take: number }
export type StoreShows = { slots: Pack }
export type CookAsk = { make: string }
/** How much there is to cook with, of each thing: in the pack, the cupboard and the fridge together; and what was just made. */
export type CookShows = { has: Partial<Record<GearKind, number>>; made?: GearKind }
export type SleepShows = { isRested: true }
