// Plays the world's sounds, quieter the farther off they are, and what goes on round the player (rain, wind,
// water, machines), each going round and turned up and down as told. Each is a file, or some takes of one, in
// public/assets/sounds, by the name it has here: what each is, and what it is to sound like, is in sounds.json there,
// and how one is replaced in its README.md. recordings.ts loads them.

import { audio, onAudio } from '@/components/audio'
import type { Acoustics } from './acoustics'
import { isElectric, isTallCar, makeOf, MAKES, type Make } from './cars'
import { echoOf, type Size } from './echo'
import { Engine, ENGINES, Motor, type Turns } from './engine'
import { ACTS, type Fell, type GunAct } from './gunSounds'
import type { Around, Bird, Ground, Sound, Stuff } from './hear'
import { bagOf, lastsOf, MUTTER, mutterOf, type Mood, type Syllable, type Voice } from './mutter'
import type { RoomZoneId } from './rooms'
import { fetchAll, load, recordingOf, secondsOf, type Recording } from './recordings'
import type { Tyres } from './tyres'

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
  // (A robot struck, by the same; until those are made, as a car or a man is.)
  'strike-metal': { file: 'melee/blunt-hit-metal', until: 'vehicles/body-damaged', gain: 0.5, heard: 18 },
  'strike-blade-metal': { file: 'melee/blade-hit-metal', until: 'melee/blade-hit', gain: 0.36, heard: 18 },
  // (The opening's: opening.ts has when.)
  ...each('opening', ['escape', 'blackout', 'repair', 'power', 'typing', 'ranks'], (what) => ({ file: `opening/${OPENING_FILES[what] ?? what}`, gain: 0.5, heard: 60, stray: 0 })),
  // (What is heard of the robots, as robotVoices.ts has it: under the player's own weapons, and never a din.)
  'robot-idle': { file: 'robots/idle', gain: 0.16, heard: 18 },
  'robot-alert': { file: 'robots/alert', gain: 0.28, heard: 20 },
  'robot-attack': { file: 'robots/attack', gain: 0.28, heard: 14 },
  'robot-hurt': { file: 'robots/hurt', gain: 0.24, heard: 16 },
  'robot-death': { file: 'robots/death', until: 'vehicles/crash-light', gain: 0.4, heard: 22 },
  'robot-run': { file: 'robots/hound-run', gain: 0.24, heard: 20 },
  'robot-roll': { file: 'robots/courier-roll', gain: 0.14, heard: 10 },
  'robot-rotor': { file: 'robots/sprayer-rotor', gain: 0.2, heard: 24 },
  'robot-spray': { file: 'robots/sprayer-spray', gain: 0.3, heard: 20 },
  'robot-siren': { file: 'robots/patrol-siren', gain: 0.42, heard: 50 },
  'robot-vent': { file: 'robots/charger-vent', gain: 0.4, heard: 22 },
  'robot-burst': { file: 'robots/charger-burst', until: 'explosions/explosion', gain: 0.6, heard: 40 },
  'robot-tracks': { file: 'robots/demolisher-tracks', gain: 0.32, heard: 22 },
  'robot-hammer': { file: 'robots/demolisher-strike', until: 'vehicles/crash-heavy', gain: 0.45, heard: 28 },
  // (Coins are picked up as anything else is.)
  pick: { file: 'player/pick-up', gain: 0.28, heard: 8, isPickup: true },
  coins: { file: 'player/pick-up', gain: 0.28, heard: 8, isPickup: true },
  // (Something bought or sold; and a button of the page, only just heard.)
  trade: { file: 'ui/buy', gain: 0.24, heard: 8 },
  press: { file: 'ui/click', gain: 0.08, heard: 1, isClear: true },
  level: { file: 'player/level-up', gain: 0.24, heard: 8 },
  search: { file: 'buildings/search', gain: 0.22, heard: 8 },
  eat: { file: 'player/eat', gain: 0.3, heard: 8 },
  drink: { file: 'player/drink', gain: 0.26, heard: 8 },
  treat: { file: 'player/use-medicine', gain: 0.2, heard: 8 },
  // (Each step of a gun, as it works, is worked and is filled: gunSounds.ts; and the note of the empty clip that a Garand's last shot flings out.)
  ...each('act', Object.keys(ACTS) as GunAct[], (a) => ({ file: `guns/${a}`, gain: ACTS[a], heard: 10, stray: 0.03 })),
  'clip-ping': { file: 'guns/garand-clip-ping', gain: 0.26, heard: 16 },
  // (Its case flung out, and falling: far under the shot. And its bullet, passing by or striking home.)
  'case-eject': { file: 'guns/case-eject', gain: 0.45, heard: 7, stray: 0.07 },
  ...each('case', Object.keys(CASE_GAIN) as Fell[], (on) => ({ file: `guns/case-${on}`, gain: CASE_GAIN[on], heard: 7, stray: 0.07 })),
  ...each('shell', ['hard', 'soft', 'wood', 'metal'] as const, (on) => ({ file: `guns/shell-${on}`, gain: 0.2, heard: 7, stray: 0.07 })),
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
  'gun-ar15': { file: 'guns/ar15-shot', gain: 0.55, heard: 72, stray: 0.009 },
  'gun-ddm4': { file: 'guns/ddm4-shot', gain: 0.55, heard: 72, stray: 0.009 },
  'gun-ak47': { file: 'guns/ak47-shot', gain: 0.62, heard: 76, stray: 0.009 },
  'gun-mcx': { file: 'guns/mcx-shot', gain: 0.4, heard: 40, stray: 0.009 },
  'gun-mp5': { file: 'guns/mp5-shot', gain: 0.37, heard: 50, stray: 0.009 },
  'gun-p320': { file: 'guns/p320-shot', gain: 0.5, heard: 60, stray: 0.009 },
  'gun-pdp': { file: 'guns/pdp-shot', gain: 0.5, heard: 60, stray: 0.009 },
  'gun-glock18': { file: 'guns/glock18-shot', gain: 0.32, heard: 58, stray: 0.009 },
  'gun-staccato': { file: 'guns/staccato-shot', gain: 0.48, heard: 60, stray: 0.009 },
  'gun-vector': { file: 'guns/vector-shot', gain: 0.33, heard: 55, stray: 0.009 },
  'gun-sr25': { file: 'guns/sr25-shot', gain: 0.6, heard: 78, stray: 0.009 },
  'gun-m14': { file: 'guns/m14-shot', gain: 0.62, heard: 80, stray: 0.009 },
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
  'ram-metal': { file: 'vehicles/hit-robot', until: 'vehicles/crash-light', gain: 0.5, heard: 34 },
  ...each('bird', Object.keys(BIRD_GAIN) as Bird[], (b) => ({ file: `ambience/bird-${b}`, gain: BIRD_GAIN[b], heard: 40 })),
}

