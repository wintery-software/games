// Plays the world's sounds, each from where it is, and what goes on round the player (rain, wind, water, machines, the
// cars near), each going round and turned up and down as told. What becomes of one on its way to who hears it, and which
// give way when there are too many, is worked out in mixer.ts. Each is a file, or some takes of one, in
// public/assets/sounds, by the name it has here: what each is, and what it is to sound like, is in sounds.json there,
// and how one is replaced in its README.md. recordings.ts loads them.

import { audio, onAudio } from '@/components/audio'
import type { Acoustics } from './acoustics'
import { isElectric, isTallCar, makeOf, MAKES, type Make } from './cars'
import { echoOf, type Size } from './echo'
import { Engine, ENGINES, Motor, type Turns } from './engine'
import { ACTS, type Fell, type GunAct } from './gunSounds'
import type { Around, Bird, Ground, Rowing, Sound, Stuff } from './hear'
import { APART_MS, farOf, isDulled, Lately, leastOf, MIDDLE_K, nearestOf, nearness, shiftOf, sideOf, throughAir, type Ear, type Place } from './mixer'
import { bagOf, lastsOf, MUTTER, mutterOf, type Mood, type Syllable, type Voice } from './mutter'
import type { RoomZoneId } from './rooms'
import { fetchAll, load, recordingOf, secondsOf, type Recording } from './recordings'
import { STILL, type Tyres } from './tyres'

/** How a sound is played: which recording (its name in public/assets/sounds), and which until that one is made, how loud close by, how far off it is heard (units), and how fast, and how much faster or slower by chance (a share; `STRAY`); `isPickup`: each is heard, however many at once (`PICKUPS`); `isClear`: heard as it is while all else is slow and dull. */
type Way = { file: string; until?: string; gain: number; heard: number; rate?: number; stray?: number; isPickup?: boolean; isClear?: boolean }
const STUFFS: Stuff[] = ['plant', 'earth', 'sand', 'stone', 'wood', 'metal', 'glass']
/** A step, walking: only just heard (the user's wish, 2026-12-22), and on all ground about as loud to the ear (which hears a dull thud less than a crunch). */
const STEP_GAIN: Record<Ground, number> = { stone: 0.04, asphalt: 0.051, wet: 0.018, plant: 0.015, dry: 0.023, earth: 0.049, gravel: 0.037, sand: 0.018, wood: 0.091, metal: 0.051, glass: 0.044, snow: 0.012, water: 0.023 }
const GROUNDS = Object.keys(STEP_GAIN) as Ground[]
const STEPS: Partial<Record<Ground, string>> = { plant: 'grass', dry: 'dry-grass', wet: 'wet-pavement', water: 'shallow-water' }
const stepOf = (g: Ground) => `footsteps/step-${STEPS[g] ?? g}`
const each = <K extends string, V extends string>(verb: V, of: readonly K[], way: (k: K) => Way) => Object.fromEntries(of.map((k) => [`${verb}-${k}`, way(k)])) as Record<`${V}-${K}`, Way>

/** A case on hard ground rings; elsewhere it hardly does. */
const CASE_GAIN: Record<Fell, number> = { hard: 0.2, metal: 0.17, wood: 0.3, soft: 0.22, water: 0.14 }

/** Quiet, all of them. (The ear hears low calls less.) */
const BIRD_GAIN: Record<Bird, number> = { crow: 0.1, pigeon: 0.18, 'collared-dove': 0.15, 'mourning-dove': 0.15, finch: 0.08, sparrow: 0.07, jay: 0.07, chaffinch: 0.08, 'horned-owl': 0.22, 'screech-owl': 0.14 }

/** A car's horn by where it was made, pressed for a moment and held. */
const horn = (make: Make, how: 'short' | 'long'): Way => ({ file: `vehicles/horn-${make}-${how}`, gain: 0.2, heard: 44 })

/** Those named for more than the moment they are of. */
const OPENING_FILES: Record<string, string> = { repair: 'lamp-repair', power: 'power-return' }

