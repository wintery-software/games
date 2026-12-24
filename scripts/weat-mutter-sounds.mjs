#!/usr/bin/env node
// What those one talks to in Weat mutter (src/weat/mutter.ts), cut from free recordings into public/sounds/weat: no
// words, and no human voice. npc-talk-gurgle.mp3 holds the syllables one after another, src/weat/mutter.json where each lies and
// how its kind is spoken.
//
//   node scripts/weat-mutter-sounds.mjs <folder of recordings> [<folder for every kind>]
//
// There are some kinds to hear and choose from; CHOSEN is the one in the game. The recordings, all CC0:
//   camel2.wav      camels grunting: https://archive.org/details/SSE_Library_ANIMALS (WILD/ANMLWild_Camels grunt and call; birds in bg)
//   pigs2.wav       pigs: https://archive.org/details/Red_Library_Animals_Farm (R01-40-Pigs Snorting and Squealing)
//   straw.wav       bubbles blown through a straw: https://archive.org/details/Red_Library_Water_2 (R25-04-Blow Bubbles with Straw)
//   bassoon-*.wav   a bassoon's short notes: https://github.com/sgossner/VSCO-2-CE (Woodwinds/Bassoon/stac)
// (Of those from archive.org the first seconds, and some of the last, are someone reading out a number: never taken.)

import { spawnSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { ends, loudest, RATE, read } from './weat-cut.mjs'

const [from, all] = process.argv.slice(2)
if (!from) throw new Error('node scripts/weat-mutter-sounds.mjs <folder of recordings> [<folder for every kind>]')

/** As loud to an ear, each of them; and so much of nothing between two (s). */
const LOUD = 0.12
const PEAK_MAX = 0.9
const APART_S = 0.08

/** So many of one length out of a long call, evenly along it. */
const along = (of, [a, b], n, s, hz) => Array.from({ length: n }, (_, i) => ({ of, at: a + ((b - a - s) * i) / Math.max(1, n - 1), s, hz }))
const each = (of, s, list) => list.map(([at, hz]) => ({ of, at, s, hz }))

const CHOSEN = 'hum'
/**
 * `hz`: how high all of it is made to be, from what each piece is (`hz` of a piece; an octave under it is as good).
 * `way`, how it is spoken (mutter.ts): how fast it is played for a voice of 1, and how much a voice changes that; how
 * long a syllable is and how far from one to the next (s); and what is let through as the mouth is shut and open (Hz).
 */
const KINDS = {
  hum: {
    hz: 110,
    filter: 'highpass=f=70,lowpass=f=3200',
    pieces: [
      ...along('camel2', [12.9, 13.48], 2, 0.36, 116),
      ...along('camel2', [18.28, 18.9], 2, 0.36, 108),
      ...along('camel2', [19.7, 20.7], 2, 0.36, 110),
      ...along('camel2', [21.45, 22.3], 2, 0.36, 111),
      ...along('camel2', [23.7, 24.5], 2, 0.36, 118),
      ...along('camel2', [25.5, 26.4], 2, 0.36, 108),
      ...along('camel2', [5.55, 5.98], 1, 0.36, 98),
      ...along('camel2', [6.66, 7.1], 1, 0.36, 98),
      // (This rolls, an octave under it.)
      ...along('camel2', [10.2, 10.9], 2, 0.36, 60),
    ],
    way: { rate: 1, spread: 1, s: 0.15, everyS: 0.165, mouth: [420, 1500] },
  },
  grunt: {
    hz: 196,
    filter: 'highpass=f=60,lowpass=f=2400',
    pieces: each('pigs2', 0.26, [[5.16, 198], [7.84, 196], [8.47, 193], [9.15, 207], [9.73, 184], [11.0, 202], [16.31, 175], [18.73, 193], [19.41, 184], [20.91, 209], [22.37, 207], [22.76, 207], [23.19, 204], [35.89, 192], [36.44, 186], [37.0, 196]]),
    way: { rate: 0.95, spread: 0.9, s: 0.17, everyS: 0.185, mouth: [700, 2000] },
  },
  bubble: {
    hz: 500,
    filter: 'highpass=f=150,lowpass=f=1500,lowpass=f=1900',
    pieces: each('straw', 0.17, [[3.23, 519], [3.65, 485], [3.93, 482], [4.18, 522], [4.35, 498], [4.53, 519], [4.62, 516], [5.93, 500], [6.2, 500], [6.3, 500], [6.54, 545]]),
    way: { rate: 0.62, spread: 0.75, s: 0.19, everyS: 0.17, mouth: [900, 1900] },
  },
  reed: {
    hz: 120,
    filter: 'highpass=f=70,lowpass=f=2600',
    pieces: ['A1_v1_rr1', 'A1_v1_rr2', 'A1_v2_rr1', 'C2_v1_rr1', 'C2_v1_rr2', 'C2_v2_rr1', 'E2_v1_rr1', 'E2_v1_rr2', 'E2_v2_rr1'].map((n) => ({ of: `bassoon-${n}`, at: 0.005, s: 0.3, hz: { A: 110, C: 131, E: 165 }[n[0]] })),
    way: { rate: 0.95, spread: 1, s: 0.15, everyS: 0.165, mouth: [380, 1300] },
  },
}

for (const [name, { hz, filter, pieces, way }] of Object.entries(KINDS)) {
  if (name !== CHOSEN && !all) continue
  const cuts = []
  const out = []
  let n = 0
  const rest = (s) => (out.push(new Float32Array(Math.round(s * RATE))), (n += out.at(-1).length))
  rest(APART_S)
  for (const p of pieces) {
    // (Nearest to it by octaves.)
    const by = (hz / p.hz) * 2 ** Math.round(Math.log2(p.hz / hz))
    const x = ends(read(join(from, `${p.of}.wav`), [p.at, p.at + p.s], `asetrate=${Math.round(RATE * by)},aresample=${RATE},${filter}`), 0.012, 0.05, 1)
    const k = Math.min(LOUD / loudest(x), PEAK_MAX / x.reduce((m, v) => Math.max(m, Math.abs(v)), 0))
    cuts.push([+(n / RATE).toFixed(3), +(x.length / RATE).toFixed(3)])
    out.push(x.map((v) => v * k))
    n += x.length
    rest(APART_S)
  }
  const whole = new Float32Array(n)
  let i = 0
  for (const x of out) whole.set(x, i), (i += x.length)
  const save = (mp3, json) => {
    const r = spawnSync('ffmpeg', ['-v', 'error', '-y', '-f', 'f32le', '-ar', `${RATE}`, '-ac', '1', '-i', '-', '-map_metadata', '-1', '-codec:a', 'libmp3lame', '-b:a', '96k', mp3], { input: Buffer.from(whole.buffer) })
    if (r.status) throw new Error(`${r.stderr}`)
    writeFileSync(json, `${JSON.stringify({ kind: name, way, cuts })}\n`)
  }
  console.log(name, cuts.length, `${(n / RATE).toFixed(1)} s`)
  const root = new URL('..', import.meta.url).pathname
  if (name === CHOSEN) save(join(root, 'public/sounds/weat/npc/npc-talk-gurgle.mp3'), join(root, 'src/weat/mutter.json'))
  if (all) mkdirSync(all, { recursive: true }), save(join(all, `${name}.mp3`), join(all, `${name}.json`))
}