/** What goes on, louder and quieter: round the player, and the tyres of the cars near. */
type Looping = keyof Around | keyof Tyres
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
  servers: { file: 'opening/server-hall-loop', gain: 0.3, turnS: 0.6 },
  march: { file: 'opening/machine-march-loop', gain: 0.3, turnS: 0.6 },
  computers: { file: 'opening/cellar-loop', gain: 0.22, turnS: 0.6 },
  roll: { file: 'vehicles/roll-road-loop', gain: 0.11, turnS: 0.15 },
  rollRough: { file: 'vehicles/roll-rough-loop', gain: 0.16, turnS: 0.15 },
  skid: { file: 'vehicles/skid-road-loop', gain: 0.26, turnS: 0.06 },
  skidRough: { file: 'vehicles/skid-rough-loop', gain: 0.28, turnS: 0.06 },
}
/** Under this it is not heard, and its recording not fetched for it. */
const HEARD_MIN = 0.02

/** The least time between two of the same (ms): a wall dug fast is not a hundred at once. */
const APART_MS = 70
/** Of a gun's shots, each is heard, the fastest's too (ms). */
const SHOT_APART_MS = 30
/** Each thing picked up is heard. Those of a heap picked up at once come one just after another: how far apart (ms), nearer once so many (ms) are still to come, so that a heap does not go on; and how loud, while the one before still sounds (ms), so that many are no louder than one. */
const PICKUPS = { apartMs: 60, nearMs: 35, longMs: 450, soundMs: 110, gain: 0.7 }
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
let chain: { c: AudioContext; out: AudioNode; clear: AudioNode; loud: GainNode; dull: BiquadFilterNode; far: GainNode; loops: Map<Looping, GainNode | null> } | null = null
let isSlow = false
/** Whether the player sits in a car: what is outside, and its engine, comes to them through its body and its windows. */
let isInCar = false
const IN_CAR_HZ = 1600
const IN_CAR_S = 0.15
/** How loud all of it is, 0 to 1, as the player has it. */
let volume = 1
/** The world's, playing now, and how fast each is played. */
const playing = new Map<AudioBufferSourceNode, number>()
const played = new Map<string, { at: number; cut: number }>()
/** No two of one kind are quite as fast as each other: by so much, faster or slower. */
const STRAY = 0.06
/** When the last thing picked up is heard (ms). */
let pickupAt = -Infinity
/** For a thing picked up now: how long until it is heard (ms), and how loud (0 to 1). */
export function pickupIn(now: number) {
  const at = Math.max(now, pickupAt + (pickupAt - now > PICKUPS.longMs ? PICKUPS.nearMs : PICKUPS.apartMs))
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
  return (chain = { c, out: dull, clear: soft, loud, dull, far, loops: new Map() })
}
/** What of a sound rings on in a room that echoes, and how much louder it is there: a shot; all else, hardly. (As it was recorded, but for that.) */
const RINGS = { shot: { k: 1.7, rings: 1.1 }, other: { k: 1, rings: 0.12 } }
const ringsOf = (name: Sound) => (name.startsWith('gun-') ? RINGS.shot : RINGS.other)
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
  for (const [source, rate] of playing) source.playbackRate.setTargetAtTime(rate * (is ? SLOW_RATE : 1), now, s)
}

