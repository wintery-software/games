// What a player keeps at home (rooms/home.ts), and what is done there: what the page and the server both go by.

import type { GearKind, Pack } from './gear'
import type { OutfitId } from './outfits'

/** The places in the cupboard, and in the fridge. */
export const STORE_SLOTS = 18
/** Kept of a player, with the rest of them. */
export type HomeKept = { cupboard: Pack; fridge: Pack; /** The clothes they have, and those they wear. */ outfits: OutfitId[]; outfit: OutfitId }

/** What each thing at home is asked (net.ts `act`'s `ask`; with none, only to show what it has), and what it then shows (`shows`'s `what`). */
export type StoreAsk = { put: number } | { take: number } | Record<string, never>
export type StoreShows = { slots: Pack }
export type CookAsk = { make: string } | Record<string, never>
/** How much there is to cook with, of each thing: in the pack, the cupboard and the fridge together; and what was just made. */
export type CookShows = { has: Partial<Record<GearKind, number>>; made?: GearKind }
export type SleepShows = { isRested: true }
export type DressAsk = { wear: OutfitId } | Record<string, never>
export type DressShows = { outfits: OutfitId[]; outfit: OutfitId }
