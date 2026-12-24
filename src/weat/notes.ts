// What is written down of a player as they play, for the admin page (components/WeatAdminUser.tsx): where their coins came
// from and went, and how each life of theirs ended. The world notes it (game.ts), and it is kept with them (worker/weatHistory.ts).

import type { GearKind } from './gear'
import type { Treatment } from './medical'
import type { Cause, Life } from './net'

/** What coins were for. `found`: picked up; `lost`: fallen with them; `points`: their attributes put anew; `admin`: changed by an admin. */
export type CoinsBy = { why: 'errand' | 'work' | 'found' | 'lost' | 'surgery' | 'points' | 'admin' } | { why: 'sale' | 'purchase'; kind: GearKind; n: number; place: string } | { why: 'treatment'; what: Treatment }
/** `coins`: so many more, or fewer. `fell`: their life is over, at that place on the land; `felled`: they ended another player's. */
export type Noted = { is: 'coins'; coins: number; by: CoinsBy } | { is: 'fell'; cause: Cause; life: Life; x: number; z: number } | { is: 'felled'; who: { id: string; name: string } }
/** `id`: the player; `at`: when (ms). */
export type Note = Noted & { id: string; at: number }
