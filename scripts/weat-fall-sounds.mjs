#!/usr/bin/env node
// What is heard as a player falls in Weat, put together from free recordings (all CC0) into public/sounds/weat:
// death.mp3, the low blow the world slows on, and body-fall.mp3, a body meeting the ground.
//
//   node scripts/weat-fall-sounds.mjs <folder> [<folder for all the choices>]
//
// The folder holds the recordings:
//   falling/   "75 CC0 breaking / falling / hit sfx", https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx
//   cannon/    "Cannon fire", https://opengameart.org/content/cannon-fire
//   distant/   "Muffled Distant Explosion" (a log drum), https://opengameart.org/content/muffled-distant-explosion
//   heart/     "Heartbeat single sound", https://opengameart.org/content/heartbeat-single-sound
//   steps/     "Fantozzi's Footsteps (Grass/Sand & Stone)", https://opengameart.org/content/fantozzis-footsteps-grasssand-stone
// Each is dull (nothing sharp over it), starts on its blow, and dies away by itself to nothing.

import { spawnSync } from 'node:child_process'
import { mkdirSync, readdirSync } from 'node:fs'
import { join } from 'node:path'

const [from, all] = process.argv.slice(2)
if (!from) throw new Error('node scripts/weat-fall-sounds.mjs <folder of recordings> [<folder for all the choices>]')
const OUT = new URL('../public/sounds/weat/', import.meta.url).pathname
const RATE = 44100
/** The loudest 50 ms (root mean square). */
const LOUD = 0.24

/** `of`: the recording; `rate`: how fast it is played; `soft`: nothing above (Hz); `k`: how loud; `at`: how late it comes (s); `s`: how long it takes to die away, by a factor of e (s). */
const CHOICES = {
  death: [
    // A blow to the body, a cannon's lows under it.
    [{ of: 'falling/bfh1_hit_02', rate: 0.55, soft: 900, k: 1 }, { of: 'cannon/cannon', rate: 0.62, soft: 380, k: 0.9, s: 2 }],
    // A log drum, far off.
    [{ of: 'distant/distant', rate: 0.85, soft: 700, k: 1, s: 1.1 }],
    // The first, and the heart beats twice more, slower and weaker.
    [{ of: 'falling/bfh1_hit_02', rate: 0.55, soft: 900, k: 1 }, { of: 'cannon/cannon', rate: 0.62, soft: 380, k: 0.6, s: 0.6 }, { of: 'heart/heart', rate: 0.85, soft: 500, k: 0.6, at: 1.1, s: 0.8 }, { of: 'heart/heart', rate: 0.75, soft: 420, k: 0.4, at: 2.5, s: 0.8 }],
    // Shorter and drier: the blow alone, twice as deep.
    [{ of: 'falling/bfh1_hit_07', rate: 0.42, soft: 700, k: 1 }, { of: 'falling/bfh1_wood_hit_03', rate: 0.4, soft: 500, k: 0.7 }],
  ],
  'body-fall': [
    // Down on earth: a dull blow, clothes and grit.
    [{ of: 'falling/bfh1_hit_07', rate: 0.8, soft: 1600, k: 1 }, { of: 'steps/Fantozzi-SandL1', rate: 0.7, soft: 3000, k: 0.35, at: 0.02 }],
    [{ of: 'falling/bfh1_hit_02', rate: 0.75, soft: 1600, k: 1 }, { of: 'steps/Fantozzi-SandR2', rate: 0.65, soft: 3000, k: 0.35, at: 0.03 }],
  ],
}
/** Of each, the one the game plays. */
const CHOSEN = { death: 0, 'body-fall': 0 }

function ffmpeg(args, input) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 30 })
  if (r.status) throw new Error(`${args.join(' ')}\n${r.stderr}`)
  return r.stdout
}
function fileOf(of) {
  const [pack, name] = of.split('/')
  const seen = readdirSync(join(from, pack), { recursive: true }).filter((f) => new RegExp(`(^|/)${name}\\.(ogg|wav|flac)$`).test(f))
  if (!seen.length) throw new Error(`no ${of}`)
  return join(from, pack, seen[0])
}
const rms = (a, i, j) => {
  let s = 0
  for (let k = i; k < j; k++) s += a[k] ** 2
  return Math.sqrt(s / (j - i))
}
const loudest = (a) => {
  const w = Math.round(RATE * 0.05)
  let most = 0
  for (let i = 0; i < a.length; i += w / 5) most = Math.max(most, rms(a, i, Math.min(a.length, i + w)))
  return most
}
/** One recording, from the moment it begins, as loud as any other. */
function part({ of, rate = 1, soft, s }) {
  const out = ffmpeg(['-i', fileOf(of), '-af', `aresample=${RATE},asetrate=${Math.round(RATE * rate)},aresample=${RATE},highpass=f=32,lowpass=f=${soft},lowpass=f=${soft}`, '-ac', '1', '-f', 'f32le', '-'])
  let a = new Float32Array(out.buffer.slice(out.byteOffset, out.byteOffset + (out.length & ~3)))
  const top = a.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
  a = a.slice(Math.max(0, a.findIndex((v) => Math.abs(v) > top * 0.06) - Math.round(RATE * 0.004)))
  const loud = loudest(a)
  return a.map((v, i) => (v / loud) * (s ? Math.exp(-i / RATE / s) : 1))
}
function mixed(parts) {
  const all = parts.map((p) => ({ a: part(p), k: p.k, at: Math.round((p.at ?? 0) * RATE) }))
  let sum = new Float32Array(Math.max(...all.map(({ a, at }) => a.length + at)))
  for (const { a, k, at } of all) a.forEach((v, i) => (sum[i + at] += v * k))
  // (To where nothing more is heard of it, and out.)
  const most = loudest(sum)
  const w = Math.round(RATE * 0.02)
  let end = sum.length
  while (end > w && rms(sum, end - w, end) < most * 0.004) end -= w
  sum = sum.slice(0, end)
  const by = Math.min(LOUD / most, 0.95 / sum.reduce((m, v) => Math.max(m, Math.abs(v)), 0))
  const fade = Math.min(RATE * 0.25, end / 3)
  return sum.map((v, i) => v * by * Math.min(1, i / (RATE * 0.003), (end - 1 - i) / fade))
}
const write = (a, file) => ffmpeg(['-f', 'f32le', '-ar', String(RATE), '-ac', '1', '-i', '-', '-codec:a', 'libmp3lame', '-b:a', '96k', file], Buffer.from(a.buffer, a.byteOffset, a.byteLength))

if (all) mkdirSync(all, { recursive: true })
for (const [name, choices] of Object.entries(CHOICES))
  choices.forEach((parts, i) => {
    if (i !== CHOSEN[name] && !all) return
    const a = mixed(parts)
    if (i === CHOSEN[name]) write(a, join(OUT, `${name}.mp3`))
    if (all) write(a, join(all, `${name}-${i + 1}.mp3`))
    console.log(name, i + 1, `${(a.length / RATE).toFixed(2)} s`)
  })
