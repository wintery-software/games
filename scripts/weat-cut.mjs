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