/** Those heard once at a time; what goes round is fetched as it is first heard. */
const SOUNDS = new Set([...Object.values(WAYS).map((w) => w.file), MUTTER.file])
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
/** Plays one, `far` units away, `k` (0 to 1) as hard as it can be; `zone`: of the room they are in, where it is; `who`: whose it is, where two at once are both heard. */
export function playSound(name: Sound, far: number, k = 1, zone: RoomZoneId | null = null, who = '') {
  const c = audio()
  const way = WAYS[name]
  if (!c || c.state !== 'running' || far > way.heard) return
  const recording = recordingOf(way.file) ?? (way.until ? recordingOf(way.until) : undefined)
  const now = performance.now()
  const whose = `${name} ${who}`
  const last = played.get(whose)
  if (!recording || (!way.isPickup && last && now - last.at < (name.startsWith('gun-') ? SHOT_APART_MS : APART_MS))) return
  const { lateMs, k: many } = way.isPickup ? pickupIn(now) : { lateMs: 0, k: 1 }
  // Any of its recordings but the last one played.
  const { takes } = recording
  const cut = takes.length < 2 ? 0 : last ? (last.cut + 1 + Math.floor(Math.random() * (takes.length - 1))) % takes.length : Math.floor(Math.random() * takes.length)
  const take = takes[cut]
  played.set(whose, { at: now, cut })
  const { out } = chainOf(c)
  const source = c.createBufferSource()
  source.buffer = take.buffer
  const rate = (way.rate ?? 1) * (1 + (Math.random() * 2 - 1) * (way.stray ?? STRAY))
  if (way.isClear) source.playbackRate.value = rate * (isSlow ? CLEAR_RATE : 1)
  else begin(source, rate)
  const gain = c.createGain()
  gain.gain.value = way.gain * recording.k * k * many * (1 - far / way.heard) ** 1.6
  const by = way.isClear || !zone ? undefined : zones.get(zone)
  source.connect(gain).connect(way.isClear ? chain!.clear : by?.c === c ? by.into : out)
  if (by?.c === c && by.rings) {
    const { k: louder, rings } = ringsOf(name)
    gain.gain.value *= louder
    // (Wherever in it one stands, the walls give back as much.)
    const sent = c.createGain()
    sent.gain.value = way.gain * recording.k * k * many * rings
    source.connect(sent).connect(by.rings)
  }
  const at = c.currentTime + lateMs / 1000
  source.start(at, take.from)
}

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
const muttering = new Map<string, { c: AudioContext; mood: Mood; until: number; syllables: { source: AudioBufferSourceNode; at: number; until: number }[] }>()

export type Muttered = { voice: Voice; mood: Mood; n: number; far: number; isToMe: boolean; zone: RoomZoneId | null }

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

