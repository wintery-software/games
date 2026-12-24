#!/usr/bin/env node
// What Weat's cars sound of besides their engines (scripts/weat-car-engines.mjs): tyres rolling and skidding, on a road
// and off it, their doors, their windows, what they run into, and an engine that will not start. Cut from free
// recordings of real ones into public/assets/sounds.
//
//   node scripts/weat-car-effects.mjs <folder of recordings> [<folder for every option>]
//
// CC0, out of two old film sound libraries on archive.org, each <library>-<folder>-<name>.wav:
//   SSE  https://archive.org/details/SSE_Library_VEHICLES (and _DESTRUCTION, _GLASS, _METAL)
//   Red  https://archive.org/details/Red_Library_Cars_1 (and _2, _3, _Crashes)
// And from Wikimedia Commons, m-<name>.ogg:
//   plasclat  « Plastic object clattering », plastoys  « Clattering and rummaging with plastic toys », stones  « Assorted gravel rock and stones »: public domain
//   shards  « Sound effect of cleaning broken and shattered glass », by Subhashish Panigrahi, CC BY-SA 4.0
// Of each there are some options to hear and choose from; CHOSEN are those in the game.

import { readdirSync } from 'node:fs'
import { join } from 'node:path'
import { ends, even, layered, read, round, writeOptions } from './weat-cut.mjs'

const [from, all] = process.argv.slice(2)
if (!from) throw new Error('node scripts/weat-car-effects.mjs <folder of recordings> [<folder for every option>]')
const FILES = readdirSync(from)
/** By a part of its name. */
const named = (part) => FILES.find((f) => f.includes(part)) ?? part

const DULL = 'highpass=f=60,lowpass=f=2600,lowpass=f=3600'
const GLASS = 'highpass=f=200,treble=g=-6:f=4500,lowpass=f=6000'
const SKID_BRIGHT = 'highpass=f=220,treble=g=4:f=2200,lowpass=f=6500,lowpass=f=8000'
const DIRT = 'highpass=f=160,treble=g=4:f=2200,lowpass=f=6000,lowpass=f=7500'

/** Its bumpers are plastic, on sheet metal: something hollow and dull, and the plastic itself over it, slowed to its size. */
const hood = (at, gain, lateS = 0) => ({ of: 'falling_on_car_hood', at, gain, lateS, filter: 'highpass=f=90,lowpass=f=900,lowpass=f=1400', outS: at[1] - at[0] })
const plastic = (of, at, gain, lateS = 0, rate = 0.75) => ({ of: `m-${of}`, at, gain, lateS, rate, filter: 'highpass=f=160,lowpass=f=4800,lowpass=f=6000' })
const metal = (of, at, gain, lateS = 0) => ({ of, at, gain, lateS, filter: 'highpass=f=150,bass=g=-6:f=300,lowpass=f=4200,lowpass=f=5000' })
/** Toughened glass goes all to small bits at once: a crack, and a shower of them, thick and soon over. The bits are real ones, swept up. */
const BITS = [1.48, 2.93, 4.49, 6.66, 6.88, 7.6, 8.3, 9.44, 10, 10.52, 11.17, 11.41, 12.83, 15.42, 18.04, 18.51, 19.22, 24.7, 25.14]
const bits = (n, overS, gain, lateS = 0.02) =>
  Array.from({ length: n }, (_, i) => {
    const t = (i / n) ** 1.7
    const from = BITS[(i * 7) % BITS.length]
    return { of: 'm-shards', at: [from, from + 0.16 + 0.1 * ((i * 5) % 3)], gain: gain * (1 - t) ** 1.2 + 0.03, lateS: lateS + overS * t, rate: 0.8 + 0.07 * ((i * 3) % 7), filter: 'highpass=f=500,treble=g=-5:f=5000,lowpass=f=7500,lowpass=f=9000' }
  })
const GLASS_ALL = 'highpass=f=260,treble=g=-3:f=5000,lowpass=f=7500,lowpass=f=9000'

