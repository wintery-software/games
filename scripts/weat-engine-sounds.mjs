#!/usr/bin/env node
// A driven car in Weat, cut from free recordings of real ones into public/assets/sounds: engine-start.mp3 and
// engine-stop.mp3; engine-idle.mp3 and engine-run.mp3, which go round, and which src/weat/engine.ts turns up, down
// and faster with the car; and tyre-burst.mp3.
//
//   node scripts/weat-engine-sounds.mjs <folder of recordings> [<folder for every option>]
//
// Of each there are some options to hear and choose from; CHOSEN are those in the game. The recordings:
//   433584.mp3                      a car starts, idles, revs and stops, at its exhaust: https://freesound.org/s/433584/ (CC0)
//   Starting_a_car_and_driving.ogg  the same from inside one: https://commons.wikimedia.org/wiki/File:Starting_a_car_and_driving.ogg (public domain)
//   Car_*.ogg                       by a phone: https://opengameart.org/content/car-sound-effects-pack-low-quality (CC0)
//   Can_of_compressed_air.ogg, Air_duster.ogg   air let out: https://commons.wikimedia.org/wiki/File:<name> (public domain)
//   cannon.ogg, impact_punch_heavy_000.ogg, impact_soft_heavy_000.ogg   the burst itself; no free recording of a real tyre was found: OpenGameArt and Kenney (CC0)
// An exhaust is nearly all under 100 Hz, which a phone or a laptop does not play: that part is turned down, so the rest of it is heard.

import { join } from 'node:path'
import { ends, even, layered, read, round, steady, writeOptions } from './weat-cut.mjs'

const [from, all] = process.argv.slice(2)
if (!from) throw new Error('node scripts/weat-engine-sounds.mjs <folder of recordings> [<folder for every option>]')

const EXHAUST = '433584.mp3'
const INSIDE = 'Starting_a_car_and_driving.ogg'
const DEEP = 'highpass=f=42,bass=g=-16:f=170,lowpass=f=3200,lowpass=f=3200'
const SOFT = 'highpass=f=60,lowpass=f=1500,lowpass=f=1500'

const CHOSEN = { 'engine-start': 1, 'engine-idle': 1, 'engine-run': 1, 'engine-stop': 1, 'tyre-burst': 1 }
/** `at`: from and to (s); `lapS`: what goes round, its end laid over its start for so long; `hz`: turned evenly at so many, found between `from` and `to` (its firing, as engine.ts has it); `parts`: laid over one another (weat-cut.mjs). */
const OPTIONS = {
  'engine-start': [
    { of: EXHAUST, at: [1.38, 3.4], filter: DEEP, inS: 0.02, outS: 0.7 },
    { of: INSIDE, at: [14.9, 18], filter: DEEP, inS: 0.05, outS: 0.8 },
    { of: 'Car_Engine_Start_Up.ogg', at: [0, 1.9], filter: SOFT, inS: 0.02, outS: 0.6 },
  ],
  'engine-idle': [
    { of: EXHAUST, at: [3.2, 10], filter: DEEP, lapS: 0.8, hz: 48, from: 40, to: 56 },
    { of: INSIDE, at: [18.1, 20.4], filter: DEEP, lapS: 0.4 },
    { of: 'Car_Engine_Loop_2.ogg', at: [0.1, 3.85], filter: SOFT, lapS: 0.5 },
  ],
  'engine-run': [
    { of: EXHAUST, at: [13.45, 17.55], filter: DEEP, lapS: 0.5, hz: 95, from: 62, to: 124, isEven: true },
    { of: INSIDE, at: [32.6, 37.2], filter: DEEP, lapS: 0.8, isEven: true },
    { of: 'Car_Engine_Loop.ogg', at: [0.1, 2], filter: SOFT, lapS: 0.4, isEven: true },
  ],
  'engine-stop': [
    { of: EXHAUST, at: [18.95, 20.25], filter: DEEP, inS: 0.12, outS: 0.25 },
    { of: INSIDE, at: [40.4, 43.1], filter: DEEP, inS: 0.2, outS: 1.2 },
    { of: 'Car_Engine_Turning_Off.ogg', at: [0.2, 1.9], filter: SOFT, inS: 0.1, outS: 0.5 },
  ],
  'tyre-burst': [
    {
      parts: [
        { of: 'cannon.ogg', at: [0, 0.5], rate: 1.7, filter: 'lowpass=f=2200' },
        { of: 'impact_punch_heavy_000.ogg', at: [0, 0.3], rate: 0.9, gain: 0.7, filter: 'lowpass=f=2600' },
        { of: 'Can_of_compressed_air.ogg', at: [1.4, 2.2], rate: 0.75, gain: 0.8, lateS: 0.03, filter: 'lowpass=f=2600,lowpass=f=3200', inS: 0.03 },
      ],
    },
    {
      parts: [
        { of: 'impact_soft_heavy_000.ogg', at: [0, 0.3], rate: 0.9, filter: 'lowpass=f=2600' },
        { of: 'cannon.ogg', at: [0, 0.4], rate: 2.2, gain: 0.7, filter: 'lowpass=f=2600' },
        { of: 'Air_duster.ogg', at: [13, 15.1], rate: 0.7, gain: 0.45, lateS: 0.04, filter: 'lowpass=f=1500,lowpass=f=2000', inS: 0.04 },
      ],
    },
    {
      parts: [
        { of: 'cannon.ogg', at: [0, 0.5], rate: 1.4, filter: 'lowpass=f=1500' },
        { of: 'Can_of_compressed_air.ogg', at: [0.25, 0.85], rate: 0.7, gain: 0.7, lateS: 0.02, filter: 'lowpass=f=2000,lowpass=f=2600', inS: 0.02 },
      ],
    },
  ],
}

function made(o) {
  if (o.parts) return layered(from, o.parts)
  let a = read(join(from, o.of), o.at, o.filter)
  if (o.hz) a = steady(a, o)
  if (o.isEven) a = even(a)
  return o.lapS ? round(a, o.lapS) : ends(a, o.inS, o.outS)
}
writeOptions(OPTIONS, CHOSEN, made, all)