export const WAYS: Record<Sound, Way> = {
  ...each('step', GROUNDS, (g) => ({ file: stepOf(g), gain: STEP_GAIN[g], heard: 6 })),
  // (Running, a foot falls harder, and is off again sooner.)
  ...each('run', GROUNDS, (g) => ({ file: stepOf(g), gain: STEP_GAIN[g] * 1.4, heard: 10, rate: 1.1 })),
  ...each('jump', GROUNDS, (g) => ({ file: stepOf(g), gain: STEP_GAIN[g] * 1.4, heard: 10, rate: 1.12 })),
  ...each('land', GROUNDS, (g) => ({ file: stepOf(g), gain: STEP_GAIN[g] * 3, heard: 16, rate: 0.82 })),
  ...each('hit', STUFFS, (of) => ({ file: `blocks/${of}-hit`, gain: 0.32, heard: 14 })),
  ...each('break', STUFFS, (of) => ({ file: `blocks/${of}-break`, gain: 0.42, heard: 16 })),
  ...each('put', STUFFS, (of) => ({ file: `blocks/${of}-place`, gain: 0.38, heard: 14 })),
  'break-stone': { file: 'blocks/stone-break', gain: 0.5, heard: 16 },
  'put-stone': { file: 'blocks/stone-place', gain: 0.5, heard: 14 },
  splash: { file: 'player/water-splash', gain: 0.6, heard: 20 },
  fuse: { file: 'explosions/bomb-fuse', gain: 0.1, heard: 16 },
  blast: { file: 'explosions/explosion', gain: 0.75, heard: 45 },
  shot: { file: 'machines/cannon-shot', gain: 0.45, heard: 28 },
  hurt: { file: 'player/hurt', gain: 0.75, heard: 20 },
  // (The blow one falls by, heard by them alone; and a body meeting the ground.)
  death: { file: 'player/death-blow', gain: 1, heard: 10, isClear: true },
  fall: { file: 'player/body-fall', gain: 0.6, heard: 26, isClear: true },
  rise: { file: 'player/respawn', gain: 0.2, heard: 16, isClear: true, stray: 0 },
  thunder: { file: 'ambience/thunder', gain: 0.6, heard: 70 },
  leg: { file: 'machines/leg-step', gain: 0.3, heard: 22 },
  sheep: { file: 'ambience/sheep', gain: 0.26, heard: 16 },
  say: { file: 'machines/speak', gain: 0.3, heard: 16 },
  start: { file: 'machines/start', gain: 0.4, heard: 14 },
  swing: { file: 'melee/blunt-swing', gain: 0.16, heard: 12 },
  strike: { file: 'melee/blunt-hit', gain: 0.5, heard: 18 },
  'swing-blade': { file: 'melee/blade-swing', gain: 0.12, heard: 12 },
  'strike-blade': { file: 'melee/blade-hit', gain: 0.36, heard: 18 },
  'swing-fist': { file: 'melee/fist-swing', gain: 0.15, heard: 10 },
  'strike-fist': { file: 'melee/fist-hit', gain: 0.42, heard: 16 },
  // (A robot struck, by the same.)
  'strike-metal': { file: 'melee/blunt-hit-metal', gain: 0.5, heard: 18 },
  'strike-blade-metal': { file: 'melee/blade-hit-metal', gain: 0.36, heard: 18 },
  // (The opening's: opening.ts has when.)
  ...each('opening', ['escape', 'blackout', 'repair', 'power', 'typing', 'ranks'], (what) => ({ file: `opening/${OPENING_FILES[what] ?? what}`, gain: 0.5, heard: 60, stray: 0 })),
  // (What is heard of the robots, as robotVoices.ts has it: under the player's own weapons, and never a din.)
  'robot-idle': { file: 'robots/idle', gain: 0.16, heard: 18 },
  'robot-alert': { file: 'robots/alert', gain: 0.28, heard: 20 },
  'robot-attack': { file: 'robots/attack', gain: 0.28, heard: 14 },
  'robot-hurt': { file: 'robots/hurt', gain: 0.24, heard: 16 },
  'robot-death': { file: 'robots/death', gain: 0.4, heard: 22 },
  'robot-run': { file: 'robots/hound-run', gain: 0.24, heard: 20 },
  'robot-spray': { file: 'robots/sprayer-spray', gain: 0.3, heard: 20 },
  'robot-siren': { file: 'robots/patrol-siren', gain: 0.42, heard: 50 },
  'robot-vent': { file: 'robots/charger-vent', gain: 0.4, heard: 22 },
  'robot-burst': { file: 'robots/charger-burst', gain: 0.6, heard: 40 },
  'robot-hammer': { file: 'robots/demolisher-strike', gain: 0.45, heard: 28 },
  // (Coins are picked up as anything else is.)
  pick: { file: 'player/pick-up', gain: 0.28, heard: 8, isPickup: true },
  coins: { file: 'player/pick-up', gain: 0.28, heard: 8, isPickup: true },
  // (Something bought or sold; and a button of the page, only just heard.)
  trade: { file: 'ui/buy', gain: 0.24, heard: 8 },
  press: { file: 'ui/click', gain: 0.08, heard: 1, isClear: true, stray: 0 },
  level: { file: 'player/level-up', gain: 0.24, heard: 8 },
  search: { file: 'buildings/search', gain: 0.22, heard: 8 },
  eat: { file: 'player/eat', gain: 0.3, heard: 8 },
  drink: { file: 'player/drink', gain: 0.26, heard: 8 },
  treat: { file: 'player/use-medicine', gain: 0.2, heard: 8 },
  // (Each step of a gun, as it works, is worked and is filled: gunSounds.ts; and the note of the empty clip that a Garand's last shot flings out.)
  ...each('act', Object.keys(ACTS) as GunAct[], (a) => ({ file: `guns/${a}`, gain: ACTS[a], heard: 10, stray: 0 })),
  'clip-ping': { file: 'guns/garand-clip-ping', gain: 0.26, heard: 16 },
  // (Its case flung out, and falling: far under the shot. And its bullet, passing by or striking home.)
  'case-eject': { file: 'guns/case-eject', gain: 0.45, heard: 7, stray: 0.038 },
  ...each('case', Object.keys(CASE_GAIN) as Fell[], (on) => ({ file: `guns/case-${on}`, gain: CASE_GAIN[on], heard: 7, stray: 0.038 })),
  ...each('shell', ['hard', 'soft', 'wood', 'metal'] as const, (on) => ({ file: `guns/shell-${on}`, gain: 0.2, heard: 7, stray: 0.038 })),
  'bullet-pass': { file: 'guns/bullet-pass', gain: 0.7, heard: 9, stray: 0.05 },
  'bullet-ricochet': { file: 'guns/bullet-ricochet', gain: 0.45, heard: 30, stray: 0.05 },
  ...each('impact', ['stone', 'metal', 'wood', 'glass', 'earth', 'water', 'body'] as const, (of) => ({ file: `guns/impact-${of}`, gain: of === 'glass' ? 1 : 0.6, heard: 28, stray: 0.05 })),
  'gun-empty': { file: 'guns/dry-fire', gain: 0.24, heard: 6 },
  'gun-rimfireRifle': { file: 'guns/rimfire-rifle-shot', gain: 0.35, heard: 45, stray: 0.009 },
  'gun-pistol': { file: 'guns/pistol-shot', gain: 0.5, heard: 60, stray: 0.009 },
  'gun-revolver': { file: 'guns/revolver-shot', gain: 0.6, heard: 65, stray: 0.009 },
  'gun-shotgun': { file: 'guns/shotgun-shot', gain: 0.65, heard: 70, stray: 0.009 },
  'gun-huntingRifle': { file: 'guns/hunting-rifle-shot', gain: 0.65, heard: 80, stray: 0.009 },
  'gun-t3x': { file: 'guns/t3x-shot', gain: 0.62, heard: 80, stray: 0.009 },
  'gun-ar15': { file: 'guns/ar15-shot', gain: 0.42, heard: 72, stray: 0.009 },
  'gun-ddm4': { file: 'guns/ddm4-shot', gain: 0.42, heard: 72, stray: 0.009 },
  'gun-ak47': { file: 'guns/ak47-shot', gain: 0.48, heard: 76, stray: 0.009 },
  'gun-mcx': { file: 'guns/mcx-shot', gain: 0.31, heard: 40, stray: 0.009 },
  'gun-mp5': { file: 'guns/mp5-shot', gain: 0.37, heard: 50, stray: 0.009 },
  'gun-p320': { file: 'guns/p320-shot', gain: 0.5, heard: 60, stray: 0.009 },
  'gun-pdp': { file: 'guns/pdp-shot', gain: 0.5, heard: 60, stray: 0.009 },
  'gun-glock18': { file: 'guns/glock18-shot', gain: 0.32, heard: 58, stray: 0.009 },
  'gun-staccato': { file: 'guns/staccato-shot', gain: 0.48, heard: 60, stray: 0.009 },
  'gun-vector': { file: 'guns/vector-shot', gain: 0.33, heard: 55, stray: 0.009 },
  'gun-sr25': { file: 'guns/sr25-shot', gain: 0.6, heard: 78, stray: 0.009 },
  'gun-m14': { file: 'guns/m14-shot', gain: 0.48, heard: 80, stray: 0.009 },
  'gun-svd': { file: 'guns/svd-shot', gain: 0.62, heard: 80, stray: 0.009 },
  'gun-axmc': { file: 'guns/axmc-shot', gain: 0.7, heard: 90, stray: 0.009 },
  'gun-m82': { file: 'guns/m82-shot', gain: 0.8, heard: 100, stray: 0.009 },
  'gun-garand': { file: 'guns/garand-shot', gain: 0.68, heard: 80, stray: 0.009 },
  'gun-mosin': { file: 'guns/mosin-shot', gain: 0.74, heard: 82, stray: 0.009 },
  'gun-kar98k': { file: 'guns/kar98k-shot', gain: 0.7, heard: 80, stray: 0.009 },
  'gun-sks': { file: 'guns/sks-shot', gain: 0.75, heard: 76, stray: 0.009 },
  'gun-m1911': { file: 'guns/m1911-shot', gain: 0.62, heard: 60, stray: 0.009 },
  // (Those of a car someone drives. As it goes, it is `playEngines`.)
  ...each('engine-start', [...MAKES], (m) => ({ file: `vehicles/engine-${m}-start`, gain: 0.13, heard: 20 })),
  'engine-stop': { file: 'vehicles/engine-stop', gain: 0.11, heard: 20 },
  'car-door-open': { file: 'vehicles/door-open', gain: 0.3, heard: 14 },
  'car-door-shut': { file: 'vehicles/door-shut', gain: 0.36, heard: 18 },
  'car-no-fuel': { file: 'vehicles/engine-no-fuel', gain: 0.2, heard: 18 },
  'car-glass-crack': { file: 'vehicles/window-crack', gain: 0.4, heard: 22 },
  'car-glass-break': { file: 'vehicles/window-shatter', gain: 0.42, heard: 16 },
  'car-hit': { file: 'vehicles/body-damaged', gain: 0.32, heard: 14 },
  'car-crash-light': { file: 'vehicles/crash-light', gain: 0.5, heard: 30 },
  'car-crash-heavy': { file: 'vehicles/crash-heavy', gain: 0.5, heard: 30 },
  'tyre-burst': { file: 'vehicles/tire-burst', gain: 0.6, heard: 36 },
  // (The doors of shops and garages.)
  'door-open': { file: 'buildings/door-open', gain: 0.24, heard: 12 },
  'door-shut': { file: 'buildings/door-shut', gain: 0.24, heard: 12 },
  'shutter-up': { file: 'buildings/shutter-up', gain: 0.28, heard: 18 },
  'shutter-down': { file: 'buildings/shutter-down', gain: 0.28, heard: 18 },
  ...each('horn', [...MAKES], (m) => horn(m, 'short')),
  ...(Object.fromEntries(MAKES.map((m) => [`horn-${m}-long`, horn(m, 'long')])) as Record<`horn-${Make}-long`, Way>),
  // (In a lift, heard by who rides it alone.)
  'lift-shut': { file: 'buildings/elevator-door-shut', gain: 0.32, heard: 10 },
  'lift-ding': { file: 'buildings/elevator-ding', gain: 0.22, heard: 10 },
  'lift-open': { file: 'buildings/elevator-door-open', gain: 0.32, heard: 10 },
  // (Someone run into by a car.)
  ram: { file: 'vehicles/hit-person', gain: 0.5, heard: 30 },
  'taxi-lock': { file: 'vehicles/taxi-lock', gain: 0.4, heard: 45 },
  'taxi-reverse': { file: 'vehicles/taxi-reverse', gain: 0.36, heard: 40 },
  'taxi-rest': { file: 'vehicles/taxi-rest', gain: 0.24, heard: 28 },
  'taxi-destroyed': { file: 'vehicles/taxi-destroyed', gain: 0.5, heard: 40 },
  'ram-metal': { file: 'vehicles/hit-robot', gain: 0.5, heard: 34 },
  ...each('bird', Object.keys(BIRD_GAIN) as Bird[], (b) => ({ file: `ambience/bird-${b}`, gain: BIRD_GAIN[b], heard: 40 })),
}

