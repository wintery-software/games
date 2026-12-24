#!/usr/bin/env node
// A patrol's siren, going round as long as it is on: public/assets/sounds/robots/patrol-siren-loop.mp3.
//
//   node scripts/weat-siren-sound.mjs
//
// Of the two takes it is called by once (patrol-siren-1.mp3 and -2.mp3) and nothing else: their long rises and falls
// (wail) by turns, then their quick ones (yelp). Each is cut at its lowest, where one that falls and one that rises are
// as high as each other, and laid over the next where their waves lie on each other.

import { spawnSync } from 'node:child_process'

const HOME = new URL('../public/assets/sounds/robots/', import.meta.url).pathname
const RATE = 44100
/** What of which take follows on what (s). */
const WAILS = [[1, 0.115, 1.07], [2, 0.02, 1.0]]
const YELPS = [[2, 1.145, 1.93], [1, 1.585, 1.865], [2, 1.145, 1.93]]
const PIECES = [...WAILS, ...WAILS, ...YELPS]
/** One is laid over the next for so long, and where is looked for so far on (s): two waves of its lowest. */
const LAP = Math.round(0.012 * RATE)
const SEEK = Math.round(0.0036 * RATE)
/** A little over at each end, as decoders add their own (src/weat/take.ts finds where it goes round). */
const SPARE = Math.round(0.3 * RATE)

function ffmpeg(args, input) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 28 })
  if (r.status) throw new Error(`${args.join(' ')}\n${r.stderr}`)
  return r.stdout
}
const takes = [1, 2].map((n) => {
  const raw = ffmpeg(['-i', `${HOME}patrol-siren-${n}.mp3`, '-ac', '1', '-ar', `${RATE}`, '-f', 'f32le', '-'])
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length))
})
/** How alike two are, from there on, -1 to 1. */
function alike(x, a, y, b) {
  let [ab, aa, bb] = [0, 0, 0]
  for (let i = 0; i < LAP; i++) (ab += x[a + i] * y[b + i]), (aa += x[a + i] ** 2), (bb += y[b + i] ** 2)
  return ab / Math.sqrt(aa * bb || 1)
}
// (Each begins where it is most like what the one before goes on to; the first after the last.)
const all = PIECES.map(([take, from, to]) => ({ x: takes[take - 1], from: Math.round(from * RATE), to: Math.round(to * RATE) }))
const seams = all.map((p, i) => {
  const was = all.at(i - 1)
  let [at, best] = [p.from, -Infinity]
  for (let d = -SEEK; d <= SEEK; d++) {
    const is = alike(was.x, was.to, p.x, p.from + d)
    if (is > best) [at, best] = [p.from + d, is]
  }
  p.from = at
  return best
})
const round = Float32Array.from(all.flatMap((p, i) => {
  const was = all.at(i - 1)
  return Array.from({ length: p.to - p.from }, (_, j) => {
    if (j >= LAP) return p.x[p.from + j]
    const t = ((j + 0.5) / LAP) * (Math.PI / 2)
    const [out, come] = [Math.cos(t), Math.sin(t)]
    return (was.x[was.to + j] * out + p.x[p.from + j] * come) / Math.sqrt(1 + 2 * Math.max(0, seams[i]) * out * come)
  })
}))
const n = round.length
// (It is played from twice `SPARE` on: the first wail's beginning.)
const out = Float32Array.from({ length: n + SPARE * 2 }, (_, i) => round[(i - SPARE * 2 + n * 2) % n])
const rms = Math.sqrt(round.reduce((s, v) => s + v * v, 0) / n)
console.log(`${(n / RATE).toFixed(3)} s, level ${rms.toFixed(3)}, at the most ${round.reduce((m, v) => Math.max(m, Math.abs(v)), 0).toFixed(2)}, seams ${seams.map((s) => s.toFixed(2)).join(' ')}`)
ffmpeg(['-f', 'f32le', '-ar', `${RATE}`, '-ac', '1', '-i', '-', '-map_metadata', '-1', '-b:a', '128k', `${HOME}patrol-siren-loop.mp3`], Buffer.from(out.buffer))
