// The mixing desk every sound of Weat goes through. Each kind (SOUND_KINDS) has a strip of its own: what the world does
// to it (slow and dull for one who has fallen, dull through a car's body), softened, evened, and as loud as the player
// has that kind; then all strips together, as loud as the player has all of it. Evened by itself, a shot does not press
// the rain or what someone says down with it. With the page out of sight nothing is heard, and nothing is begun.

import { audio } from '@/components/audio'
import { SOUND_KINDS, type SoundKind } from '@/shared/settings'

/** Above this it is softened (Hz): no sharp highs. */
const SOFT_HZ = 4500
/** What a sound passes on its way with nothing to dull it (Hz). */
const CLEAR_HZ = SOFT_HZ * 2
/** What is bright by nature is not softened, and passes this (Hz): the whine of a drone's motors, and what beeps. */
const BRIGHT_HZ = 14000
/** For one who has fallen the world sounds as slow as it looks: so much lower, dull above so much (Hz), and quieter (what is clear, only a little lower); how soon, and how soon it is as it was (s). */
const SLOW_RATE = 0.5
const SLOW_HZ = 480
const CLEAR_RATE = 0.8
const SLOW_GAIN = 0.8
const SLOWS_S = 0.3
const WAKES_S = 0.25
/** To one in a car what is outside, and its engine, comes through its body and its windows. */
const IN_CAR_HZ = 1600
const IN_CAR_S = 0.15
/** A volume is as it is set so soon, and nothing is heard of a page put away so soon (s). */
const TURNS_S = 0.03
/** All together no louder than this: from the first on it is bent down toward the second, where it would tear. */
const BENDS_FROM = 0.8
const MOST = 0.98
/** What comes may be so many times as loud as the top. */
const ROOM = 4

/** What the world does to what passes; with nothing to dull it, up to `clearHz` is heard. */
type Air = { clearHz: number; dull: BiquadFilterNode; far: GainNode }
/** `into`: the world's; `bright`: the world's too, not softened; `clear`: what is heard as it is, whatever the world does; `level`: as loud as the player has it. */
type Strip = { into: AudioNode; bright: AudioNode; clear: AudioNode; airs: readonly Air[]; level: GainNode }
export type Desk = { c: AudioContext; loud: GainNode; strips: Record<SoundKind, Strip> }
let desk: Desk | null = null
/** What has to be forgotten or stopped with the context, or as the page is put away. */
const ends = new Set<(c: AudioContext | null) => void>()
/** `end` is called as nothing is to go on any more: with the context it is still heard in, to fade there; or with none, which has gone already. */
export const onSilence = (end: (c: AudioContext | null) => void) => void ends.add(end)

let isSlow = false
let isInCar = false
let isAway = false
/** How loud all of it is, and each kind, 0 to 1, as the player has it. */
let volume = 1
const levels = Object.fromEntries(SOUND_KINDS.map((kind) => [kind, 1])) as Record<SoundKind, number>

const dullHz = (clearHz: number) => (isSlow ? SLOW_HZ : isInCar ? IN_CAR_HZ : clearHz)
/** What bends down the top of what is too loud, and leaves all else as it is. */
function bend() {
  const n = 2 ** 14 + 1
  return Float32Array.from({ length: n }, (_, i) => {
    const v = ((i / (n - 1)) * 2 - 1) * ROOM
    const over = Math.abs(v) - BENDS_FROM
    return over <= 0 ? v : Math.sign(v) * (BENDS_FROM + (MOST - BENDS_FROM) * Math.tanh(over / (MOST - BENDS_FROM)))
  })
}
function airOf(c: AudioContext, clearHz: number, out: AudioNode): Air {
  const dull = c.createBiquadFilter()
  dull.type = 'lowpass'
  dull.frequency.value = dullHz(clearHz)
  const far = c.createGain()
  far.gain.value = isSlow ? SLOW_GAIN : 1
  dull.connect(far).connect(out)
  return { clearHz, dull, far }
}
function strip(c: AudioContext, kind: SoundKind, out: AudioNode): Strip {
  const soft = c.createBiquadFilter()
  soft.type = 'lowpass'
  soft.frequency.value = SOFT_HZ
  const level = c.createGain()
  level.gain.value = levels[kind]
  const evened = c.createDynamicsCompressor()
  soft.connect(evened).connect(level).connect(out)
  const [world, bright] = [airOf(c, CLEAR_HZ, soft), airOf(c, BRIGHT_HZ, evened)]
  return { into: world.dull, bright: bright.dull, clear: soft, airs: [world, bright], level }
}
/** The desk of this context, made as it is first asked for. */
export function deskOf(c: AudioContext): Desk {
  if (desk?.c === c) return desk
  // (What was made for another context is no more.)
  for (const end of ends) end(null)
  playing.clear()
  const loud = c.createGain()
  loud.gain.value = volume
  const down = c.createGain()
  down.gain.value = 1 / ROOM
  const top = c.createWaveShaper()
  top.curve = bend()
  loud.connect(down).connect(top).connect(c.destination)
  return (desk = { c, loud, strips: Object.fromEntries(SOUND_KINDS.map((kind) => [kind, strip(c, kind, loud)])) as Desk['strips'] })
}
/** The desk, if there is one that is heard now: a context that runs, a page in sight, and the sound on. */
export function deskNow(): Desk | null {
  const c = audio()
  return c?.state === 'running' && !isAway && volume ? deskOf(c) : null
}
const heard = () => (desk && desk.c.state !== 'closed' ? desk : null)