/** What goes on, louder and quieter: round the player, and the tyres of each car near. */
type Looping = Exclude<keyof Around, 'from'> | keyof Tyres
/** What goes round: its recording, how loud at its most, and how long it takes to turn (s). (Where it goes round is found in it: take.ts.) */
export const LOOPS: Record<Looping, { file: string; gain: number; turnS: number }> = {
  rain: { file: 'ambience/rain-loop', gain: 0.32, turnS: 0.8 },
  wind: { file: 'ambience/wind-loop', gain: 0.22, turnS: 2 },
  water: { file: 'ambience/water-loop', gain: 0.2, turnS: 0.6 },
  wheels: { file: 'machines/wheels-loop', gain: 0.4, turnS: 0.2 },
  shower: { file: 'buildings/shower-loop', gain: 0.2, turnS: 0.25 },
  propeller: { file: 'machines/propeller-loop', gain: 0.35, turnS: 0.3 },
  lift: { file: 'buildings/elevator-ride-loop', gain: 0.3, turnS: 0.12 },
  fire: { file: 'ambience/fire-loop', gain: 0.24, turnS: 0.5 },
  servers: { file: 'opening/server-hall-loop', gain: 0.11, turnS: 0.6 },
  march: { file: 'opening/machine-march-loop', gain: 0.16, turnS: 0.6 },
  computers: { file: 'opening/cellar-loop', gain: 0.1, turnS: 0.6 },
  roll: { file: 'vehicles/roll-road-loop', gain: 0.11, turnS: 0.15 },
  rollRough: { file: 'vehicles/roll-rough-loop', gain: 0.16, turnS: 0.15 },
  skid: { file: 'vehicles/skid-road-loop', gain: 0.26, turnS: 0.06 },
  skidRough: { file: 'vehicles/skid-rough-loop', gain: 0.28, turnS: 0.06 },
}
/** What goes on piece by piece, each following on the last at the very moment, so often (s): made for that, they fade in and out into one another, and are never played faster or slower. */
export const ROWS: Record<Rowing, { file: string; gain: number; heard: number; everyS: number }> = {
  'robot-roll': { file: 'robots/courier-roll', gain: 0.14, heard: 10, everyS: 1.4 },
  'robot-rotor': { file: 'robots/sprayer-rotor', gain: 0.2, heard: 24, everyS: 2 },
  'robot-tracks': { file: 'robots/demolisher-tracks', gain: 0.32, heard: 22, everyS: 1 },
  'taxi-charge': { file: 'vehicles/taxi-charge', gain: 0.34, heard: 45, everyS: 2.5 },
}
/** Under this it is not heard, and its recording not fetched for it. */
const HEARD_MIN = 0.02

/** Of a gun's shots, each is heard, the fastest's too (ms). */
const SHOT_APART_MS = 30
/** Each thing picked up is heard. Those of a heap picked up at once come one just after another: how far apart (ms), nearer once so many (ms) are still to come, so that a heap does not go on; and how loud, while the one before still sounds (ms), so that many are no louder than one. */
const PICKUPS = { apartMs: 60, nearMs: 45, longMs: 450, soundMs: 110, gain: 0.7 }
/** Above this it is softened (Hz): no sharp highs. */
const SOFT_HZ = 4500

/** For one who has fallen the world sounds as slow as it looks: so much lower, dull above so much (Hz), and quieter (what is clear, only a little lower); how soon, and how soon it is as it was (s). */
const SLOW_RATE = 0.5
const SLOW_HZ = 480
const CLEAR_RATE = 0.8
const SLOW_GAIN = 0.8
const SLOWS_S = 0.3
const WAKES_S = 0.25

