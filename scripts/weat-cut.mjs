// What the scripts that cut Weat's sounds share (weat-engine-sounds.mjs, weat-door-sounds.mjs): reading a recording,
// how loud it is to an ear, laying some over one another, and writing every option of a sound, or only the one chosen.

import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

export const RATE = 44100
const OUT = new URL('../public/sounds/weat/', import.meta.url).pathname
/** As loud to an ear (its loudest 50 ms, what is low counting little). */
const LOUD = 0.12
const PEAK_MAX = 0.9

function ffmpeg(args, input) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 30 })
  if (r.status) throw new Error(`${args.join(' ')}\n${r.stderr}`)
  return r.stdout
}
const floats = (b) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3)))
const bytes = (a) => Buffer.from(a.buffer, a.byteOffset, a.byteLength)
const PIPE = ['-f', 'f32le', '-ar', String(RATE), '-ac', '1']
/** A part of a recording, from and to (s), through a filter. */
export const read = (file, [a, b], filter) => floats(ffmpeg(['-ss', String(a), '-t', String(b - a), '-i', file, '-af', `aresample=${RATE},${filter}`, '-ac', '1', '-f', 'f32le', '-']))
export const through = (a, filter) => floats(ffmpeg([...PIPE, '-i', '-', '-af', filter, '-f', 'f32le', '-'], bytes(a)))
export const rms = (a, i, j) => {
  let s = 0
  for (let k = i; k < j; k++) s += a[k] ** 2
  return Math.sqrt(s / Math.max(1, j - i))
}
export function loudest(a) {
  const heard = through(a, 'highpass=f=350:p=1')
  const w = Math.round(RATE * 0.05)
  let most = 0
  for (let i = 0; i + w <= heard.length; i += w >> 2) most = Math.max(most, rms(heard, i, i + w))
  return most
}
/** It comes and goes, never cut off: so soon at its start and at its end (s). */
export const ends = (a, inS, outS, k = 1.5) => a.map((v, i) => v * Math.min(1, i / (inS * RATE)) * Math.min(1, (a.length - 1 - i) / (outS * RATE)) ** k)

/** Some laid over one another: `of`, its part `at` (from and to, s), how fast (`rate`), how loud against the others (`gain`), how late (s), its filter, and how it comes and goes (s; `outS`: all along, if none). */
export function layered(from, parts) {
  const made = parts.map(({ of, at, rate = 1, gain = 1, lateS = 0, filter, inS = 0.002, outS }) => {
    const x = read(join(from, of), at, `highpass=f=50,asetrate=${Math.round(RATE * rate)},aresample=${RATE},${filter}`)
    const by = gain / loudest(x)
    return { late: Math.round(lateS * RATE), x: ends(x, inS, outS ?? x.length / RATE, 2).map((v) => v * by) }
  })
  const out = new Float32Array(Math.max(...made.map(({ late, x }) => late + x.length)))
  for (const { late, x } of made) x.forEach((v, i) => (out[late + i] += v))
  return out
}

/** What goes round has so much over at each end (s), as decoders add their own. */
const SPARE_S = 0.5

const at = (a, x) => {
  const i = Math.floor(x)
  return i + 1 < a.length ? a[i] + (a[i + 1] - a[i]) * (x - i) : 0
}

