#!/usr/bin/env node
// What Weat's cars sound of besides their engines (scripts/weat-car-engines.mjs): tyres rolling and skidding, on a road
// and off it, their doors, their windows, what they run into, and an engine that will not start. Cut from free
// recordings of real ones into public/sounds/weat.
//
//   node scripts/weat-car-effects.mjs <folder of recordings> [<folder for every option>]
//
// All CC0, out of two old film sound libraries on archive.org, each <library>-<folder>-<name>.wav:
//   SSE  https://archive.org/details/SSE_Library_VEHICLES (and _DESTRUCTION, _GLASS)
//   Red  https://archive.org/details/Red_Library_Cars_1 (and _2, _3, _Crashes)
// Of each there are some options to hear and choose from; CHOSEN are those in the game.

import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { ends, even, layered, read, round, writeOptions } from './weat-cut.mjs'

const [from, all] = process.argv.slice(2)
if (!from) throw new Error('node scripts/weat-car-effects.mjs <folder of recordings> [<folder for every option>]')
const FILES = readdirSync(from)
/** By a part of its name. */
const named = (part) => FILES.find((f) => f.includes(part)) ?? part

const SKID = 'highpass=f=150,lowpass=f=3200,lowpass=f=4200'
const DULL = 'highpass=f=60,lowpass=f=2600,lowpass=f=3600'
const GLASS = 'highpass=f=200,treble=g=-6:f=4500,lowpass=f=6000'
const HIT = 'highpass=f=55,lowpass=f=3200,lowpass=f=4200'

const CHOSEN = { 'car-skid': 2, 'car-skid-rough': 1, 'car-roll': 1, 'car-roll-rough': 2, 'car-glass-crack': 2, 'car-door-open': 1, 'car-door-shut': 1, 'car-glass-break': 1, 'car-hit-light': 1, 'car-hit-heavy': 1, 'car-no-fuel': 1 }
const loop = (of, at, filter, lapS = 0.6) => ({ of, at, filter, lapS })
const once = (of, at, filter, outS, inS = 0.004) => ({ of, at, filter, inS, outS })
const OPTIONS = {
  // Go round, louder and quieter with the car.
  'car-skid': [loop('VEHSkid_Dull', [3.4, 6.1], SKID, 0.4), loop('VEHSkid_Choice', [23.4, 28.1], SKID), loop('R04_05', [10.7, 12.1], SKID, 0.3)],
  'car-skid-rough': [loop('VEHSkid_Car_skid_on_dirt', [2.8, 5.3], DULL, 0.5), loop('VEHSkid_Car_skids_dirt', [42.2, 45], DULL, 0.5)],
  'car-roll': [loop('VEHInt_Steady', [2, 14], 'highpass=f=90,bass=g=-10:f=160,lowpass=f=1800,lowpass=f=2400', 1), loop('R04_02', [8, 14], 'highpass=f=90,bass=g=-10:f=160,lowpass=f=1800,lowpass=f=2400', 1)],
  'car-roll-rough': [loop('VEHSkid_Car_skid_on_dirt', [0.3, 2.6], 'highpass=f=120,lowpass=f=1500,lowpass=f=2200', 0.6), loop('Land_Rover', [41.6, 47], 'highpass=f=150,bass=g=-14:f=200,lowpass=f=2000,lowpass=f=2600', 1)],
  // Once.
  'car-door-open': [once('VEHDoor_Car', [0.55, 0.85], DULL, 0.15), once('VEHDoor_Car', [5.42, 5.75], DULL, 0.2), once('R03_15', [1.95, 2.6], DULL, 0.3)],
  'car-door-shut': [once('VEHDoor_Car', [2.28, 2.62], DULL, 0.2), once('VEHDoor_Car', [8.31, 8.7], DULL, 0.25), once('R09_37', [1.98, 2.7], DULL, 0.4)],
  'car-glass-crack': [once('GLASBrk_Small', [32.45, 33.2], GLASS, 0.3), once('GLASCrsh_Small', [5.72, 6.2], GLASS, 0.3), once('GLASCrsh_Small', [16.12, 16.6], GLASS, 0.3)],
  'car-glass-break': [once('R28_12', [0.08, 1.75], GLASS, 0.6), once('GLASCrsh_Small', [3.62, 5], GLASS, 0.7), once('R28_11', [0.98, 2.9], GLASS, 0.9)],
  'car-hit-light': [once('Various_side', [38.35, 39.4], HIT, 0.5), once('Various_side', [43.25, 44.4], HIT, 0.5), once('Various_side', [40.55, 42.2], HIT, 0.9)],
  'car-hit-heavy': [once('Heavy_short', [0.31, 1.9], HIT, 0.9), once('Big_heavy', [1.38, 2.45], HIT, 0.6), once('CRASH_Heavy_auto', [0.32, 3.9], HIT, 1.6), once('Big_auto', [0.03, 3.6], HIT, 1.6)],
  'car-no-fuel': [once('never_does', [0.02, 3.4], DULL, 0.7, 0.02), once('tries_to_start_with', [2.4, 6.6], DULL, 0.4, 0.02)],
}
const made = (o) => {
  if (o.parts) return layered(from, o.parts)
  const a = read(join(from, named(o.of)), o.at, o.filter)
  return o.lapS ? round(even(a), o.lapS) : ends(a, o.inS, o.outS)
}
writeOptions(OPTIONS, CHOSEN, made, all)
