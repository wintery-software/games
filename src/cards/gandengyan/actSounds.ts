// What a gan deng yan table is heard doing: each act's sounds, timed to its moments (acts.ts), and each step's.
// The game and the card manager both play the table through these.

import { bidSound, bombSound, cardFlySound, minionLandSound, skillSound, trapBannerSound, trapGemSound, trapSetSound, trapSound, vfxSound } from '@/cards/sound'
import { ALARM_MS, BOMB_LAND_MS, LAID_MS, type Act } from './acts'
import type { TableEvent } from './game'
import { SKILLS } from './skills'
import type { VfxKind } from './vfx'

/** How far into its recording each kind's blow is (ms): it comes with the effect's first step. A minion's too, as it lands. */
const VFX_BLOW_MS: Record<VfxKind, number> = { tornado: 550, frost: 400, fire: 280, lightning: 120, shadow: 400, light: 40, curse: 180, time: 300, paradox: 300 }
const LAND_LEAD = 140
/** The chimes of a trap's crystal are heard this long into their recording; the stone is at its brightest this long after it starts to light (ms). */
const CHIME_MS = 97
const LIT_MS = 60

/**
 * An act's sounds, as it starts: a trap's banner and snap, a trap laid, a card's flight and landing, its effect as it strikes.
 * `rate`: how fast the table plays (1: as it is).
 */
export function actSound(a: Act, still: boolean, rate = 1) {
  const at = (ms: number) => ms / rate
  if (a.isTrap) {
    if (!still) trapBannerSound(0)
    trapSound(at(still ? 0 : ALARM_MS.grow * 0.7))
  }
  if (a.show && !a.isTrap) {
    if (!still) cardFlySound(at(a.show.from))
    if (a.show.leave === 'land') minionLandSound(at(a.show.gone) - (still ? 0 : LAND_LEAD))
    // A card with nothing to draw on the table (a rule laid down): its kind's recording all the same, as it goes.
    else if (!a.look && a.show.skill) vfxSound(SKILLS[a.show.skill].vfx.kind, at(a.show.leaves))
  }
  if (a.isLaid) {
    trapSetSound(at(LAID_MS.pop))
    trapGemSound(Math.max(0, at(LAID_MS.pop + LIT_MS) - CHIME_MS))
  }
  // Each effect in its kind's recording, its blow with the effect's.
  if (a.look) vfxSound(a.look.vfx.kind, Math.max(at(a.look.from - 250), at(a.look.first) - VFX_BLOW_MS[a.look.vfx.kind]))
}

/** A step's sound, as it is played: a pass, a trap laid or sprung, a bomb landing, a minion struck or gone. */
export function stepSound(e: TableEvent, still: boolean, rate = 1) {
  const p = e.note ? e.snap.played[e.note.seat] : null
  if (e.kind === 'pass' || e.kind === 'skip') bidSound(0)
  else if (e.kind === 'hide' && still) {
    trapSetSound()
    trapGemSound()
  }
  else if (e.kind === 'reveal' && e.note?.by !== undefined) trapSound()
  else if (e.kind === 'play' && p && p !== 'pass' && p.combo.kind === 'bomb') bombSound(still ? 0 : BOMB_LAND_MS / rate)
  else if (e.kind === 'hit') skillSound('hit')
  else if (e.kind === 'die') skillSound('die')
}
