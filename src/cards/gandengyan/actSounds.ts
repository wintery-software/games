// What a gan deng yan table is heard doing: each act's sounds, timed to its moments (acts.ts), and each step's.
// The game and the card manager both play the table through these.

import { bidSound, bombSound, cardFlySound, minionLandSound, skillSound, trapBannerSound, trapSetSound, trapSound, vfxSound } from '@/cards/sound'
import { ALARM_MS, BOMB_LAND_MS, type Act } from './acts'
import type { TableEvent } from './game'

/** An act's sounds, as it starts: a trap's banner and snap, a card's flight and landing, its effect as it rises. */
export function actSound(a: Act, still: boolean) {
  if (a.isTrap) {
    if (!still) trapBannerSound(0)
    trapSound(still ? 0 : ALARM_MS.grow * 0.7)
  }
  if (a.show && !a.isTrap) {
    if (!still) cardFlySound(a.show.from)
    if (a.show.leave === 'snap') trapSetSound(a.show.gone - 40)
    else if (a.show.leave === 'land') minionLandSound(a.show.gone - 60)
    else if (!a.look) skillSound('spell', a.show.leaves)
  }
  // Each effect heard as it rises, in its kind's recording.
  if (a.look) vfxSound(a.look.vfx.kind, a.look.from)
}

/** A step's sound, as it is played: a pass, a trap laid or sprung, a bomb landing, a minion struck or gone. */
export function stepSound(e: TableEvent, still: boolean) {
  const p = e.note ? e.snap.played[e.note.seat] : null
  if (e.kind === 'pass' || e.kind === 'skip') bidSound(0)
  else if (e.kind === 'hide' && still) trapSetSound()
  else if (e.kind === 'reveal' && e.note?.by !== undefined) trapSound()
  else if (e.kind === 'play' && p && p !== 'pass' && p.combo.kind === 'bomb') bombSound(still ? 0 : BOMB_LAND_MS)
  else if (e.kind === 'hit') skillSound('hit')
  else if (e.kind === 'die') skillSound('die')
}
