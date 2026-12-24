// Every sound of Weat, each in this one place: its kind (whose strip of the mixing desk it goes through, desk.ts, and
// whose volume in the settings it goes by), its recording, how loud, how far off it is heard, and how much it matters.
// What each is, and what it is to sound like, is in public/assets/sounds/sounds.json; when it is heard, with what makes it.

import type { SoundKind } from '@/shared/settings'
import { MAKES, type Make } from '../cars'
import { ACTS, type Fell, type GunAct } from '../gunSounds'
import type { GunKind } from '../guns'
import { ASIDES, type Around, type Bird, type Ground, type Rowing, type Sound, type Stuff } from '../hear'
import { MUTTER as SYLLABLES } from '../mutter'
import type { Tyres } from '../tyres'

/**
 * How a sound is played: which recording (its name in public/assets/sounds), how loud close by, how far off it is heard
 * (m), and how fast, and how much faster or slower by chance (a share; `STRAY`). `rank`: how much it matters beside how
 * loud it is, where there are too many (`COMMON`). `apartMs`: two of one thing nearer to each other than this are one
 * (mixer.ts, `APART_MS`). `isPickup`: each is heard, however many at once (once.ts). `isClear`: heard as it is while all
 * else is slow and dull. `isBright`: not softened, for what is high and clear by nature (desk.ts).
 */
type Way = { file: string; gain: number; heard: number; rate?: number; stray?: number; rank?: number; apartMs?: number; isPickup?: boolean; isClear?: boolean; isBright?: boolean }
export type SoundWay = Way & { kind: SoundKind }

/** What one must hear; any other; and what is only there besides: a step, a case that falls, a bird. */
const MUST = 4
export const COMMON = 2
const BESIDES = 1
/** What one gun does is heard each time, the fastest's too (ms). */
const GUN_APART_MS = 30
/** Razor wire is heard again after so long; and that something cannot be done, however fast it is tried (ms). */
const WIRE_APART_MS = 600
const REFUSED_APART_MS = 400
/** No two of one kind are quite as fast as each other: by so much, faster or slower (half a semitone). */
export const STRAY = 0.03

const each = <K extends string, V extends string>(verb: V, of: readonly K[], way: (k: K) => Way) => Object.fromEntries(of.map((k) => [`${verb}-${k}`, way(k)])) as Record<`${V}-${K}`, Way>
/** All of one kind. */
const of = <K extends string>(kind: SoundKind, all: Record<K, Way>) => Object.fromEntries(Object.entries<Way>(all).map(([name, way]) => [name, { ...way, kind }])) as Record<K, SoundWay>
const dashed = (name: string) => name.replace(/(?<=[a-z])[A-Z]/g, (v) => `-${v.toLowerCase()}`)

const STUFFS: Stuff[] = ['plant', 'earth', 'sand', 'stone', 'wood', 'metal', 'glass']
/** A step, walking: only just heard (the user's wish, 2026-12-22), and on all ground about as loud to the ear (which hears a dull thud less than a crunch). */
const STEP_GAIN: Record<Ground, number> = { stone: 0.04, asphalt: 0.051, wet: 0.018, plant: 0.015, dry: 0.023, earth: 0.049, gravel: 0.037, sand: 0.018, wood: 0.091, metal: 0.051, glass: 0.044, snow: 0.012, water: 0.023 }
const GROUNDS = Object.keys(STEP_GAIN) as Ground[]
const STEPS: Partial<Record<Ground, string>> = { plant: 'grass', dry: 'dry-grass', wet: 'wet-pavement', water: 'shallow-water' }
const stepOf = (g: Ground) => `footsteps/step-${STEPS[g] ?? g}`

/** A case on hard ground rings; elsewhere it hardly does. */
const CASE_GAIN: Record<Fell, number> = { hard: 0.2, metal: 0.17, wood: 0.3, soft: 0.22, water: 0.14 }

/** Quiet, all of them. (The ear hears low calls less.) */
const BIRD_GAIN: Record<Bird, number> = { crow: 0.1, pigeon: 0.18, 'collared-dove': 0.15, 'mourning-dove': 0.15, finch: 0.08, sparrow: 0.07, jay: 0.07, chaffinch: 0.08, 'horned-owl': 0.22, 'screech-owl': 0.14 }

/** A car's horn by where it was made, pressed for a moment and held. */
const horn = (make: Make, how: 'short' | 'long'): Way => ({ file: `vehicles/horn-${make}-${how}`, gain: 0.2, heard: 44, rank: MUST })