/** `out`: where the world's sounds go, through `dull`; `clear`: where one goes that is no part of it. */
let chain: { c: AudioContext; out: AudioNode; clear: AudioNode; loud: GainNode; dull: BiquadFilterNode; far: GainNode } | null = null
let isSlow = false
/** Whether the player sits in a car: what is outside, and its engine, comes to them through its body and its windows. */
let isInCar = false
const IN_CAR_HZ = 1600
const IN_CAR_S = 0.15
/** How loud all of it is, 0 to 1, as the player has it. */
let volume = 1
/** The world's, playing now, and how fast each is played. */
const playing = new Map<AudioBufferSourceNode, number>()
const lately = new Lately()
/** Which take of each was played last, by whose it was: the next is another. */
const cuts = new Map<string, number>()
/** (Of whoever is long gone it need not be known.) */
const CUTS_MOST = 1000
const cutAfter = (last: number | undefined, n: number) => (n < 2 ? 0 : last !== undefined ? (last + 1 + Math.floor(Math.random() * (n - 1))) % n : Math.floor(Math.random() * n))
/** No two of one kind are quite as fast as each other: by so much, faster or slower (half a semitone). */
const STRAY = 0.03
/** When the last thing picked up is heard (ms). */
let pickupAt = -Infinity
/** When a thing picked up `now` is heard, the last one at `last` (ms): it sets out for who has it just then, too (play.ts). */
export const nextPickup = (last: number, now: number) => Math.max(now, last + (last - now > PICKUPS.longMs ? PICKUPS.nearMs : PICKUPS.apartMs))
/** For a thing picked up now: how long until it is heard (ms), and how loud (0 to 1). */
export function pickupIn(now: number) {
  const at = nextPickup(pickupAt, now)
  const k = at - pickupAt < PICKUPS.soundMs ? PICKUPS.gain : 1
  pickupAt = at
  return { lateMs: at - now, k }
}

function chainOf(c: AudioContext) {
  if (chain?.c === c) return chain
  const soft = c.createBiquadFilter()
  soft.type = 'lowpass'
  soft.frequency.value = SOFT_HZ
  const even = c.createDynamicsCompressor()
  const loud = c.createGain()
  loud.gain.value = volume
  soft.connect(even).connect(loud).connect(c.destination)
  const dull = c.createBiquadFilter()
  dull.type = 'lowpass'
  dull.frequency.value = dullHz()
  const far = c.createGain()
  far.gain.value = isSlow ? SLOW_GAIN : 1
  dull.connect(far).connect(soft)
  playing.clear()
  // (What was made for another context is no more.)
  for (const all of [voices, muttering, loops, cars, arounds, rows]) all.clear()
  return (chain = { c, out: dull, clear: soft, loud, dull, far })
}

// ── Where each comes from ──

/** Who hears, as the page has it now; null: before there is anyone. */
let ear: Ear | null = null
/** What moves is heard to, so soon (s); and less of a change than this is none. */
const MOVES_S = 0.04
const LITTLE = 0.01
/** One's own (nearer than this, m) is heard in the middle, and goes along with who hears it. */
const OWN_R = 0.8
/** What is heard as far as this at the least may be behind a wall (m). */
const VEILS_FROM_R = 28
const veilOf = (at: Place) => ear?.veilOf?.(at) ?? 0

/** Turns `param` to `to`, unless it is there: a word to the audio for each of them, each frame, is too many. */
function turnTo(c: BaseAudioContext, param: AudioParam, told: Map<AudioParam, number>, to: number, s: number) {
  const was = told.get(param)
  if (was !== undefined && Math.abs(to - was) <= LITTLE * Math.max(Math.abs(was), 0.05)) return
  told.set(param, to)
  param.setTargetAtTime(to, c.currentTime, s)
}
/** The way of one sound, or of all that one thing makes, from where it is to who hears it: put `into` it, it comes out to its side, and as loud and as dull as it is from there. */
class Path {
  readonly into: GainNode
  private pan: StereoPannerNode
  private dull: BiquadFilterNode | null = null
  private told = new Map<AudioParam, number>()
  at: Place
  veil: number
  /** `heard`: how far (m; none: it grows neither dull nor weak by being far off); `isFading`: it is as loud as it is from there, and not told so already; `mayDull`: it may come to be dull, though it is not yet. */
  constructor(
    readonly c: AudioContext,
    out: AudioNode,
    private what: { at: Place; loud?: number; heard?: number; isFading?: boolean; veil?: number; mayDull?: boolean },
  ) {
    this.at = what.at
    this.veil = what.veil ?? 0
    const now = this.now()
    this.into = c.createGain()
    this.into.gain.value = now.k
    this.pan = c.createStereoPanner()
    this.pan.pan.value = now.side
    this.told.set(this.into.gain, now.k).set(this.pan.pan, now.side)
    if (what.mayDull || isDulled(now.hz)) {
      this.dull = c.createBiquadFilter()
      this.dull.type = 'lowpass'
      this.dull.frequency.value = now.hz
      this.told.set(this.dull.frequency, now.hz)
      this.into.connect(this.dull).connect(this.pan)
    } else this.into.connect(this.pan)
    this.pan.connect(out)
  }
  private now() {
    const far = ear ? farOf(ear, this.at) : 0
    const { loud = 1, heard = Infinity, isFading } = this.what
    const air = throughAir(far / heard, this.veil)
    return { k: MIDDLE_K * loud * air.k * (isFading ? nearness(far, heard) : 1), hz: air.hz, side: ear ? sideOf(ear, this.at) : 0 }
  }
  /** As loud as it comes to the ear. */
  get k() {
    return this.told.get(this.into.gain)! / MIDDLE_K
  }
  turn(s = MOVES_S) {
    const now = this.now()
    turnTo(this.c, this.into.gain, this.told, now.k, s)
    turnTo(this.c, this.pan.pan, this.told, now.side, s)
    if (this.dull) turnTo(this.c, this.dull.frequency, this.told, now.hz, s)
  }
  /** What still comes this way is gone so soon (s). */
  fade(s: number) {
    this.into.gain.setTargetAtTime(0, this.c.currentTime, s)
  }
  /** Nothing comes this way any more. */
  end() {
    this.pan.disconnect()
  }
}
/** Told every frame, before all else that is heard in it: where who hears is. Whatever is heard now turns with it. */
export function hearFrom(now: Ear | null) {
  ear = now
  if (!now || !chain || chain.c !== audio()) return
  for (const v of voices) v.path?.turn()
  for (const [who, m] of muttering) m.until > chain.c.currentTime ? m.path.turn() : (muttering.delete(who), m.path.end())
  for (const p of arounds.values()) p.turn(AROUND_MOVES_S)
}

// ── The room they are in ──

/** What of a sound rings on in a room that echoes, and how much louder it is there: a shot; all else, hardly. (As it was recorded, but for that.) */
const RINGS = { shot: { k: 1.7, rings: 1.1 }, other: { k: 1, rings: 0.12 } }
const ringsOf = (name: Sound) => (name.startsWith('gun-') ? RINGS.shot : RINGS.other)
/** From this share of as far as it is heard on, less rings, down to nothing where it ends. */
const RINGS_TO = 0.8
/** How loud what rings on is, beside the sound itself. */
const ECHO_GAIN = 1
/** A zone's sounds are heard anew as its doors open and shut so soon (s); and are gone so soon for one who has left the room. */
const ZONE_TURNS_S = 0.05
const ZONE_GONE_S = 0.35
/** Where the sounds of each zone of the room they are in go (acoustics.ts), and what of them rings on; as they are let through now. */
type ZoneWay = { c: AudioContext; into: GainNode; rings: AudioNode | null; hz: BiquadFilterNode; gain: GainNode; now: { gain: number; hz: number } }
const zones = new Map<RoomZoneId, ZoneWay>()

