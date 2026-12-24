// The survival guide's new lines (tips.ts) translated by themselves, as Weat's admin page shows it
// (WeatAdminTranslation.tsx; worker/weatTranslator.ts).

import type { Said } from './tips'

/** How often those waiting are translated (hours); 0: only when asked for. */
export const EVERY_HOURS = [6, 12, 24, 72, 168, 0] as const
export type EveryHours = (typeof EVERY_HOURS)[number]
export const isEveryHours = (v: unknown): v is EveryHours => (EVERY_HOURS as readonly unknown[]).includes(v)

/** One time they were translated: when it ended (ms), how many were, how many not, and why. */
export type Run = { at: number; done: number; failed: number; trouble: string | null }
/** `nextAt`: when they are next (ms); null: never by themselves. */
export type Schedule = { everyHours: EveryHours; nextAt: number | null; isRunning: boolean; last: Run | null }
/** `waiting`: the lines still to be translated, and why one could not be the last time. `said`: the others. `now`: the server's clock. */
export type Translation = Schedule & { hasKey: boolean; waiting: { text: string; trouble: string | null }[]; said: Record<string, Said>; now: number }
export type TranslationAct = { act: 'run' } | { act: 'schedule'; everyHours: EveryHours }