/** Those named for more than the moment they are of. */
const OPENING_FILES: Record<string, string> = { repair: 'lamp-repair', power: 'power-return' }

/** Each gun's shot: how loud, and how far off it is heard (m). */
const SHOTS: Record<GunKind, readonly [gain: number, heard: number]> = { rimfireRifle: [0.35, 45], pistol: [0.5, 60], revolver: [0.6, 65], shotgun: [0.65, 70], huntingRifle: [0.65, 80], t3x: [0.62, 80], ar15: [0.42, 72], ddm4: [0.42, 72], ak47: [0.48, 76], mcx: [0.31, 40], mp5: [0.37, 50], p320: [0.5, 60], pdp: [0.5, 60], glock18: [0.32, 58], staccato: [0.48, 60], vector: [0.33, 55], sr25: [0.6, 78], m14: [0.48, 80], svd: [0.62, 80], axmc: [0.7, 90], m82: [0.8, 100], garand: [0.68, 80] }

/** Each heard once. */
export const WAYS: Record<Sound, SoundWay> = {
  ...of('guns', {
    ...each('gun', Object.keys(SHOTS) as GunKind[], (g) => ({ file: `guns/${dashed(g)}-shot`, gain: SHOTS[g][0], heard: SHOTS[g][1], stray: 0.009, rank: MUST, apartMs: GUN_APART_MS })),
    'sentry-shot': { file: 'robots/sentry-shot', gain: 0.55, heard: 90, stray: 0.009, rank: MUST, apartMs: GUN_APART_MS },
    'gun-empty': { file: 'guns/dry-fire', gain: 0.24, heard: 6, rank: MUST },
    fuse: { file: 'explosions/bomb-fuse', gain: 0.1, heard: 16, rank: MUST },
    blast: { file: 'explosions/explosion', gain: 0.75, heard: 45, rank: MUST },
    shot: { file: 'machines/cannon-shot', gain: 0.45, heard: 28 },
    // (Each step of a gun, as it works, is worked and is filled: gunSounds.ts; and the note of the empty clip that a Garand's last shot flings out.)
    ...each('act', Object.keys(ACTS) as GunAct[], (a) => ({ file: `guns/${a}`, gain: ACTS[a], heard: 10, stray: 0, rank: BESIDES, apartMs: GUN_APART_MS })),
    'clip-ping': { file: 'guns/garand-clip-ping', gain: 0.26, heard: 16 },
    // (Its case flung out, and falling: far under the shot. And its bullet, passing by or striking home.)
    'case-eject': { file: 'guns/case-eject', gain: 0.45, heard: 7, stray: 0.038, rank: BESIDES, apartMs: GUN_APART_MS },
    ...each('case', Object.keys(CASE_GAIN) as Fell[], (on) => ({ file: `guns/case-${on}`, gain: CASE_GAIN[on], heard: 7, stray: 0.038, rank: BESIDES, apartMs: GUN_APART_MS })),
    ...each('shell', ['hard', 'soft', 'wood', 'metal'] as const, (on) => ({ file: `guns/shell-${on}`, gain: 0.2, heard: 7, stray: 0.038, rank: BESIDES, apartMs: GUN_APART_MS })),
    'bullet-pass': { file: 'guns/bullet-pass', gain: 0.7, heard: 9, stray: 0.05, rank: MUST },
    'bullet-ricochet': { file: 'guns/bullet-ricochet', gain: 0.45, heard: 30, stray: 0.05, rank: MUST },
    ...each('impact', ['stone', 'metal', 'wood', 'glass', 'earth', 'water', 'body'] as const, (of) => ({ file: `guns/impact-${of}`, gain: of === 'glass' ? 1 : 0.6, heard: 28, stray: 0.05, rank: BESIDES })),
  }),
  ...of('people', {
    ...each('step', GROUNDS, (g) => ({ file: stepOf(g), gain: STEP_GAIN[g], heard: 6, rank: BESIDES })),
    // (Running, a foot falls harder, and is off again sooner.)
    ...each('run', GROUNDS, (g) => ({ file: stepOf(g), gain: STEP_GAIN[g] * 1.4, heard: 10, rate: 1.1, rank: BESIDES })),
    ...each('jump', GROUNDS, (g) => ({ file: stepOf(g), gain: STEP_GAIN[g] * 1.4, heard: 10, rate: 1.12, rank: BESIDES })),
    ...each('land', GROUNDS, (g) => ({ file: stepOf(g), gain: STEP_GAIN[g] * 3, heard: 16, rate: 0.82, rank: BESIDES })),
    splash: { file: 'player/water-splash', gain: 0.6, heard: 20 },
    hurt: { file: 'player/hurt', gain: 0.75, heard: 20, rank: MUST },
    // (The blow one falls by, heard by them alone; and a body meeting the ground.)
    death: { file: 'player/death-blow', gain: 1, heard: 10, isClear: true, rank: MUST },
    fall: { file: 'player/body-fall', gain: 0.6, heard: 26, isClear: true },
    rise: { file: 'player/respawn', gain: 0.2, heard: 16, isClear: true, stray: 0, rank: MUST },
    swing: { file: 'melee/blunt-swing', gain: 0.16, heard: 12 },
    strike: { file: 'melee/blunt-hit', gain: 0.5, heard: 18 },
    'swing-blade': { file: 'melee/blade-swing', gain: 0.12, heard: 12 },
    'strike-blade': { file: 'melee/blade-hit', gain: 0.36, heard: 18 },
    'swing-fist': { file: 'melee/fist-swing', gain: 0.15, heard: 10 },
    'strike-fist': { file: 'melee/fist-hit', gain: 0.42, heard: 16 },
    // (A robot struck, by the same.)
    'strike-metal': { file: 'melee/blunt-hit-metal', gain: 0.5, heard: 18 },
    'strike-blade-metal': { file: 'melee/blade-hit-metal', gain: 0.36, heard: 18 },
    // (Coins are picked up as anything else is.)
    pick: { file: 'player/pick-up', gain: 0.28, heard: 8, isPickup: true },
    coins: { file: 'player/pick-up', gain: 0.28, heard: 8, isPickup: true },
    search: { file: 'buildings/search', gain: 0.22, heard: 8 },
    eat: { file: 'player/eat', gain: 0.3, heard: 8 },
    drink: { file: 'player/drink', gain: 0.26, heard: 8 },
    treat: { file: 'player/use-medicine', gain: 0.2, heard: 8 },
    // (Over the sound of the blow or the round that lands so.)
    critical: { file: 'player/critical-hit', gain: 0.36, heard: 18, rank: MUST, isBright: true },
    'strike-heavy': { file: 'melee/heavy-hit', gain: 0.6, heard: 22, rank: MUST },
    'strike-heavy-metal': { file: 'melee/heavy-hit-metal', gain: 0.6, heard: 24, rank: MUST },
    wire: { file: 'player/razor-wire', gain: 0.24, heard: 12, apartMs: WIRE_APART_MS },
    // (What one has: in hand, on, or let go of. All of it quiet.)
    'draw-gun': { file: 'items/draw-gun', gain: 0.2, heard: 8 },
    'draw-melee': { file: 'items/draw-melee', gain: 0.17, heard: 8 },
    'change-clothes': { file: 'items/change-clothes', gain: 0.17, heard: 8 },
    'armour-on': { file: 'items/armour-on', gain: 0.22, heard: 8 },
    'drop-light': { file: 'items/drop-light', gain: 0.18, heard: 9, rank: BESIDES },
    'drop-heavy': { file: 'items/drop-heavy', gain: 0.28, heard: 12, rank: BESIDES },
    'lie-down': { file: 'home/lie-down', gain: 0.2, heard: 8 },
    'sit-down': { file: 'home/sit-down', gain: 0.18, heard: 8 },
    'crate-lift': { file: 'work/crate-lift', gain: 0.28, heard: 12 },
    'crate-set-down': { file: 'work/crate-set-down', gain: 0.34, heard: 14 },
    cook: { file: 'home/cook', gain: 0.24, heard: 10 },
    ...each('forge', ['success', 'failed', 'scrap'], (what) => ({ file: `home/forge-${what}`, gain: 0.26, heard: 10 })),
  }),
  ...of('machines', {
    leg: { file: 'machines/leg-step', gain: 0.3, heard: 22 },
    start: { file: 'machines/start', gain: 0.4, heard: 14 },
    // (What is heard of the robots, as robotVoices.ts has it: under the player's own weapons, and never a din.)
    'robot-idle': { file: 'robots/idle', gain: 0.16, heard: 18, rank: BESIDES },
    'robot-alert': { file: 'robots/alert', gain: 0.28, heard: 20, rank: MUST },
    // (Each kind but the one like a man has beeps of its own.)
    ...each('alert', ['hound', 'courier', 'patrol', 'riot', 'demolisher', 'charger'], (kind) => ({ file: `robots/alert-${kind}`, gain: 0.22, heard: 20, rank: MUST, isBright: true })),
    // (The guns on the wall round the land: heard from about as far as they fire.)
    'alert-sentry': { file: 'robots/alert-sentry', gain: 0.28, heard: 50, rank: MUST, isBright: true },
    'robot-attack': { file: 'robots/attack', gain: 0.28, heard: 14, rank: MUST },
    'robot-hurt': { file: 'robots/hurt', gain: 0.24, heard: 16 },
    'robot-death': { file: 'robots/death', gain: 0.4, heard: 22 },
    'robot-step': { file: 'robots/step', gain: 0.09, heard: 14, rank: BESIDES },
    'robot-heavy-step': { file: 'robots/heavy-step', gain: 0.16, heard: 20, rank: BESIDES },
    // (Once, in the opening: in the world a hound's feet go on, ROWS.)
    'robot-run': { file: 'robots/hound-run', gain: 0.24, heard: 20 },
    'siren-stop': { file: 'robots/siren-stop', gain: 0.46, heard: 40, rank: MUST },
    'robot-spray': { file: 'robots/sprayer-spray', gain: 0.3, heard: 20 },
    'drone-alert': { file: 'robots/drone-alert', gain: 0.22, heard: 24, rank: MUST, isBright: true },
    'drone-dive': { file: 'robots/drone-dive', gain: 0.26, heard: 24, rank: MUST, isBright: true },
    'drone-crash': { file: 'robots/drone-crash', gain: 0.36, heard: 24 },
    'robot-vent': { file: 'robots/charger-vent', gain: 0.4, heard: 22, rank: MUST },
    'robot-burst': { file: 'robots/charger-burst', gain: 0.6, heard: 40, rank: MUST },
    'robot-hammer': { file: 'robots/demolisher-strike', gain: 0.45, heard: 28, rank: MUST },
  }),
  ...of('cars', {
    // (Those of a car someone drives. As it goes, it is `setCars`.)
    ...each('engine-start', [...MAKES], (m) => ({ file: `vehicles/engine-${m}-start`, gain: 0.13, heard: 20 })),
    'motorcycle-start': { file: 'vehicles/motorcycle-start', gain: 0.13, heard: 20 },
    'motorcycle-fall': { file: 'vehicles/motorcycle-fall', gain: 0.45, heard: 28, rank: MUST },
    'bicycle-fall': { file: 'vehicles/bicycle-fall', gain: 0.34, heard: 20 },
    'engine-stop': { file: 'vehicles/engine-stop', gain: 0.11, heard: 20 },
    'car-door-open': { file: 'vehicles/door-open', gain: 0.3, heard: 14 },
    'car-door-shut': { file: 'vehicles/door-shut', gain: 0.36, heard: 18 },
    'car-no-fuel': { file: 'vehicles/engine-no-fuel', gain: 0.2, heard: 18 },
    'car-glass-crack': { file: 'vehicles/window-crack', gain: 0.4, heard: 22 },
    'car-glass-break': { file: 'vehicles/window-shatter', gain: 0.42, heard: 16 },
    'car-hit': { file: 'vehicles/body-damaged', gain: 0.32, heard: 14, rank: BESIDES },
    'car-crash-light': { file: 'vehicles/crash-light', gain: 0.5, heard: 30, rank: MUST },
    'car-crash-heavy': { file: 'vehicles/crash-heavy', gain: 0.5, heard: 30, rank: MUST },
    'tyre-burst': { file: 'vehicles/tire-burst', gain: 0.6, heard: 36 },
    ...each('horn', [...MAKES], (m) => horn(m, 'short')),
    ...(Object.fromEntries(MAKES.map((m) => [`horn-${m}-long`, horn(m, 'long')])) as Record<`horn-${Make}-long`, Way>),
    // (Someone run into by a car.)
    ram: { file: 'vehicles/hit-person', gain: 0.5, heard: 30, rank: MUST },
    'taxi-lock': { file: 'vehicles/taxi-lock', gain: 0.4, heard: 45, rank: MUST },
    'taxi-reverse': { file: 'vehicles/taxi-reverse', gain: 0.36, heard: 40 },
    'taxi-rest': { file: 'vehicles/taxi-rest', gain: 0.24, heard: 28 },
    'taxi-destroyed': { file: 'vehicles/taxi-destroyed', gain: 0.5, heard: 40, rank: MUST },
    // (What it sees with is shot off: the large radar on its roof, or a camera or a small one at a corner; and where one was, wires short, again and again.)
    'radar-break': { file: 'vehicles/radar-break', gain: 0.46, heard: 32, rank: MUST },
    'camera-break': { file: 'vehicles/camera-break', gain: 0.36, heard: 24, rank: MUST },
    'taxi-astray': { file: 'vehicles/taxi-astray', gain: 0.36, heard: 32, rank: MUST },
    sparks: { file: 'vehicles/sparks', gain: 0.12, heard: 12, rank: BESIDES },
    'ram-metal': { file: 'vehicles/hit-robot', gain: 0.5, heard: 34, rank: MUST },
  }),
  ...of('surroundings', {
    ...each('hit', STUFFS, (of) => ({ file: `blocks/${of}-hit`, gain: 0.32, heard: 14 })),
    ...each('break', STUFFS, (of) => ({ file: `blocks/${of}-break`, gain: 0.42, heard: 16 })),
    ...each('put', STUFFS, (of) => ({ file: `blocks/${of}-place`, gain: 0.38, heard: 14 })),
    'break-stone': { file: 'blocks/stone-break', gain: 0.5, heard: 16 },
    'put-stone': { file: 'blocks/stone-place', gain: 0.5, heard: 14 },
    thunder: { file: 'ambience/thunder', gain: 0.6, heard: 70 },
    sheep: { file: 'ambience/sheep', gain: 0.26, heard: 16 },
    // (The opening's: opening.ts has when.)
    ...each('opening', ['escape', 'blackout', 'repair', 'power', 'typing', 'ranks'], (what) => ({ file: `opening/${OPENING_FILES[what] ?? what}`, gain: 0.5, heard: 60, stray: 0 })),
    // (The doors of shops and garages.)
    'door-open': { file: 'buildings/door-open', gain: 0.24, heard: 12 },
    'door-shut': { file: 'buildings/door-shut', gain: 0.24, heard: 12 },
    'shutter-up': { file: 'buildings/shutter-up', gain: 0.28, heard: 18 },
    'shutter-down': { file: 'buildings/shutter-down', gain: 0.28, heard: 18 },
    'door-locked': { file: 'buildings/locked', gain: 0.26, heard: 10 },
    ...each('fridge', ['open', 'shut'], (how) => ({ file: `home/fridge-${how}`, gain: 0.2, heard: 8 })),
    ...each('cupboard', ['open', 'shut'], (how) => ({ file: `home/cupboard-${how}`, gain: 0.2, heard: 8 })),
    'target-carrier': { file: 'range/target-carrier', gain: 0.2, heard: 14 },
    // (In a lift, heard by who rides it alone.)
    'lift-shut': { file: 'buildings/elevator-door-shut', gain: 0.32, heard: 10 },
    'lift-ding': { file: 'buildings/elevator-ding', gain: 0.22, heard: 10 },
    'lift-open': { file: 'buildings/elevator-door-open', gain: 0.32, heard: 10 },
    ...each('bird', Object.keys(BIRD_GAIN) as Bird[], (b) => ({ file: `ambience/bird-${b}`, gain: BIRD_GAIN[b], heard: 40, rank: BESIDES })),
  }),
  ...of('talk', {
    say: { file: 'machines/speak', gain: 0.3, heard: 16 },
    // (Whoever serves, to themselves: heard at their window alone.)
    ...each('npc', ASIDES, (a) => ({ file: `npc/npc-${a}`, gain: 0.16, heard: 8 })),
  }),
  ...of('page', {
    // (Something bought or sold; and a button of the page, only just heard.)
    trade: { file: 'ui/buy', gain: 0.24, heard: 8 },
    press: { file: 'ui/click', gain: 0.08, heard: 1, isClear: true, stray: 0 },
    level: { file: 'player/level-up', gain: 0.24, heard: 8 },
    refused: { file: 'ui/refused', gain: 0.12, heard: 8, isClear: true, stray: 0, apartMs: REFUSED_APART_MS },
    message: { file: 'ui/message', gain: 0.14, heard: 8, isClear: true, stray: 0 },
  }),
}