/** The room the player is in now: how each of its zones is heard, and which echo, each by how large it is; null: none with any. Told every frame. */
export function setAcoustics(now: { heard: Acoustics; echoes: ReadonlyMap<RoomZoneId, Size> } | null) {
  const c = audio()
  if (!c || c.state !== 'running') return
  for (const [id, way] of zones) {
    const heard = now?.heard.get(id)
    if (way.c === c && heard) continue
    zones.delete(id)
    if (way.c.state !== 'closed') way.gain.gain.setTargetAtTime(0, way.c.currentTime, ZONE_GONE_S)
  }
  for (const [id, heard] of now?.heard ?? []) {
    let way = zones.get(id)
    if (!way) {
      const [into, hz, gain] = [c.createGain(), c.createBiquadFilter(), c.createGain()]
      hz.type = 'lowpass'
      hz.frequency.value = heard.hz
      gain.gain.value = heard.gain
      into.connect(hz).connect(gain).connect(chainOf(c).out)
      const size = now!.echoes.get(id)
      let rings: AudioNode | null = null
      if (size) {
        const ears = echoOf(size, c.sampleRate, Math.random)
        const buffer = c.createBuffer(2, ears[0].length, c.sampleRate)
        ears.forEach((a, i) => buffer.copyToChannel(a as Float32Array<ArrayBuffer>, i))
        const echo = c.createConvolver()
        echo.buffer = buffer
        const loud = c.createGain()
        loud.gain.value = ECHO_GAIN
        echo.connect(loud).connect(hz)
        rings = echo
      }
      zones.set(id, (way = { c, into, rings, hz, gain, now: heard }))
    }
    if (Math.abs(heard.gain / way.now.gain - 1) < 0.01 && Math.abs(heard.hz / way.now.hz - 1) < 0.01) continue
    way.now = heard
    way.gain.gain.setTargetAtTime(heard.gain, c.currentTime, ZONE_TURNS_S)
    way.hz.frequency.setTargetAtTime(heard.hz, c.currentTime, ZONE_TURNS_S)
  }
}

/** Where goes what is no sound of the world's, and is neither softened nor slowed with them: as loud as the player has it. */
export const aside = (c: AudioContext): AudioNode => chainOf(c).loud
/** One of the world's begins, so fast; slower while the world is slow. */
function begin(source: AudioBufferSourceNode, rate: number) {
  source.playbackRate.value = rate * (isSlow ? SLOW_RATE : 1)
  playing.set(source, rate)
  source.addEventListener('ended', () => playing.delete(source))
}
/** How loud the player has it, 0 to 100: evenly to the ear, which hears half of what is there as nearly all of it. */
export function setVolume(percent: number) {
  volume = (percent / 100) ** 2
  if (chain && chain.c.state !== 'closed') chain.loud.gain.setTargetAtTime(volume, chain.c.currentTime, 0.03)
}
const dullHz = () => (isSlow ? SLOW_HZ : isInCar ? IN_CAR_HZ : SOFT_HZ * 2)
/** The player gets into a car, or out of it. */
export function hearFromCar(is: boolean) {
  if (is === isInCar) return
  isInCar = is
  if (chain && chain.c.state !== 'closed') chain.dull.frequency.setTargetAtTime(dullHz(), chain.c.currentTime, IN_CAR_S)
}
/** The world slows about the player, and all of its sounds with it, those that play too; or is as it was. */
export function slowSounds(is: boolean) {
  if (is === isSlow) return
  isSlow = is
  if (is) hushMutter()
  if (!chain || chain.c.state === 'closed') return
  const { c, dull, far } = chain
  const [now, s] = [c.currentTime, is ? SLOWS_S : WAKES_S]
  dull.frequency.setTargetAtTime(dullHz(), now, s)
  far.gain.setTargetAtTime(is ? SLOW_GAIN : 1, now, s)
  // (What is still to follow was to come by the other pace: begun anew.)
  for (const id of rows.keys()) endRow(c, id)
  for (const [source, rate] of playing) source.playbackRate.setTargetAtTime(rate * (is ? SLOW_RATE : 1), now, s)
}

/** Those heard once at a time; what goes round is fetched as it is first heard. */
const SOUNDS = new Set([...[...Object.values(WAYS), ...Object.values(ROWS)].map((w) => w.file), MUTTER.file])
/** Fetches them all, that they are there once there is sound to play. */
export const fetchSounds = () => {
  fetchAll(SOUNDS)
}
/** Loads them once there is sound to play; returns what stops waiting for it. */
export const loadSounds = () =>
  onAudio((c) => {
    for (const id of SOUNDS) void load(c, id)
  })

/** How long one is heard (s); none, while its recording is not there. */
export const longOf = (name: Sound) => secondsOf(WAYS[name].file) / (WAYS[name].rate ?? 1)
/** How long one of a gun's steps is heard (s). */
export const actLong = (act: GunAct) => longOf(`act-${act}`)

// ── One sound, once ──

/** Heard now. `rank`: how much it matters beside how loud it is; `path`: none for one's own. */
type Heard = { name: Sound; source: AudioBufferSourceNode; gain: GainNode; own: number; path: Path | null; rank: number; readonly loud: number }
const voices = new Set<Heard>()
/** So many at once: a phone has less to spare. */
const VOICES_MOST = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 32 : 64
/** One that gives way is gone so soon (s). */
const GIVES_WAY_S = 0.02
/** What one must hear, and what is only there besides: a case that falls, a step, a bird; and one's own before another's. */
const RANKS: readonly (readonly [RegExp, number])[] = [[/^(gun|bullet|horn|robot-(alert|attack|siren|vent|burst|hammer)|taxi-(lock|destroyed)|car-crash|ram|blast|fuse|hurt|death|rise)/, 4], [/^(case|shell|step|run|land|jump|bird|act|car-hit|impact|robot-idle)/, 1]]
const OWN_RANK = 4
const rankOf = (name: Sound, isOwn: boolean) => (RANKS.find(([of]) => of.test(name))?.[1] ?? 2) * (isOwn ? OWN_RANK : 1)

/** How one is told. `k` (0 to 1): as hard as it can be; `zone`: of the room they are in, where it is; `who`: whose it is, where that tells two of a kind apart; `of`: what makes it, that it goes along with; `inS`: only so soon; `cut`: which of its recordings (from 0), where that is not left to chance. */
export type How = { k?: number; zone?: RoomZoneId | null; who?: string; of?: Place; inS?: number; cut?: number }
/** Why one told was not heard: out of earshot, no recording of it, one and the same as one just heard, or too many. */
type Missed = 'far' | 'none' | 'same' | 'many'
/** The last of those told, for the dev panel and the checks. `side`: -1 (left) to 1. */
export type Told = { name: Sound; at: number; far: number; missed?: Missed; cut?: number; rate?: number; side?: number; k?: number }
const told: Told[] = []
const TOLD_MOST = 200
/** Under this it is nothing beside what else is heard, and no voice is given it. */
const NOTHING_K = 0.0004

