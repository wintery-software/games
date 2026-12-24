// Luck: how much likelier than of itself what is left to chance at the workbench succeeds (forge.ts), the same for all
// the world. It changes by itself, to another every few hours; or stays as an admin has set it (worker/weatLuck.ts).

import { hash } from './land'

/** By itself it is so much at the most, for better or worse, and stays as it is so long; and an admin may set it so far. */
const LUCK_MOST = 0.1
const LUCK_EVERY_MS = 6 * 3600_000
const LUCK_SEED = 77
export const LUCK_SET_MOST = 0.5

/** What an admin set it to, a share; null: it goes by itself. */
export type LuckSet = number | null
/** A luck an admin may set: whole hundredths, within bounds. */
export const isLuckSet = (v: unknown): v is LuckSet => v === null || (typeof v === 'number' && Math.abs(v) <= LUCK_SET_MOST && Math.abs(v * 100 - Math.round(v * 100)) < 1e-6)
/** What it is at that time (ms, as Date.now). */
export const luckAt = (now: number, set: LuckSet = null) => set ?? (Math.round(hash(Math.floor(now / LUCK_EVERY_MS), LUCK_SEED) * LUCK_MOST * 200) - LUCK_MOST * 100) / 100