/** What goes on, louder and quieter: round the player, and the tyres of each car near. */
export type Looping = Exclude<keyof Around, 'from'> | keyof Tyres
type Loop = { file: string; gain: number; turnS: number; isBright?: boolean }
const looping = <K extends string>(kind: SoundKind, all: Record<K, Loop>) => Object.fromEntries(Object.entries<Loop>(all).map(([name, loop]) => [name, { ...loop, kind }])) as Record<K, Loop & { kind: SoundKind }>
/** What goes round: its recording, how loud at its most, and how long it takes to turn (s). (Where it goes round is found in it: take.ts.) */
export const LOOPS: Record<Looping, Loop & { kind: SoundKind }> = {
  ...looping('surroundings', {
    rain: { file: 'ambience/rain-loop', gain: 0.32, turnS: 0.8 },
    wind: { file: 'ambience/wind-loop', gain: 0.22, turnS: 2 },
    water: { file: 'ambience/water-loop', gain: 0.2, turnS: 0.6 },
    shower: { file: 'buildings/shower-loop', gain: 0.2, turnS: 0.25 },
    lift: { file: 'buildings/elevator-ride-loop', gain: 0.3, turnS: 0.12 },
    fire: { file: 'ambience/fire-loop', gain: 0.24, turnS: 0.5 },
    servers: { file: 'opening/server-hall-loop', gain: 0.085, turnS: 0.6, isBright: true },
    march: { file: 'opening/machine-march-loop', gain: 0.16, turnS: 0.6 },
    computers: { file: 'opening/cellar-loop', gain: 0.1, turnS: 0.6 },
  }),
  ...looping('machines', {
    wheels: { file: 'machines/wheels-loop', gain: 0.4, turnS: 0.2 },
    propeller: { file: 'machines/propeller-loop', gain: 0.35, turnS: 0.3 },
  }),
  ...looping('cars', {
    roll: { file: 'vehicles/roll-road-loop', gain: 0.11, turnS: 0.15 },
    rollRough: { file: 'vehicles/roll-rough-loop', gain: 0.16, turnS: 0.15 },
    skid: { file: 'vehicles/skid-road-loop', gain: 0.26, turnS: 0.06 },
    skidRough: { file: 'vehicles/skid-rough-loop', gain: 0.28, turnS: 0.06 },
    freewheel: { file: 'vehicles/bicycle-freewheel-loop', gain: 0.075, turnS: 0.06, isBright: true },
  }),
}
/**
 * What goes on from where it is: piece by piece, each following on the last at the very moment, so often (`everyS`, s):
 * made for that, they fade in and out into one another, and are never played faster or slower; or round and round (no
 * `everyS`). `most`: of these so many are heard, the nearest, however much else goes on about the player; the rest have
 * their number together (goingOn.ts).
 */
