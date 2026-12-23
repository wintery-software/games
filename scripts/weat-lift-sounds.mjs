#!/usr/bin/env node
// What is heard in a lift in Weat, cut from free recordings of real lifts (all CC0) into public/sounds/weat:
// lift-shut.mp3 and lift-open.mp3, its doors; lift-ding.mp3, as it stops; and lift.mp3, its going, which goes round.
//
//   node scripts/weat-lift-sounds.mjs <folder>
//
// The folder holds the recordings, each by its number there (<number>.mp3):
//   383162  the doors, https://freesound.org/people/barkenov/sounds/383162/
//   119448  the ding, https://freesound.org/people/lmbubec/sounds/119448/
//   263829  the going, https://freesound.org/people/edhutschek/sounds/263829/
// Each is soft: nothing sharp over it, and of the ding only its low tone.

import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const [from] = process.argv.slice(2)
if (!from) throw new Error('node scripts/weat-lift-sounds.mjs <folder of recordings>')
const OUT = new URL('../public/sounds/weat/', import.meta.url).pathname
const RATE = 44100
/** The loudest 50 ms of each (root mean square). */
const LOUD = 0.2
/** The going: its end is laid over its start for so long, and there is so much over at each end (s), as decoders add their own. */
const LAP_S = 1.5
const SPARE_S = 0.5

/** `at`, `s`: where it lies in the recording (s); `low`, `high`: nothing under or over (Hz); `inS`, `outS`: how soon it comes and goes (s). */
const CUTS = {
  'lift-shut': { of: 383162, at: 0.7, s: 2.3, low: 60, high: 2200, inS: 0.05, outS: 0.7 },
  'lift-open': { of: 383162, at: 31.28, s: 1.9, low: 60, high: 2200, inS: 0.05, outS: 0.7 },
  'lift-ding': { of: 119448, at: 0.62, s: 1.8, low: 300, high: 1100, inS: 0.012, outS: 1.2 },
  lift: { of: 263829, at: 7, s: 12, low: 45, high: 900, isRound: true },
}

function ffmpeg(args, input) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 30 })
  if (r.status) throw new Error(`${args.join(' ')}\n${r.stderr}`)
  return r.stdout
}
const loudest = (a) => {
  const w = Math.round(RATE * 0.05)
  let most = 0
  for (let i = 0; i + w <= a.length; i += w >> 2) {
    let s = 0
    for (let k = i; k < i + w; k++) s += a[k] ** 2
    most = Math.max(most, Math.sqrt(s / w))
  }
  return most
}
/** Its end laid over its start, evenly loud, and a little of it over at each end. */
function round(a) {
  const lap = LAP_S * RATE
  const n = a.length - lap
  const ring = Float32Array.from({ length: n }, (_, i) => (i < lap ? a[i] * Math.sqrt(i / lap) + a[n + i] * Math.sqrt(1 - i / lap) : a[i]))
  const spare = SPARE_S * RATE
  return Float32Array.from({ length: n + 2 * spare }, (_, i) => ring[(i - spare + n) % n])
}

for (const [name, { of, at, s, low, high, inS, outS, isRound }] of Object.entries(CUTS)) {
  const raw = ffmpeg(['-ss', String(at), '-t', String(s), '-i', join(from, `${of}.mp3`), '-af', `aresample=${RATE},highpass=f=${low},lowpass=f=${high},lowpass=f=${high}`, '-ac', '1', '-f', 'f32le', '-'])
  let a = new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + (raw.length & ~3)))
  if (isRound) a = round(a)
  const by = Math.min(LOUD / loudest(a), 0.95 / a.reduce((m, v) => Math.max(m, Math.abs(v)), 0))
  const n = a.length
  a = a.map((v, i) => v * by * (isRound ? 1 : Math.min(1, i / (inS * RATE)) * Math.min(1, (n - 1 - i) / (outS * RATE)) ** 2))
  ffmpeg(['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '96k', join(OUT, `${name}.mp3`)], Buffer.from(a.buffer, a.byteOffset, a.byteLength))
  console.log(name, `${(n / RATE).toFixed(2)} s`, isRound ? `goes round ${SPARE_S} to ${(n / RATE - SPARE_S).toFixed(2)}` : '')
}