/** Plays one that is heard from `at`; null: it is in the ear. */
export function playSound(name: Sound, at: Place | null, { k = 1, zone = null, who = '', of, inS = 0, cut: chosen }: How = {}) {
  const c = audio()
  const way = WAYS[name]
  if (!c || c.state !== 'running') return
  const { out, clear } = chainOf(c)
  const now = performance.now()
  const far = at && ear ? farOf(ear, at) : 0
  const tell = (more: Partial<Told>) => {
    told.push({ name, at: now, far, ...more })
    if (told.length > TOLD_MOST) told.shift()
  }
  if (far > way.heard) return tell({ missed: 'far' })
  const recording = recordingOf(way.file) ?? (way.until ? recordingOf(way.until) : undefined)
  if (!recording) return tell({ missed: 'none' })
  if (!way.isPickup && !lately.isNew(name, { x: 0, y: 0, z: 0, ...at, at: now, who }, name.startsWith('gun-') ? SHOT_APART_MS : APART_MS)) return tell({ missed: 'same' })
  const { lateMs, k: many } = way.isPickup ? pickupIn(now) : { lateMs: 0, k: 1 }
  const isOwn = !at || far < OWN_R
  const by = way.isClear || !zone ? undefined : zones.get(zone)
  const isEchoed = by?.c === c && !!by.rings
  const { k: louder, rings } = isEchoed ? ringsOf(name) : { k: 1, rings: 0 }
  const full = way.gain * recording.k * k * many
  const own = full * louder
  // (In a room its walls are told by its zones.)
  const veil = isOwn || zone || way.heard < VEILS_FROM_R ? 0 : veilOf(at)
  const rank = rankOf(name, isOwn)
  const loud = own * (isOwn ? 1 : nearness(far, way.heard) * throughAir(far / way.heard, veil).k)
  if (loud < NOTHING_K && !isEchoed) return tell({ missed: 'far' })
  if (voices.size >= VOICES_MOST) {
    const least = leastOf(voices, { loud, rank })
    if (!least) return tell({ missed: 'many' })
    voices.delete(least)
    least.gain.gain.setTargetAtTime(0, c.currentTime, GIVES_WAY_S)
    least.source.stop(c.currentTime + GIVES_WAY_S * 5)
  }
  // Any of its recordings but the last one played.
  const { takes } = recording
  const [whose, n] = [`${name} ${who}`, takes.length]
  const cut = chosen === undefined ? cutAfter(cuts.get(whose), n) : chosen % n
  if (cuts.size > CUTS_MOST) cuts.clear()
  cuts.set(whose, cut)
  const take = takes[cut]
  const source = c.createBufferSource()
  source.buffer = take.buffer
  const rate = (way.rate ?? 1) * (1 + (Math.random() * 2 - 1) * (way.stray ?? STRAY))
  if (way.isClear) source.playbackRate.value = rate * (isSlow ? CLEAR_RATE : 1)
  else begin(source, rate)
  const to = way.isClear ? clear : by?.c === c ? by.into : out
  const path = isOwn ? null : new Path(c, to, { at: of ?? at, loud: own, heard: way.heard, isFading: true, veil })
  const gain = path?.into ?? c.createGain()
  if (!path) (gain.gain.value = own), gain.connect(to)
  source.connect(gain)
  if (isEchoed) {
    // (Wherever in it one stands, the walls give back as much; but where it is no more heard, nor are they.)
    const sent = c.createGain()
    sent.gain.value = full * rings * Math.min(1, (1 - far / way.heard) / (1 - RINGS_TO))
    source.connect(sent).connect(by!.rings!)
  }
  const voice: Heard = { name, source, gain, own, path, rank, get loud() { return path?.k ?? own } }
  voices.add(voice)
  source.addEventListener('ended', () => (voices.delete(voice), path ? path.end() : gain.disconnect()))
  source.start(c.currentTime + inS + lateMs / 1000, take.from)
  tell({ cut, rate, side: isOwn || !ear ? 0 : sideOf(ear, at), k: loud })
}
/** All that is heard of these is broken off: gone so soon (s). */
export function breakOff(of: RegExp, s: number) {
  for (const voice of voices) {
    if (!of.test(voice.name)) continue
    voices.delete(voice)
    const { gain, source, path } = voice
    const { context: c } = gain
    if (path) path.fade(s / 3)
    else gain.gain.setTargetAtTime(0, c.currentTime, s / 3)
    source.stop(c.currentTime + s * 2)
  }
}
/** What is heard now, and what was told last. */
export const soundState = () => ({ voices: voices.size, most: VOICES_MOST, loops: loops.size, cars: cars.size, rows: rows.size, told })

// ── What people mutter ──

/** How loud to who is spoken to, and to anyone else about; and how far off it is heard (m). */
const MUTTER_GAIN = { to: 0.3, by: 0.14 }
const MUTTER_HEARD = 12
/** To who is spoken to it is never weaker than from here (m): along a long counter, whoever answers may stand far off. */
const MUTTER_ACROSS = 3
/** A syllable begins and ends so softly (s): short, so as not to swallow its consonants. */
const MUTTER_IN_S = 0.003
const MUTTER_OUT_S = 0.01
/** Between what one of them has just said and the next (s). */
const MUTTER_REST_S = 0.12
let bag: { n: number; draw: () => number } | null = null
/** What each says now, by who they are: in what tone, its syllables that are yet to end, each when (by the context's clock), and how long all of it goes on. */
const muttering = new Map<string, { c: AudioContext; mood: Mood; until: number; path: Path; syllables: { source: AudioBufferSourceNode; at: number; until: number }[] }>()

export type Muttered = { voice: Voice; mood: Mood; n: number; at: Place; isToMe: boolean; zone: RoomZoneId | null }

/** One syllable into `out`, from `at` on, its source for whoever would stop it. */
export function playSyllable(c: BaseAudioContext, { buffer, from: first }: Recording['takes'][number], { s, from, to, k }: Syllable, at: number, out: AudioNode, slow = 1) {
  const [source, gain] = [c.createBufferSource(), c.createGain()]
  source.buffer = buffer
  source.playbackRate.setValueAtTime(from * slow, at)
  source.playbackRate.linearRampToValueAtTime(to * slow, at + s)
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(k, at + MUTTER_IN_S)
  gain.gain.setValueAtTime(k, at + s - MUTTER_OUT_S)
  gain.gain.linearRampToValueAtTime(0, at + s)
  source.connect(gain).connect(out)
  source.start(at, first)
  source.stop(at + s)
  return source
}

