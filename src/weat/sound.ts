// Weat's sound, as the rest of the game has it. All that is heard comes this way and no other: what each sound is, is in
// audio/registry.ts; it is played by audio/once.ts (heard once), goingOn.ts (goes on), carSounds.ts and muttering.ts,
// each from where it is (path.ts) and through the room (zones.ts), into the mixing desk (desk.ts), which the player's
// volumes set. With the sound off, or the page out of sight, nothing is played: whoever tells of a sound need not ask.
// The files are in public/assets/sounds, and how one is replaced in its README.md; recordings.ts loads them.

import { onAudio } from '@/components/audio'
import { carsNow } from './audio/carSounds'
import { deskNow, deskOf, slowWorld } from './audio/desk'
import { breakRows, goingOnNow, turnArounds } from './audio/goingOn'
import { hushMutter, turnMutter } from './audio/muttering'
import { heardNow, playDue, told, turnVoices } from './audio/once'
import { setEar } from './audio/path'
import { COMMON, LEADS, MUTTER, ROWS, WAYS } from './audio/registry'
import type { GunAct } from './gunSounds'
import type { Sound } from './hear'
import type { Ear } from './mixer'
import { fetchAll, keptNow, loadAhead, secondsOf } from './recordings'

export { setCars, type CarHeard } from './audio/carSounds'
export { hearFromCar, setLevels, setVolume } from './audio/desk'
export { setAround, setRows, type RowHeard } from './audio/goingOn'
export { hushMutter, mutter, playSyllable, type Muttered } from './audio/muttering'
export { breakOff, nextPickup, pickupIn, playSound, type How, type Told } from './audio/once'
export { LOOPS, ROWS, WAYS } from './audio/registry'
export { setAcoustics } from './audio/zones'

/** Told every frame, before all else that is heard in it: where who hears is. Whatever is heard now turns with it, and what is due by the next is given to the audio. */
export function hearFrom(now: Ear | null) {
  setEar(now)
  if (!deskNow()) return
  playDue()
  if (!now) return
  turnVoices()
  turnMutter()
  turnArounds()
}
/** The world slows about the player, and all of its sounds with it; or is as it was. */
export function slowSounds(is: boolean) {
  if (!slowWorld(is)) return
  if (is) hushMutter()
  breakRows()
}

/** Those heard once at a time, what matters most first; what goes round is fetched as it is first heard. */
const SOUNDS = new Set([...Object.values(WAYS).sort((a, b) => (b.rank ?? COMMON) - (a.rank ?? COMMON)), ...Object.values(ROWS), MUTTER].map((way) => way.file))
/** Fetches them all, that they are there once there is sound to play. */
export const fetchSounds = () => fetchAll(SOUNDS)
/** Loads them once there is sound to play, as many as there is room for; returns what stops waiting for it. */
export function loadSounds() {
  let isWanted = true
  const stop = onAudio((c) => void loadAhead(c, SOUNDS, () => isWanted))
  return () => ((isWanted = false), stop())
}

/** How long one is heard (s); none, while its recording has not been here. */
export const longOf = (name: Sound) => secondsOf(WAYS[name].file) / (WAYS[name].rate ?? 1)
/** How long one of a gun's steps is heard (s). */
export const actLong = (act: GunAct) => longOf(`act-${act}`)

/** Where the voice goes that leads a driver (voice.ts): it is no sound of the world's, and is neither softened nor slowed with them. */
export const aside = (c: AudioContext): AudioNode => deskOf(c).strips[LEADS].level

/** What is heard now, and what was told last. */
export const soundState = () => ({ ...heardNow(), ...goingOnNow(), ...carsNow(), kept: keptNow(), told })
