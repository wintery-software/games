#!/usr/bin/env node
// The water of a shower in Weat, going round as long as it runs: public/sounds/weat/shower.mp3.
//
//   node scripts/weat-shower-sound.mjs <Shower.ogg>
//
// From "Shower" by natalie, of pdsounds.org, given to the public domain by its maker:
// https://commons.wikimedia.org/wiki/File:Shower.ogg

import { spawnSync } from 'node:child_process'

const [from] = process.argv.slice(2)
if (!from) throw new Error('node scripts/weat-shower-sound.mjs <Shower.ogg>')
const OUT = new URL('../public/sounds/weat/shower.mp3', import.meta.url).pathname
const RATE = 44100
/** Where in it the water runs evenly (s), and how much of what follows is laid over its beginning, for it to go round. */
const [AT_S, FOR_S, OVER_S] = [4.6, 4.8, 0.6]
/** A little over at each end, as decoders add their own (as src/weat/sound.ts LOOPS has it). */
const SPARE_S = 0.5
/** No rumble, and nothing sharp (Hz). */
const [LOW_HZ, SOFT_HZ] = [110, 3600]
/** How loud (root mean square). */
const LOUD = 0.08

function ffmpeg(args, input) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 28 })
  if (r.status) throw new Error(`${args.join(' ')}\n${r.stderr}`)
  return r.stdout
}
// (Begun earlier: the filters are at rest by then.)
const raw = ffmpeg(['-i', from, '-af', `highpass=f=${LOW_HZ},lowpass=f=${SOFT_HZ},lowpass=f=${SOFT_HZ}`, '-ac', '1', '-ar', `${RATE}`, '-f', 'f32le', '-'])
const all = new Float32Array(raw.buffer, raw.byteOffset, raw.length >> 2)
const [at, n, over] = [AT_S, FOR_S, OVER_S].map((s) => Math.round(s * RATE))
const round = Float32Array.from({ length: n }, (_, i) => {
  // (By power: the two are not alike.)
  const k = Math.min(1, i / over)
  return all[at + i] * Math.sqrt(k) + (k < 1 ? all[at + n + i] * Math.sqrt(1 - k) : 0)
})
const rms = Math.sqrt(round.reduce((s, v) => s + v * v, 0) / n)
const spare = Math.round(SPARE_S * RATE)
const out = Float32Array.from({ length: n + spare * 2 }, (_, i) => (round[(i - spare + n) % n] * LOUD) / rms)
console.log(`round from ${SPARE_S} to ${SPARE_S + FOR_S} s, at the most ${out.reduce((m, v) => Math.max(m, Math.abs(v)), 0).toFixed(2)}`)
ffmpeg(['-f', 'f32le', '-ar', `${RATE}`, '-ac', '1', '-i', '-', '-b:a', '80k', OUT], Buffer.from(out.buffer))