const CHOSEN = { 'car-skid': 1, 'car-skid-rough': 1, 'car-roll': 2, 'car-roll-rough': 1, 'car-glass-crack': 2, 'car-door-open': 3, 'car-door-shut': 3, 'car-glass-break': 1, 'car-hit-light': 1, 'car-hit-heavy': 1, 'car-no-fuel': 1 }
const loop = (of, at, filter, lapS = 0.6) => ({ of, at, filter, lapS })
const once = (of, at, filter, outS, inS = 0.004) => ({ of, at, filter, inS, outS })
const OPTIONS = {
  // Go round, louder and quieter with the car.
  'car-skid': [loop('VEHSkid_Choice', [33.4, 36.3], SKID_BRIGHT, 0.4), loop('VEHSkid_Choice', [25.2, 27.6], SKID_BRIGHT, 0.4), loop('underground_parking', [44.6, 46], SKID_BRIGHT, 0.3)],
  'car-skid-rough': [loop('VEHSkid_Car_skids_dirt', [42.3, 44.9], DIRT, 0.5), loop('VEHSkid_Car_skid_on_dirt', [2.8, 5.3], DIRT, 0.5)],
  'car-roll': [loop('VEHInt_Steady', [2, 14], 'highpass=f=90,bass=g=-10:f=160,lowpass=f=1800,lowpass=f=2400', 1), loop('R04_02', [8, 14], 'highpass=f=90,bass=g=-10:f=160,lowpass=f=1800,lowpass=f=2400', 1)],
  'car-roll-rough': [loop('VEHSkid_Car_skid_on_dirt', [0.3, 5.4], DIRT, 0.8), { lapS: 0.8, parts: [{ of: 'VEHSkid_Car_skid_on_dirt', at: [0.3, 5.4], filter: DIRT, inS: 0.001, outS: 0.001 }, { of: 'm-stones', at: [16, 21.1], gain: 0.5, filter: 'highpass=f=300,lowpass=f=5000,lowpass=f=7000', inS: 0.001, outS: 0.001 }] }, loop('Land_Rover', [41.6, 47], 'highpass=f=260,treble=g=9:f=1800,lowpass=f=6000,lowpass=f=7500', 1)],
  // Once.
  'car-door-open': [once('VEHDoor_Car', [0.55, 0.85], DULL, 0.15), once('VEHDoor_Car', [5.42, 5.75], DULL, 0.2), once('R03_15', [1.95, 2.6], DULL, 0.3)],
  'car-door-shut': [once('VEHDoor_Car', [2.28, 2.62], DULL, 0.2), once('VEHDoor_Car', [8.31, 8.7], DULL, 0.25), once('R09_37', [1.98, 2.7], DULL, 0.4)],
  'car-glass-crack': [once('GLASBrk_Small', [32.45, 33.2], GLASS, 0.3), once('GLASCrsh_Small', [5.72, 6.2], GLASS, 0.3), once('GLASCrsh_Small', [16.12, 16.6], GLASS, 0.3)],
  'car-glass-break': [
    { parts: [{ of: 'R28_13', at: [8.553, 9.6], filter: GLASS_ALL }, ...bits(26, 0.9, 0.5)] },
    { parts: [{ of: 'R28_13', at: [12.638, 13.6], filter: GLASS_ALL }, ...bits(18, 0.6, 0.45)] },
    { parts: [hood([12.29, 12.6], 0.7), { of: 'R28_13', at: [8.553, 8.8], filter: GLASS_ALL }, ...bits(44, 1.1, 0.7)] },
  ],
  'car-hit-light': [
    { parts: [hood([15.51, 15.75], 0.7), plastic('plasclat', [2.615, 2.95], 1), plastic('plasclat', [3.7, 4], 0.4, 0.1)] },
    { parts: [hood([31.92, 32.2], 0.45), plastic('plastoys', [8.365, 8.7], 1, 0, 0.7), plastic('plastoys', [20.15, 20.6], 0.4, 0.05, 0.7)] },
    { parts: [hood([36.09, 36.3], 0.35), plastic('plasclat', [3.28, 3.65], 1, 0, 0.85)] },
  ],
  'car-hit-heavy': [
    { parts: [hood([31.92, 32.3], 0.9), metal('foley_good', [0.36, 1.3], 0.8), plastic('plastoys', [8.365, 8.8], 0.8, 0.01, 0.62), plastic('plasclat', [3.7, 4.1], 0.3, 0.3)] },
    { parts: [hood([15.51, 15.85], 0.9), metal('sideswiping', [0.03, 0.8], 0.7), plastic('plasclat', [2.615, 3], 0.8, 0.02, 0.65), plastic('plastoys', [20.15, 20.7], 0.35, 0.12, 0.65)] },
    { parts: [hood([31.92, 32.3], 0.9), metal('foley_good', [0.36, 1.5], 0.7), metal('much_crunching', [6.91, 7.5], 0.45, 0.1), plastic('plastoys', [1.635, 2.1], 0.8, 0.01, 0.62), plastic('plastoys', [53.6, 54.7], 0.25, 0.45, 0.8), ...bits(10, 0.7, 0.15, 0.2)] },
  ],
  'car-no-fuel': [once('never_does', [0.02, 3.4], DULL, 0.7, 0.02), once('tries_to_start_with', [2.4, 6.6], DULL, 0.4, 0.02)],
}
const made = (o) => {
  if (o.parts) {
    const a = layered(from, o.parts.map((p) => ({ ...p, of: named(p.of) })))
    return o.lapS ? round(even(a), o.lapS) : a
  }
  const a = read(join(from, named(o.of)), o.at, o.filter)
  return o.lapS ? round(even(a), o.lapS) : ends(a, o.inS, o.outS)
}
writeOptions(OPTIONS, CHOSEN, made, all)
