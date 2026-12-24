#!/usr/bin/env node
// The doors of Weat's shops and garages, cut from free recordings of real doors into public/assets/sounds:
// door-open.mp3 and door-shut.mp3, one of glass or metal; shutter-up.mp3 and shutter-down.mp3, one that rolls up.
//
//   node scripts/weat-door-sounds.mjs <folder of recordings> [<folder for every option>]
//
// Of each there are some options to hear and choose from; CHOSEN are those in the game. The recordings:
//   Springlocked_cellar_door.ogg, Garage_door_opening.ogg, Garage_door_closing.ogg   https://commons.wikimedia.org/wiki/File:<name> (public domain)
//   door_close_03.ogg, door_close_04.ogg, microwave_door_open.ogg, microwave_door_close.ogg   "100 CC0 SFX", https://opengameart.org/content/100-cc0-sfx (CC0)
//   Car_Door_Open.ogg   https://opengameart.org/content/car-sound-effects-pack-low-quality (CC0)
//   383162.mp3   a lift's steel doors: https://freesound.org/people/barkenov/sounds/383162/ (CC0)
// (The garage door squeals: only where it rolls and where it lands is taken.)

import { layered, writeOptions } from './weat-cut.mjs'

const [from, all] = process.argv.slice(2)
if (!from) throw new Error('node scripts/weat-door-sounds.mjs <folder of recordings> [<folder for every option>]')

const SOFT = 'lowpass=f=2200,lowpass=f=2800'
const DULL = 'lowpass=f=1300,lowpass=f=1800'
const ROLLS = { of: 'Garage_door_opening.ogg', filter: SOFT }
const STEEL = { of: '383162.mp3', filter: SOFT }
const LANDS = { of: 'Garage_door_closing.ogg', at: [5.42, 5.95], filter: DULL, inS: 0.01 }

const CHOSEN = { 'door-open': 1, 'door-shut': 1, 'shutter-up': 1, 'shutter-down': 1 }
const OPTIONS = {
  'door-open': [
    { parts: [{ of: 'Springlocked_cellar_door.ogg', at: [6.58, 7.12], filter: SOFT, inS: 0.005, outS: 0.3 }] },
    { parts: [{ of: 'microwave_door_open.ogg', at: [0.12, 0.7], rate: 0.95, filter: SOFT, inS: 0.03, outS: 0.25 }] },
    { parts: [{ of: 'Car_Door_Open.ogg', at: [0.05, 0.36], rate: 0.8, filter: SOFT, inS: 0.01, outS: 0.2 }] },
  ],
  'door-shut': [
    { parts: [{ of: 'door_close_04.ogg', at: [0, 0.5], filter: DULL, outS: 0.3 }] },
    { parts: [{ of: 'microwave_door_close.ogg', at: [0.27, 0.7], rate: 0.85, filter: DULL, inS: 0.01, outS: 0.3 }] },
    { parts: [{ of: 'door_close_03.ogg', at: [0, 0.4], rate: 0.85, filter: DULL, outS: 0.3 }] },
  ],
  'shutter-up': [
    { parts: [{ ...ROLLS, at: [3.15, 4.3], rate: 1.05, inS: 0.12, outS: 0.45 }] },
    { parts: [{ ...STEEL, at: [1, 2.1], inS: 0.12, outS: 0.45 }] },
    { parts: [{ ...STEEL, at: [1, 2.1], inS: 0.12, outS: 0.45 }, { ...ROLLS, at: [3.15, 4.3], rate: 1.05, gain: 0.8, inS: 0.1, outS: 0.5 }] },
  ],
  'shutter-down': [
    { parts: [{ ...ROLLS, at: [3.4, 4.1], gain: 0.5, inS: 0.1, outS: 0.15 }, { ...LANDS, lateS: 0.58 }] },
    { parts: [{ ...STEEL, at: [1.4, 2.1], gain: 0.5, inS: 0.1, outS: 0.15 }, { ...LANDS, lateS: 0.58 }] },
    { parts: [{ ...STEEL, at: [1.4, 2.1], gain: 0.4, inS: 0.1, outS: 0.15 }, { ...ROLLS, at: [3.4, 4.1], gain: 0.5, inS: 0.1, outS: 0.15 }, { ...LANDS, lateS: 0.58 }] },
  ],
}
writeOptions(OPTIONS, CHOSEN, ({ parts }) => layered(from, parts), all)