/** Someone says something: who, in what tone, so many syllables of it, from `at`; `isToMe`: to the player. (The same again while they still say it is not said twice; anything else comes once they have broken off.) */
export function mutter(who: string, { voice, mood, n, at: there, isToMe, zone }: Muttered) {
  const c = audio()
  const far = ear ? farOf(ear, there) : 0
  const recording = recordingOf(MUTTER.file)
  if (!c || c.state !== 'running' || !recording || (far > MUTTER_HEARD && !isToMe)) return
  const was = muttering.get(who)
  const isSaying = was?.c === c && was.until > c.currentTime
  if (isSaying && was.mood === mood) return
  if (isSaying) hushMutter(who)
  const from = Math.max(c.currentTime + 0.02, isSaying ? was.until + MUTTER_REST_S : 0)
  const { takes } = recording
  if (bag?.n !== takes.length) bag = { n: takes.length, draw: bagOf(takes.length, Math.random) }
  const said = mutterOf(voice, mood, n, bag.draw, Math.random, (cut) => takes[cut].s)
  const by = zone ? zones.get(zone) : undefined
  const { out } = chainOf(c)
  const loud = recording.k * (isToMe ? MUTTER_GAIN.to : MUTTER_GAIN.by) * nearness(isToMe ? Math.min(far, MUTTER_ACROSS) : far, MUTTER_HEARD)
  const path = new Path(c, by?.c === c ? by.into : out, { at: there, loud })
  const slow = isSlow ? SLOW_RATE : 1
  muttering.set(who, {
    c,
    mood,
    until: from + lastsOf(said),
    path,
    syllables: said.map((one) => {
      const at = from + one.at
      const source = playSyllable(c, takes[one.cut], one, at, path.into, slow)
      return { source, at, until: at + one.s }
    }),
  })
}
/** Whoever it is says no more: the syllable they are at is still heard to its end. (None: all of them.) */
export function hushMutter(who?: string) {
  for (const [id, is] of muttering) {
    if (who !== undefined && id !== who) continue
    const now = is.c.currentTime
    const going = is.syllables.filter((one) => one.at <= now)
    for (const one of is.syllables) if (one.at > now) one.source.disconnect()
    Object.assign(is, { syllables: going, until: Math.min(is.until, Math.max(now, going.at(-1)?.until ?? now)) })
    if (is.until <= now) muttering.delete(id)
  }
}

// ── What goes on ──

/** One that goes round: `silentAt`: since when it is not heard (by the context's clock). */
type Loop = { source: AudioBufferSourceNode; gain: GainNode; to: number; silentAt: number | null }
/** By what makes it. */
const loops = new Map<string, Loop>()
/** Not heard for so long, one is let go (s): what comes back sooner, as a tyre that skids again, goes on. */
const LOOP_RESTS_S = 3
/** One that could not be fetched is asked for again only after so long (ms). */
const AGAIN_MS = 5000
const askedAt = new Map<string, number>()
/** Its recording, if it is there; asked for if not. */
function loopRecording(c: AudioContext, file: string) {
  const is = recordingOf(file)
  if (is) return is
  const now = performance.now()
  if (now - (askedAt.get(file) ?? -Infinity) > AGAIN_MS) askedAt.set(file, now), void load(c, file)
}
/** One of them as it is now: so loud, from 0 to 1, and so fast. It begins once its recording is there, if it is to be heard then, and at once as it is to be then. */
function turnLoop(c: AudioContext, id: string, name: Looping, now: number, into: () => AudioNode, rate = 1) {
  const { file, gain: most, turnS } = LOOPS[name]
  const k = now < HEARD_MIN ? 0 : now
  let is = loops.get(id)
  if (!is) {
    const recording = k ? loopRecording(c, file) : undefined
    if (!recording) return
    const [{ buffer, s }] = recording.takes
    const source = c.createBufferSource()
    Object.assign(source, { buffer, loop: true })
    begin(source, rate)
    const gain = c.createGain()
    gain.gain.value = 0
    source.connect(gain).connect(into())
    // (Not always from its beginning: two cars side by side are two.)
    source.start(0, Math.random() * s)
    loops.set(id, (is = { source, gain, to: 0, silentAt: null }))
  }
  const to = most * (recordingOf(file)?.k ?? 1) * k ** 0.8
  if (Math.abs(to - is.to) > LITTLE * is.to) (is.to = to), is.gain.gain.setTargetAtTime(to, c.currentTime, turnS)
  if (rate !== playing.get(is.source)) turnRate(c, is.source, rate)
  if (k) is.silentAt = null
  else if (c.currentTime - (is.silentAt ??= c.currentTime) > LOOP_RESTS_S) endLoop(c, id, 0)
}
function endLoop(c: AudioContext, id: string, goneS: number) {
  const is = loops.get(id)
  if (!is) return
  loops.delete(id)
  is.gain.gain.setTargetAtTime(0, c.currentTime, goneS)
  is.source.stop(c.currentTime + goneS * 6)
}
function turnRate(c: AudioContext, source: AudioBufferSourceNode, rate: number) {
  playing.set(source, rate)
  source.playbackRate.setTargetAtTime(rate * (isSlow ? SLOW_RATE : 1), c.currentTime, ENGINE_TURNS_S)
}

/** Where what does not come from all round is heard from. */
const arounds = new Map<Looping, Path>()
/** From one fire to the next it goes over evenly (s). */
const AROUND_MOVES_S = 0.25
/** What goes on round the player now. A recording is fetched the first time it is heard. */
export function setAround({ from, ...all }: Around) {
  const c = audio()
  if (!c || c.state !== 'running') return
  const { out } = chainOf(c)
  for (const [name, k] of Object.entries(all) as [Exclude<keyof Around, 'from'>, number][]) {
    const at = from?.[name as keyof typeof from]
    const path = arounds.get(name)
    if (path && at) path.at = at
    turnLoop(c, name, name, k, () => {
      path?.end()
      arounds.delete(name)
      if (!at) return out
      const made = new Path(c, out, { at })
      arounds.set(name, made)
      return made.into
    })
  }
}

/** One that goes on piece by piece now: what makes it, and where that is. */
export type RowHeard = { name: Rowing; who: string; at: Place }
/** `next`: when the next piece begins (by the context's clock); `pieces`: those that sound, or are still to. */
type Row = { path: Path; far: number; next: number; cut?: number; pieces: { source: AudioBufferSourceNode; at: number }[] }
const rows = new Map<string, Row>()
/** So many are heard at once, the nearest. */
const ROWS_MOST = 6
/** A piece is given to the audio so long before its time (s): a picture that comes late does not hold it up. */
const ROW_AHEAD_S = 0.5
/** One that goes on no more is gone so soon (s). */
const ROW_GONE_S = 0.08

function endRow(c: AudioContext, id: string) {
  const is = rows.get(id)
  if (!is) return
  rows.delete(id)
  const now = c.currentTime
  is.path.fade(ROW_GONE_S)
  for (const { source, at } of is.pieces) at > now ? (source.stop(), source.disconnect()) : source.stop(now + ROW_GONE_S * 5)
}
/** All of them now, told every frame: one that is not among them breaks off, and what was to follow with it. */
export function setRows(all: readonly RowHeard[]) {
  const c = audio()
  if (!c || c.state !== 'running') return
  const { out } = chainOf(c)
  const there = all.map((r) => ({ ...r, id: `${r.name} ${r.who}`, far: ear ? farOf(ear, r.at) : 0 })).filter((r) => r.far < ROWS[r.name].heard)
  const heard = nearestOf(there, ROWS_MOST, (r) => rows.has(r.id))
  for (const id of rows.keys()) if (!heard.some((r) => r.id === id)) endRow(c, id)
  for (const [i, { id, name, who, at, far }] of heard.entries()) {
    const { file, gain, heard: most, everyS } = ROWS[name]
    const recording = loopRecording(c, file)
    if (!recording) continue
    let is = rows.get(id)
    if (!is) rows.set(id, (is = { path: new Path(c, out, { at, loud: gain * recording.k, heard: most, isFading: true, veil: veilOf(at), mayDull: true }), far, next: 0, cut: cuts.get(`${name} ${who}`), pieces: [] }))
    if (i === looked % heard.length) is.path.veil = veilOf(at)
    is.path.at = at
    is.path.turn(ENGINE_TURNS_S)
    if (is.next > c.currentTime + ROW_AHEAD_S) continue
    // (Too late for its time, it begins now.)
    const from = Math.max(is.next, c.currentTime + 0.02)
    is.cut = cutAfter(is.cut, recording.takes.length)
    cuts.set(`${name} ${who}`, is.cut)
    const source = c.createBufferSource()
    source.buffer = recording.takes[is.cut].buffer
    begin(source, 1)
    source.connect(is.path.into)
    source.start(from)
    is.pieces = [...is.pieces.filter((p) => p.at + everyS * 2 > c.currentTime), { source, at: from }]
    is.next = from + everyS / (isSlow ? SLOW_RATE : 1)
  }
}

