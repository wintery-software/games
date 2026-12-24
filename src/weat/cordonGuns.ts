// When the guns on the wall round the land fire, and how well (horde.ts moves them).

import { numbers } from './numbers'
import { STRUCK_R } from './shot'

/** The guns on the wall round the land: they fire at whoever is nearer to the wall than `wallM`, and to them than `rangeM`; and at whoever has struck one of those that hold it, for `angryS` after, from no farther than `angryM`. They aim for `aimS` first, and fire so many shots, one every `shotEveryS`, each straying by up to `strayDeg`, of someone who runs so many times as far. */
export const GUARD = numbers('cordon', { wallM: [0, 60], rangeM: [1, 120], angryS: [0, 600], angryM: [1, 120], aimS: [0, 10], shots: [1, 60, 'whole'], shotEveryS: [0.02, 2], strayDeg: [0, 45], running: [0, 10] })
/** How likely one of its shots strikes someone so far off (0 to 1). */
export function guardHits(far: number, isRunning: boolean) {
  const most = Math.tan((GUARD.strayDeg * (isRunning ? GUARD.running : 1) * Math.PI) / 180) * far
  return most > STRUCK_R ? 1 - (1 - STRUCK_R / most) ** 2 : 1
}