/** Turned evenly: how fast it turns is followed (how far the sound is from itself again), and it is played so much slower or faster. */
export function steady(a, { hz, from: least, to: most }) {
  const low = through(a, 'lowpass=f=260,lowpass=f=260')
  const [hop, w] = [Math.round(RATE * 0.02), Math.round(RATE * 0.06)]
  const found = []
  for (let i = 0; i + 2 * w < low.length; i += hop) {
    let best = [-1, hz]
    for (let lag = Math.floor(RATE / most); lag <= RATE / least && i + w + lag < low.length; lag += 2) {
      let [c, e, f] = [0, 0, 0]
      for (let k = i; k < i + w; k += 4) (c += low[k] * low[k + lag]), (e += low[k] ** 2), (f += low[k + lag] ** 2)
      c /= Math.sqrt(e * f) || 1
      if (c > best[0] + 0.02) best = [c, RATE / lag]
    }
    found.push(best)
  }
  // (Of some in a row, the middle one: a slip in one is nothing.)
  const middle = found.map((_, i) => {
    const s = found.slice(Math.max(0, i - 3), i + 4).map((f) => f[1])
    return s.sort((x, y) => x - y)[s.length >> 1]
  })
  const smooth = middle.map((_, i) => {
    const s = middle.slice(Math.max(0, i - 2), i + 3)
    return s.reduce((x, y) => x + y) / s.length
  })
  console.log('   turns at', smooth.filter((_, i) => i % 10 === 0).map((f) => f.toFixed(0)).join(' '), 'sure', (found.reduce((s, f) => s + f[0], 0) / found.length).toFixed(2))
  const out = []
  for (let x = 0; x < a.length - 1; x += hz / smooth[Math.min(smooth.length - 1, Math.floor(x / hop))]) out.push(at(a, x))
  return Float32Array.from(out)
}
/** As loud all along. */
export function even(a) {
  const w = Math.round(RATE * 0.15)
  const step = w >> 2
  const all = rms(a, 0, a.length)
  const by = Array.from({ length: Math.ceil(a.length / step) + 1 }, (_, i) => Math.min(3, all / (rms(a, Math.max(0, i * step - w), Math.min(a.length, i * step + w)) || 1)))
  return a.map((v, i) => v * at(by, i / step))
}
/** Its end laid over its start, where the two waves fit best; and a little of it over at each end. */
export function round(a, lapS) {
  const lap = Math.round(lapS * RATE)
  const low = through(a, 'lowpass=f=300')
  let best = [-2, 0]
  for (let cut = 0; cut < RATE * 0.05; cut += 2) {
    const n = a.length - lap - cut
    let [c, e, f] = [0, 0, 0]
    for (let k = 0; k < lap; k += 8) (c += low[k] * low[n + k]), (e += low[k] ** 2), (f += low[n + k] ** 2)
    c /= Math.sqrt(e * f) || 1
    if (c > best[0]) best = [c, cut]
  }
  const n = a.length - lap - best[1]
  const fit = Math.max(0, best[0])
  const ring = Float32Array.from({ length: n }, (_, i) => {
    if (i >= lap) return a[i]
    const t = i / lap
    // (What fits adds up; what does not is laid over evenly loud.)
    return (a[i] * t + a[n + i] * (1 - t)) / Math.sqrt(t * t + (1 - t) ** 2 + 2 * fit * t * (1 - t))
  })
  console.log('   joined', best[0].toFixed(2), `goes round ${SPARE_S} to ${(SPARE_S + n / RATE).toFixed(3)}`)
  const spare = SPARE_S * RATE
  return Float32Array.from({ length: n + 2 * spare }, (_, i) => ring[(i - spare + 10 * n) % n])
}

/** Writes the chosen one of each sound's options into the game, all as loud; and, with a folder for them, every one there, numbered. */
export function writeOptions(options, chosen, make, all) {
  if (all) mkdirSync(all, { recursive: true })
  for (const [name, of] of Object.entries(options))
    of.forEach((o, i) => {
      const isChosen = chosen[name] === i + 1
      if (!isChosen && !all) return
      console.log(name, i + 1)
      const a = make(o)
      const peak = a.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
      const loud = loudest(a)
      const by = Math.min(LOUD / loud, PEAK_MAX / peak)
      console.log('   peak', (peak * by).toFixed(2), 'loud', (loud * by).toFixed(3), `${(a.length / RATE).toFixed(2)} s`)
      const save = (path) => ffmpeg([...PIPE, '-i', '-', '-map_metadata', '-1', '-codec:a', 'libmp3lame', '-b:a', '96k', path], bytes(a.map((v) => v * by)))
      if (isChosen) save(join(OUT, `${name}.mp3`))
      if (all) save(join(all, `${name}-${i + 1}.mp3`))
    })
}