/** Evenly to the ear, which hears half of what is there as nearly all of it. */
const loudOf = (percent: number) => (percent / 100) ** 2
/** How loud the player has it, 0 to 100; at 0 nothing is played. */
export function setVolume(percent: number) {
  const was = volume
  volume = loudOf(percent)
  const now = heard()
  now?.loud.gain.setTargetAtTime(volume, now.c.currentTime, TURNS_S)
  if (was && !volume) for (const end of ends) end(now?.c ?? null)
}
/** And how loud each kind is beside the others, 0 to 100. */
export function setLevels(all: Readonly<Record<SoundKind, number>>) {
  const now = heard()
  for (const kind of SOUND_KINDS) {
    const to = loudOf(all[kind])
    if (to === levels[kind]) continue
    levels[kind] = to
    now?.strips[kind].level.gain.setTargetAtTime(to, now.c.currentTime, TURNS_S)
  }
}
export const levelOf = (kind: SoundKind) => levels[kind]

/** The world's, playing now, and how fast each is played. */
const playing = new Map<AudioBufferSourceNode, number>()
/** One of the world's begins, so fast; slower while the world is slow. */
export function begin(source: AudioBufferSourceNode, rate: number) {
  source.playbackRate.value = rate * paceNow()
  playing.set(source, rate)
  source.addEventListener('ended', () => playing.delete(source))
}
/** It goes so fast from now on, soon (s). */
export function turnRate(c: AudioContext, source: AudioBufferSourceNode, rate: number, s: number) {
  if (rate === playing.get(source)) return
  playing.set(source, rate)
  source.playbackRate.setTargetAtTime(rate * paceNow(), c.currentTime, s)
}
/** How fast the world goes now, of 1; and what is clear in it. */
export const paceNow = () => (isSlow ? SLOW_RATE : 1)
export const clearPaceNow = () => (isSlow ? CLEAR_RATE : 1)

const airsOf = (now: Desk | null) => Object.values(now?.strips ?? {}).flatMap((s) => s.airs)
/** The player gets into a car, or out of it. */
export function hearFromCar(is: boolean) {
  if (is === isInCar) return
  isInCar = is
  const now = heard()
  for (const { clearHz, dull } of airsOf(now)) dull.frequency.setTargetAtTime(dullHz(clearHz), now!.c.currentTime, IN_CAR_S)
}
/** The world slows about the player, and all of its sounds with it, those that play too; or is as it was. Whether that is new. */
export function slowWorld(is: boolean) {
  if (is === isSlow) return false
  isSlow = is
  const now = heard()
  if (!now) return true
  const [at, s] = [now.c.currentTime, is ? SLOWS_S : WAKES_S]
  for (const { clearHz, dull, far } of airsOf(now)) {
    dull.frequency.setTargetAtTime(dullHz(clearHz), at, s)
    far.gain.setTargetAtTime(is ? SLOW_GAIN : 1, at, s)
  }
  for (const [source, rate] of playing) source.playbackRate.setTargetAtTime(rate * paceNow(), at, s)
  return true
}

// Another page or another app before this one: what goes on is told by the picture, which stands still then. (Back, components/audio.ts makes a new context.)
if (typeof document !== 'undefined')
  document.addEventListener('visibilitychange', () => {
    isAway = document.visibilityState === 'hidden'
    const now = heard()
    if (!isAway) return void now?.loud.gain.setTargetAtTime(volume, now.c.currentTime, TURNS_S)
    now?.loud.gain.setTargetAtTime(0, now.c.currentTime, TURNS_S)
    for (const end of ends) end(now?.c ?? null)
  })
