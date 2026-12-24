#!/usr/bin/env node
// The engines of Weat's cars (src/weat/engine.ts), another for each make, cut from free recordings of real ones into
// public/assets/sounds: engine-<make>-start.mp3; and engine-<make>-idle.mp3 and
// engine-<make>-run.mp3, which go round.
//
//   node scripts/weat-car-engines.mjs <folder of recordings> [<folder for every option>]
//
// All are from Wikimedia Commons, « … - engine and exhaust sound », CC BY 3.0: c-<name>.opus of
//   sentra  Nissan Sentra    mazda3  Mazda Mazda3    juke  Nissan Juke        (Japanese)
//   bmwx5   BMW X5           bmw330  BMW 330i                                 (German)
//   cruze   Chevrolet Cruze (made in Korea)          ceed  Kia Ceed           (Korean)
//   suburban  Chevrolet Suburban                     bronco  Ford Bronco      (American)
// and motor-electric.mp3, an electric car's: m-screwdriver.ogg, « Akkuschrauber – Cordless Screwdriver.ogg », CC BY-SA 4.0, a motor under load.
// An exhaust is nearly all under 100 Hz, which a phone or a laptop does not play: that part is turned down, so the rest of it is heard.

import { join } from 'node:path'
import { ends, even, read, round, steady, writeOptions } from './weat-cut.mjs'

const [from, all] = process.argv.slice(2)
if (!from) throw new Error('node scripts/weat-car-engines.mjs <folder of recordings> [<folder for every option>]')
const DEEP = 'highpass=f=42,bass=g=-14:f=150,lowpass=f=3000,lowpass=f=3400'
const CHOSEN = Object.fromEntries(['japanese', 'american', 'german', 'korean'].flatMap((m) => ['start', 'idle', 'run'].map((part) => [`engine-${m}-${part}`, 1])).concat([['motor-electric', 1], ['engine-american-start', 2]]))
/** As weat-engine-sounds.mjs has them. */
const loop = (of, at, hz, [least, most], lapS = 0.5, filter = DEEP) => ({ of: `c-${of}.opus`, at, hz, from: least, to: most, lapS, filter, isEven: true })
const once = (of, at) => ({ of: `c-${of}.opus`, at, filter: DEEP, inS: 0.01, outS: 0.9 })
const OPTIONS = {
  // (It turns evenly already. What is over 2.6 kHz is its gears, not a car's.)
  'motor-electric': [{ of: 'm-screwdriver.ogg', at: [27.1, 31], filter: 'highpass=f=180,lowpass=f=2600,lowpass=f=3000', lapS: 0.4, isTurned: true }],
  'engine-japanese-start': [once('mazda3', [6.98, 9.5]), once('sentra', [0.02, 2.4])],
  'engine-german-start': [once('bmwx5', [5.62, 8.2]), once('bmw330', [4.45, 7])],
  'engine-korean-start': [once('cruze', [24.75, 27.6])],
  'engine-american-start': [once('suburban', [8.7, 11.4]), once('bronco', [8.6, 11.2])],
  'engine-japanese-idle': [loop('sentra', [8, 14.4], 28, [22, 36]), loop('juke', [43.8, 46.8], 25, [21, 30]), loop('mazda3', [75.3, 77.9], 27, [22, 33])],
  'engine-japanese-run': [loop('sentra', [29.4, 33.4], 84, [62, 104]), loop('mazda3', [83.9, 87.4], 80, [55, 112]), loop('sentra', [38.2, 43.7], 150, [120, 172])],
  'engine-german-idle': [loop('bmwx5', [27.5, 36.5], 50, [40, 60]), loop('bmw330', [7.2, 11], 40, [34, 48])],
  'engine-german-run': [loop('bmwx5', [7.2, 18.8], 95, [80, 110]), loop('bmwx5', [57.6, 60], 147, [120, 170])],
  'engine-korean-idle': [loop('cruze', [25.8, 36.2], 37, [30, 44]), loop('ceed', [94.6, 101.2], 44, [30, 62])],
  'engine-korean-run': [loop('cruze', [273.2, 278], 56, [44, 70]), loop('cruze', [241.5, 244.1], 98, [80, 120]), loop('ceed', [80, 84.6], 68, [56, 82])],
  'engine-american-idle': [loop('suburban', [10.4, 15.6], 89, [76, 100]), loop('suburban', [17.8, 20.2], 88, [76, 100]), loop('bronco', [2, 8], 40, [25, 60])],
  'engine-american-run': [loop('suburban', [44, 45.6], 190, [150, 230], 0.3), loop('suburban', [28.4, 34], 84, [70, 100]), loop('suburban', [66, 73], 87, [76, 100])],
}
const made = (o) => {
  const a = read(join(from, o.of), o.at, o.filter)
  return o.lapS ? round(even(o.isTurned ? a : steady(a, o)), o.lapS) : ends(a, o.inS, o.outS)
}
writeOptions(OPTIONS, CHOSEN, made, all)
