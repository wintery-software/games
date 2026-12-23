#!/usr/bin/env node
// A driven car in Weat, cut from free recordings of real ones into public/sounds/weat: engine-start.mp3 and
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

import { spawnSync } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const [from, all] = process.argv.slice(2)
if (!from) throw new Error('node scripts/weat-engine-sounds.mjs <folder of recordings> [<folder for every option>]')
const OUT = new URL('../public/sounds/weat/', import.meta.url).pathname
const RATE = 44100
/** What goes round has so much over at each end (s), as decoders add their own. */
const SPARE_S = 0.5
/** As loud to an ear (its loudest 50 ms, what is low counting little). */
const LOUD = 0.12
const PEAK_MAX = 0.9

const EXHAUST = '433584.mp3'
const INSIDE = 'Starting_a_car_and_driving.ogg'
const DEEP = 'highpass=f=42,bass=g=-16:f=170,lowpass=f=3200,lowpass=f=3200'
const SOFT = 'highpass=f=60,lowpass=f=1500,lowpass=f=1500'

const CHOSEN = { 'engine-start': 1, 'engine-idle': 1, 'engine-run': 1, 'engine-stop': 1, 'tyre-burst': 1 }
/** `at`: from and to (s); `lapS`: what goes round, its end laid over its start for so long; `hz`: turned evenly at so many, found between `from` and `to` (its firing, as engine.ts has it); parts of a burst: [file, from, to, how fast, how loud, how late (s), filter, how soon it fades (s)]. */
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
    { parts: [['cannon.ogg', 0, 0.5, 1.7, 1, 0, 'lowpass=f=2200', 0.3], ['impact_punch_heavy_000.ogg', 0, 0.3, 0.9, 0.7, 0, 'lowpass=f=2600', 0.2], ['Can_of_compressed_air.ogg', 1.4, 2.2, 0.75, 0.8, 0.03, 'lowpass=f=2600,lowpass=f=3200', 1.3]] },
    { parts: [['impact_soft_heavy_000.ogg', 0, 0.3, 0.9, 1, 0, 'lowpass=f=2600', 0.2], ['cannon.ogg', 0, 0.4, 2.2, 0.7, 0, 'lowpass=f=2600', 0.2], ['Air_duster.ogg', 13, 15.4, 0.7, 0.45, 0.04, 'lowpass=f=1500,lowpass=f=2000', 3]] },
    { parts: [['cannon.ogg', 0, 0.5, 1.4, 1, 0, 'lowpass=f=1500', 0.35], ['Can_of_compressed_air.ogg', 0.25, 0.85, 0.7, 0.7, 0.02, 'lowpass=f=2000,lowpass=f=2600', 0.6]] },
  ],
}

function ffmpeg(args, input) {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-y', ...args], { input, maxBuffer: 1 << 30 })
  if (r.status) throw new Error(`${args.join(' ')}\n${r.stderr}`)
  return r.stdout
}
const floats = (b) => new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + (b.length & ~3)))
const PIPE = ['-f', 'f32le', '-ar', String(RATE), '-ac', '1']
const read = (file, [a, b], filter) => floats(ffmpeg(['-ss', String(a), '-t', String(b - a), '-i', join(from, file), '-af', `aresample=${RATE},${filter}`, '-ac', '1', '-f', 'f32le', '-']))
const through = (a, filter) => floats(ffmpeg([...PIPE, '-i', '-', '-af', filter, '-f', 'f32le', '-'], Buffer.from(a.buffer, a.byteOffset, a.byteLength)))
const rms = (a, i, j) => {
  let s = 0
  for (let k = i; k < j; k++) s += a[k] ** 2
  return Math.sqrt(s / Math.max(1, j - i))
}
function loudest(a) {
  const heard = through(a, 'highpass=f=350:p=1')
  const w = Math.round(RATE * 0.05)
  let most = 0
  for (let i = 0; i + w <= heard.length; i += w >> 2) most = Math.max(most, rms(heard, i, i + w))
  return most
}
const at = (a, x) => {
  const i = Math.floor(x)
  return i + 1 < a.length ? a[i] + (a[i + 1] - a[i]) * (x - i) : 0
}

/** Turned evenly: how fast it turns is followed (how far the sound is from itself again), and it is played so much slower or faster. */
function steady(a, { hz, from: least, to: most }) {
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
function even(a) {
  const w = Math.round(RATE * 0.15)
  const step = w >> 2
  const all = rms(a, 0, a.length)
  const by = Array.from({ length: Math.ceil(a.length / step) + 1 }, (_, i) => Math.min(3, all / (rms(a, Math.max(0, i * step - w), Math.min(a.length, i * step + w)) || 1)))
  return a.map((v, i) => v * at(by, i / step))
}
/** Its end laid over its start, where the two waves fit best; and a little of it over at each end. */
function round(a, lapS) {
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
function burst(parts) {
  const made = parts.map(([file, a, b, rate, gain, lateS, filter, fadeS]) => {
    const x = read(file, [a, b], `highpass=f=50,asetrate=${Math.round(RATE * rate)},aresample=${RATE},${filter}`)
    const top = loudest(x)
    return { late: Math.round(lateS * RATE), x: x.map((v, i) => (v / top) * gain * Math.max(0, 1 - i / (fadeS * RATE)) ** 2 * Math.min(1, i / (lateS * RATE + 40))) }
  })
  const out = new Float32Array(Math.max(...made.map(({ late, x }) => late + x.length)))
  for (const { late, x } of made) x.forEach((v, i) => (out[late + i] += v))
  return out
}

function made(o) {
  if (o.parts) return burst(o.parts)
  let a = read(o.of, o.at, o.filter)
  if (o.hz) a = steady(a, o)
  if (o.isEven) a = even(a)
  if (o.lapS) return round(a, o.lapS)
  const n = a.length
  return a.map((v, i) => v * Math.min(1, i / (o.inS * RATE)) * Math.min(1, (n - 1 - i) / (o.outS * RATE)) ** 1.5)
}
if (all) mkdirSync(all, { recursive: true })
for (const [name, options] of Object.entries(OPTIONS))
  options.forEach((o, i) => {
    const isChosen = CHOSEN[name] === i + 1
    if (!isChosen && !all) return
    console.log(name, i + 1)
    let a = made(o)
    const peak = a.reduce((m, v) => Math.max(m, Math.abs(v)), 0)
    const by = Math.min(LOUD / loudest(a), PEAK_MAX / peak)
    console.log('   peak', (peak * by).toFixed(2), 'loud', (loudest(a) * by).toFixed(3), `${(a.length / RATE).toFixed(2)} s`)
    a = a.map((v) => v * by)
    const save = (path) => ffmpeg([...PIPE, '-i', '-', '-map_metadata', '-1', '-codec:a', 'libmp3lame', '-b:a', '96k', path], Buffer.from(a.buffer, a.byteOffset, a.byteLength))
    if (isChosen) save(join(OUT, `${name}.mp3`))
    if (all) save(join(all, `${name}-${i + 1}.mp3`))
  })