/** Someone says something: who, in what tone, so many syllables of it, `far` off; `isToMe`: to the player. (The same again while they still say it is not said twice; anything else comes once they have broken off.) */
export function mutter(who: string, { voice, mood, n, far, isToMe, zone }: Muttered) {
  const c = audio()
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
  const loud = c.createGain()
  loud.gain.value = recording.k * (isToMe ? MUTTER_GAIN.to : MUTTER_GAIN.by) * (1 - (isToMe ? Math.min(far, MUTTER_ACROSS) : far) / MUTTER_HEARD) ** 1.6
  loud.connect(by?.c === c ? by.into : chainOf(c).out)
  const slow = isSlow ? SLOW_RATE : 1
  muttering.set(who, {
    c,
    mood,
    until: from + lastsOf(said),
    syllables: said.map((one) => {
      const at = from + one.at
      const source = playSyllable(c, takes[one.cut], one, at, loud, slow)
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

/** What goes on round the player now. A recording is fetched the first time it is heard. */
export const setAround = (a: Around) => turnLoops(a)
/** What the tyres of the cars near do now. */
export function setTyres(t: Tyres) {
  turnLoops(t)
  // (Once a car rolls, all of them are fetched: a skid is over before its recording could come.)
  if (areTyresAsked || !Object.values(t).some((k) => k >= HEARD_MIN)) return
  const c = audio()
  if (c) (areTyresAsked = true), (Object.keys(t) as (keyof Tyres)[]).forEach((name) => void load(c, LOOPS[name].file))
}
let areTyresAsked = false
function turnLoops(all: Partial<Record<Looping, number>>) {
  const c = audio()
  if (!c || c.state !== 'running') return
  const { loops, out } = chainOf(c)
  for (const [name, now] of Object.entries(all) as [Looping, number][]) {
    const l = LOOPS[name]
    const k = now < HEARD_MIN ? 0 : now
    if (!loops.has(name)) {
      if (!k) continue
      loops.set(name, null)
      void load(c, l.file).then((recording) => {
        if (!recording) return loops.delete(name)
        const [{ buffer, s }] = recording.takes
        const source = c.createBufferSource()
        Object.assign(source, { buffer, loop: true })
        begin(source, 1)
        const gain = c.createGain()
        gain.gain.value = 0
        source.connect(gain).connect(out)
        // (Not always from its beginning.)
        source.start(0, Math.random() * s)
        loops.set(name, gain)
      })
    }
    loops.get(name)?.gain.setTargetAtTime(l.gain * (recordingOf(l.file)?.k ?? 1) * k ** 0.8, c.currentTime, l.turnS)
  }
}

/** An engine running: whose (its car's id, and how it looks), how fast it goes (m/s), whether it is given gas, and how far off (m). */
export type Running = { id: number; look: number; v: number; isPulling: boolean; far: number }
const ENGINE_GAIN = 0.2
const ENGINE_FAR = 40
/** So many are heard at once, the nearest. */
const ENGINES_MAX = 3
/** How soon it turns faster or slower, and is louder or quieter; and how soon one is gone that runs no more (s). */
const ENGINE_TURNS_S = 0.09
const ENGINE_GONE_S = 0.08
/** One that stands is first heard so late (s): it may have only now been started, and that is a sound of its own. */
const ENGINE_CATCHES_S = 1.1
/** `rateK` and `k`: how much faster, and louder, its recording is to be played than the one its engine was made by. */
type Part = { source: AudioBufferSourceNode; gain: GainNode; rateK: number; k: number }
const engines = new Map<number, { c: AudioContext; from: number; engine: Turns; parts: Part[] }>()

/** The engines that run now, told every frame: each new one begins, one no more among them ends. */
export function playEngines(running: readonly Running[]) {
  const c = audio()
  const heard = c?.state === 'running' ? running.filter((e) => e.far < ENGINE_FAR).sort((a, b) => a.far - b.far).slice(0, ENGINES_MAX) : []
  for (const [id, is] of engines) {
    if (is.c === c && heard.some((e) => e.id === id)) continue
    engines.delete(id)
    if (is.c.state === 'closed') continue
    for (const { gain, source } of is.parts) gain.gain.setTargetAtTime(0, is.c.currentTime, ENGINE_GONE_S), source.stop(is.c.currentTime + ENGINE_GONE_S * 6)
  }
  if (!c || !heard.length) return
  const now = c.currentTime
  for (const { id, look, v, isPulling, far } of heard) {
    let is = engines.get(id)
    if (!is) {
      const engine = isElectric(look) ? new Motor() : new Engine(ENGINES[makeOf(look)], isTallCar(look))
      const all = engine.loops.map(({ file }) => recordingOf(file) ?? void load(c, file))
      if (!all.every((r) => !!r)) continue
      const turns = engine.turnsAt(v, isPulling, now)
      const parts = engine.loops.map(({ hz }, i): Part => {
        const { takes, k, hz: found = hz } = all[i]
        const rateK = hz / found
        const source = c.createBufferSource()
        Object.assign(source, { buffer: takes[0].buffer, loop: true })
        begin(source, turns[i].rate * rateK)
        const gain = c.createGain()
        gain.gain.value = 0
        source.connect(gain).connect(chainOf(c).out)
        source.start(0)
        return { source, gain, rateK, k }
      })
      is = { c, from: Math.abs(v) < 1 ? now + ENGINE_CATCHES_S : now, engine, parts }
      engines.set(id, is)
    }
    if (now < is.from) continue
    for (const [i, turning] of is.engine.turnsAt(v, isPulling, now).entries()) {
      const { source, gain, rateK, k: louder } = is.parts[i]
      const [rate, k] = [turning.rate * rateK, turning.k * louder]
      playing.set(source, rate)
      source.playbackRate.setTargetAtTime(rate * (isSlow ? SLOW_RATE : 1), now, ENGINE_TURNS_S)
      gain.gain.setTargetAtTime(ENGINE_GAIN * k * (1 - far / ENGINE_FAR) ** 1.6, now, ENGINE_TURNS_S)
    }
  }
}
