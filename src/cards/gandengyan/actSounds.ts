// What a gan deng yan table is heard doing: each act's sounds, timed to its moments (acts.ts), and each step's.
// The game and the card manager both play the table through these.

import { bombSound, cardEffectSound, loadCardSounds, minionDieSound, minionHitSound, minionLandSound, trapGemSound, trapSetSound, trapSound, vfxSound } from '@/cards/sound'
import { ALARM_MS, BOMB_LAND_MS, LAID_MS, STAR_MS, bombIn, type Act } from './acts'
import type { TableEvent } from './game'
import { ALL_RULES } from './ability'
import { SKILL_KEYS, SKILLS, type SkillKey } from './skills'
import type { VfxKind } from './vfx'

/** How far into its recording each kind's blow is (ms): it comes with the effect's first step. A minion's too, as it lands. */
const VFX_BLOW_MS: Record<VfxKind, number> = { tornado: 550, frost: 400, fire: 280, lightning: 120, shadow: 400, light: 40, curse: 180, time: 300, paradox: 300 }
const LAND_LEAD = 140
/** The chimes of a trap's crystal are heard this long into their recording; the stone is at its brightest this long after it starts to light (ms). */
const CHIME_MS = 37
const LIT_MS = 60

/**
 * The cards with an effect recording of their own (sounds/cards/gandengyan/<key>.mp3), heard in place of their kind's,
 * its blow where the kind's is. Every card is to have one (the user's ear: no two cards sound alike).
 */
const OWN_SOUNDS: ReadonlySet<SkillKey> = new Set<SkillKey>([
  'stalker', 'shadowWalker', 'shadowShift', 'lawBreak', 'absoluteDefense', 'abyssLord', 'arcaneBlast', 'compositeCurse',
  'cursedPuppet', 'deathTrap', 'doomsday', 'doubleCurse', 'echoGolem', 'evenCurse', 'ironGuard', 'mirror',
  'oddCurse', 'overload', 'primeCurse', 'royalCurse', 'runCurse', 'sacrifice', 'scavenger', 'selfDestructMech',
  'singleCurse', 'snipe', 'soulSwap', 'trueSight', 'wraith', 'absoluteZero',
])
loadCardSounds([...OWN_SOUNDS])
const effectSound = (skill: SkillKey, kind: VfxKind, inMs: number) => (OWN_SOUNDS.has(skill) ? cardEffectSound(skill, inMs) : vfxSound(kind, inMs))

// A paradox's own recordings: its book (opened, riffled, shut, fallen in), and each star it parts into (setting out, landing),
// one for each rule it puts in force.
loadCardSounds(
  SKILL_KEYS.filter((k) => SKILLS[k].vfx.kind === 'paradox').flatMap((k) => [`${k}-book`, ...Array.from({ length: SKILLS[k].verb === 'allRules' ? ALL_RULES.length : 1 }, (_, i) => `${k}-star-${i + 1}`)]),
)

/**
 * An act's sounds, as it starts: a trap's banner and snap, a trap laid, a minion's landing, its effect as it strikes.
 * `rate`: how fast the table plays (1: as it is).
 */
export function actSound(a: Act, still: boolean, rate = 1) {
  const at = (ms: number) => ms / rate
  if (a.isTrap) {
    trapSound(at(still ? 0 : ALARM_MS.grow * 0.7))
  }
  if (a.show && !a.isTrap) {
    if (a.show.leave === 'land') minionLandSound(at(a.show.gone) - (still ? 0 : LAND_LEAD))
    // A card with nothing to draw on the table (a rule laid down): its kind's recording all the same, as it goes.
    // (A spell about to be turned back is heard once what it does comes, after that trap.)
    else if (!a.look && a.show.leave !== 'hang') effectSound(a.show.skill, SKILLS[a.show.skill].vfx.kind, at(a.show.leaves))
  }
  if (a.isLaid) {
    trapSetSound(at(LAID_MS.pop))
    trapGemSound(Math.max(0, at(LAID_MS.pop + LIT_MS) - CHIME_MS))
  }
  // A paradox's book in its card's own recording, from the film's start; each star from where it sets out, landing as it lands.
  if (a.look?.vfx.kind === 'paradox') {
    const { look } = a
    cardEffectSound(`${look.skill}-book`, at(look.from))
    const lands = a.steps.filter((s) => s.at >= look.first && s.at <= look.end).map((s) => s.at)
    lands.forEach((land, i) => cardEffectSound(`${look.skill}-star-${i + 1}`, at(land - STAR_MS.flight)))
  }
  // Each other effect in its kind's recording, its blow with the effect's.
  else if (a.look) effectSound(a.look.skill, a.look.vfx.kind, Math.max(at(a.look.from - 250), at(a.look.first) - VFX_BLOW_MS[a.look.vfx.kind]))
}

/** A step's sound, as it is played: a trap laid or sprung, a bomb landing, a minion struck or gone. */
export function stepSound(e: TableEvent, still: boolean, rate = 1) {
  const bomb = bombIn(e)
  if (e.kind === 'hide' && still) {
    trapSetSound()
    trapGemSound()
  }
  else if (e.kind === 'reveal' && e.note?.by !== undefined) trapSound()
  else if (bomb) bombSound(still ? 0 : BOMB_LAND_MS / rate, bomb)
  else if (e.kind === 'hit') minionHitSound()
  else if (e.kind === 'die') minionDieSound()
}