export const ROWS: Record<Rowing, { kind: SoundKind; file: string; gain: number; heard: number; everyS?: number; most?: number; isBright?: boolean }> = {
  'robot-run': { kind: 'machines', file: 'robots/hound-run', gain: 0.24, heard: 20, everyS: 2.4 },
  // (Carrying far while it looks for someone or follows from afar; quick, and under the shots, once it is upon them.)
  'siren-wail': { kind: 'machines', file: 'robots/siren-wail-loop', gain: 0.36, heard: 60, most: 2 },
  'siren-yelp': { kind: 'machines', file: 'robots/siren-yelp-loop', gain: 0.26, heard: 40, most: 2 },
  'robot-roll': { kind: 'machines', file: 'robots/courier-roll', gain: 0.14, heard: 10, everyS: 1.4 },
  'robot-rotor': { kind: 'machines', file: 'robots/sprayer-rotor', gain: 0.2, heard: 24, everyS: 2 },
  'drone-hover': { kind: 'machines', file: 'robots/drone-hover', gain: 0.13, heard: 24, everyS: 2, isBright: true },
  'drone-rush': { kind: 'machines', file: 'robots/drone-rush', gain: 0.18, heard: 28, everyS: 2, isBright: true },
  'robot-tracks': { kind: 'machines', file: 'robots/demolisher-tracks', gain: 0.32, heard: 22, everyS: 1 },
  'taxi-charge': { kind: 'cars', file: 'vehicles/taxi-charge', gain: 0.34, heard: 45, everyS: 5 },
}
/** What people mutter (mutter.ts): how loud to who is spoken to, and to anyone else about, and how far off it is heard (m). To who is spoken to it is never weaker than from `across` (m): along a long counter, whoever answers may stand far off. */
export const MUTTER = { kind: 'talk', file: SYLLABLES.file, gain: { to: 0.3, by: 0.14 }, heard: 12, across: 3 } as const
/** An engine, or an electric car's motor (engine.ts has its recordings): how loud, and how far off it is heard (m). */
export const ENGINE = { kind: 'cars', gain: 0.2, heard: 40 } as const
/** The voice that leads a driver (voice.ts). */
export const LEADS: SoundKind = 'talk'