/** A car that is heard: whose (its id, and how it looks), where it is, how fast it goes (m/s), whether its engine runs and is given gas, whether the player sits in it, and what its tyres do (as loud as they are from there). */
export type CarHeard = { id: number; look: number; at: Place; v: number; isRunning: boolean; isPulling: boolean; isOwn: boolean; tyres: Tyres }
const ENGINE_GAIN = 0.2
const ENGINE_FAR = 40
/** So many are heard at once, the nearest, each by itself. */
const CARS_MOST = 4
/** How soon it turns faster or slower, and is louder or quieter; and how soon one is gone that runs no more (s). */
const ENGINE_TURNS_S = 0.09
const ENGINE_GONE_S = 0.08
/** One that stands is first heard so late (s): it may have only now been started, and that is a sound of its own. */
const ENGINE_CATCHES_S = 1.1
/** How fast it comes nearer or goes is told over so long (s); a leap of its place is no speed (m/s). */
const COMES_S = 0.15
const COMES_MOST_V = 60
/** `rateK` and `k`: how much faster, and louder, its recording is to be played than the one its engine was made by. */
type Part = { source: AudioBufferSourceNode; gain: GainNode; rateK: number; k: number }
/** `goesV`: how fast it goes away (m/s). */
type CarHere = { path: Path; far: number; at: number; goesV: number; engine: { from: number; turns: Turns; parts: Part[] } | null }
const cars = new Map<number, CarHere>()
/** Whose turn it is to be looked for behind a wall, by turns: one a frame. */
let looked = 0
let areTyresAsked = false

function endEngine(c: AudioContext, is: CarHere) {
  for (const { gain, source } of is.engine?.parts ?? []) gain.gain.setTargetAtTime(0, c.currentTime, ENGINE_GONE_S), source.stop(c.currentTime + ENGINE_GONE_S * 6)
  is.engine = null
}
/** Its engine, begun; null, while its recordings are not there. */
function startEngine(c: AudioContext, { look, v, isPulling }: CarHeard, into: AudioNode): CarHere['engine'] {
  const turns: Turns = isElectric(look) ? new Motor() : new Engine(ENGINES[makeOf(look)], isTallCar(look))
  const all = turns.loops.map(({ file }) => loopRecording(c, file))
  if (!all.every((r) => !!r)) return null
  const at = turns.turnsAt(v, isPulling, c.currentTime)
  // (Both of its recordings from the same place on, but not where another's are.)
  const from = Math.random() * Math.min(...all.map((r) => r!.takes[0].s))
  const parts = turns.loops.map(({ hz }, i): Part => {
    const { takes, k, hz: found = hz } = all[i]!
    const rateK = hz / found
    const source = c.createBufferSource()
    Object.assign(source, { buffer: takes[0].buffer, loop: true })
    begin(source, at[i].rate * rateK)
    const gain = c.createGain()
    gain.gain.value = 0
    source.connect(gain).connect(into)
    source.start(0, from)
    return { source, gain, rateK, k }
  })
  return { from: Math.abs(v) < 1 ? c.currentTime + ENGINE_CATCHES_S : c.currentTime, turns, parts }
}
/** The cars about now, told every frame: the nearest of those that can be heard are, each engine and its tyres from where it is. */
export function setCars(all: readonly CarHeard[]) {
  const c = audio()
  if (!c || c.state !== 'running') return
  const { out } = chainOf(c)
  const now = c.currentTime
  const isRolling = ({ tyres }: CarHeard) => Object.values(tyres).some((k) => k >= HEARD_MIN)
  const there = all.map((e) => ({ ...e, far: e.isOwn || !ear ? 0 : farOf(ear, e.at) })).filter((e) => (e.isRunning && e.far < ENGINE_FAR) || isRolling(e))
  const heard = nearestOf(there, CARS_MOST, (e) => cars.has(e.id))
  for (const [id, is] of cars) {
    if (heard.some((e) => e.id === id)) continue
    cars.delete(id)
    endEngine(c, is)
    for (const name of Object.keys(STILL)) endLoop(c, `${id} ${name}`, ENGINE_GONE_S)
  }
  // (Once a car rolls, all of them are fetched: a skid is over before its recording could come.)
  if (!areTyresAsked && heard.some(isRolling)) (areTyresAsked = true), (Object.keys(STILL) as (keyof Tyres)[]).forEach((name) => void load(c, LOOPS[name].file))
  looked++
  for (const [i, e] of heard.entries()) {
    const at = e.isOwn && ear ? ear : e.at
    let is = cars.get(e.id)
    if (!is) cars.set(e.id, (is = { path: new Path(c, out, { at, heard: ENGINE_FAR, veil: e.isOwn ? 0 : veilOf(at), mayDull: true }), far: e.far, at: now, goesV: 0, engine: null }))
    const { path } = is
    const dt = now - is.at
    if (dt > 0) {
      const v = (e.far - is.far) / dt
      if (Math.abs(v) < COMES_MOST_V) is.goesV += ((e.isOwn ? 0 : v) - is.goesV) * Math.min(1, dt / COMES_S)
      Object.assign(is, { far: e.far, at: now })
    }
    if (e.isOwn) path.veil = 0
    else if (i === looked % heard.length) path.veil = veilOf(at)
    path.at = at
    path.turn(e.isOwn ? MOVES_S : ENGINE_TURNS_S)
    const shift = shiftOf(is.goesV)
    for (const [name, k] of Object.entries(e.tyres) as [keyof Tyres, number][]) turnLoop(c, `${e.id} ${name}`, name, k, () => path.into, Math.round(shift * 200) / 200)
    if (!e.isRunning || e.far >= ENGINE_FAR) endEngine(c, is)
    else is.engine ??= startEngine(c, e, path.into)
    if (!is.engine || now < is.engine.from) continue
    for (const [n, turning] of is.engine.turns.turnsAt(e.v, e.isPulling, now).entries()) {
      const { source, gain, rateK, k } = is.engine.parts[n]
      turnRate(c, source, turning.rate * rateK * shift)
      gain.gain.setTargetAtTime(ENGINE_GAIN * turning.k * k * nearness(e.far, ENGINE_FAR), now, ENGINE_TURNS_S)
    }
  }
}
