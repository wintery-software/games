// What goes on for as long as what makes it does: that which goes round, each louder and quieter as it is told (rain,
// the wind, tyres), and that which goes on from where it is, piece by piece, each following on the last (a robot's
// tracks), or round and round (its siren). All of it is told every frame, or as it changes; the sounds of a car are
// carSounds.ts's.

import type { Around, Rowing } from '../hear'
import { farOf, nearestOf, type Place } from '../mixer'
import { load, recordingOf } from '../recordings'
import { begin, deskNow, onSilence, paceNow, turnRate } from './desk'
import { nextCut } from './once'
import { earNow, LITTLE, Path, veilOf } from './path'
import { LOOPS, ROWS, type Looping } from './registry'

/** Under this it is not heard, and its recording not fetched for it. */
export const HEARD_MIN = 0.02
/** How soon what goes by turns faster or slower, and is louder or quieter (s). */
export const TURNS_S = 0.09

// ── What goes round ──

/** `silentAt`: since when it is not heard (by the context's clock). */
type Loop = { source: AudioBufferSourceNode; gain: GainNode; to: number; silentAt: number | null }
/** By what makes it. */
const loops = new Map<string, Loop>()
/** Not heard for so long, one is let go (s): what comes back sooner, as a tyre that skids again, goes on. */
const RESTS_S = 3
/** One that could not be fetched is asked for again only after so long (ms). */
const AGAIN_MS = 5000
const askedAt = new Map<string, number>()
/** Its recording, if it is there; asked for if not. */
export function loopRecording(c: AudioContext, file: string) {
  const is = recordingOf(file)
  if (is) return is
  const now = performance.now()
  if (now - (askedAt.get(file) ?? -Infinity) > AGAIN_MS) askedAt.set(file, now), void load(c, file).then((r) => r && askedAt.delete(file))
}
/** One of them as it is now: so loud, from 0 to 1, and so fast. It begins once its recording is there, if it is to be heard then, and at once as it is to be then. */
export function turnLoop(c: AudioContext, id: string, name: Looping, now: number, into: () => AudioNode, rate = 1) {
  const { file, gain: most, turnS } = LOOPS[name]
  const k = now < HEARD_MIN ? 0 : now
  let is = loops.get(id)
  if (!is && !k) return
  const recording = loopRecording(c, file)
  if (!is) {
    if (!recording) return
    const [{ buffer, s }] = recording.takes
    const source = c.createBufferSource()
    Object.assign(source, { buffer, loop: true })
    begin(source, rate)
    const gain = c.createGain()
    gain.gain.value = 0
    source.connect(gain).connect(into())
    // (Not always from its beginning: two cars side by side are two.)
    source.start(0, Math.random() * s)
    loops.set(id, (is = { source, gain, to: 0, silentAt: null }))
  }
  const to = most * (recording?.k ?? 1) * k ** 0.8
  if (Math.abs(to - is.to) > LITTLE * is.to) (is.to = to), is.gain.gain.setTargetAtTime(to, c.currentTime, turnS)
  turnRate(c, is.source, rate, TURNS_S)
  if (k) is.silentAt = null
  else if (c.currentTime - (is.silentAt ??= c.currentTime) > RESTS_S) endLoop(c, id, 0)
}
export function endLoop(c: AudioContext, id: string, goneS: number) {
  const is = loops.get(id)
  if (!is) return
  loops.delete(id)
  is.gain.gain.setTargetAtTime(0, c.currentTime, goneS)
  is.source.stop(c.currentTime + goneS * 6)
}

// ── Round the player ──

type AroundName = Exclude<keyof Around, 'from'>
/** Where what does not come from all round is heard from. */
const arounds = new Map<AroundName, Path>()
/** From one fire to the next it goes over evenly (s). */
const AROUND_MOVES_S = 0.25
/** What goes on round the player now. A recording is fetched the first time it is heard. */
export function setAround({ from, ...all }: Around) {
  const desk = deskNow()
  if (!desk) return
  const { c, strips } = desk
  for (const [name, k] of Object.entries(all) as [AroundName, number][]) {
    const at = from?.[name as keyof typeof from]
    const path = arounds.get(name)
    if (path && at) path.at = at
    turnLoop(c, name, name, k, () => {
      const { kind, isBright } = LOOPS[name]
      const out = strips[kind][isBright ? 'bright' : 'into']
      path?.end()
      arounds.delete(name)
      if (!at) return out
      const made = new Path(c, out, { at })
      arounds.set(name, made)
      return made.into
    })
  }
}
export const turnArounds = () => arounds.forEach((path) => path.turn(AROUND_MOVES_S))

// ── From where it is, piece by piece or round and round ──

/** One that goes on so now: what makes it, and where that is. */
export type RowHeard = { name: Rowing; who: string; at: Place }
/** `next`: when the next piece begins (by the context's clock; never, of what goes round); `pieces`: those that sound, or are still to. */
type Row = { path: Path; next: number; pieces: { source: AudioBufferSourceNode; at: number }[] }
const rows = new Map<string, Row>()
/** So many are heard at once, the nearest, beside those that have a number of their own (`most`). */
const ROWS_MOST = 6
/** What goes round begins so softly (s). */
const COMES_S = 0.02
/** A piece is given to the audio so long before its time (s): a picture that comes late does not hold it up. */
const AHEAD_S = 0.5
/** One that goes on no more is gone so soon (s). */
const GONE_S = 0.08
/** Whose turn it is to be looked for behind a wall: one a frame. */
let looked = 0

function endRow(c: AudioContext, id: string) {
  const is = rows.get(id)
  if (!is) return
  rows.delete(id)
  const now = c.currentTime
  is.path.fade(GONE_S)
  for (const { source, at } of is.pieces) at > now ? (source.stop(), source.disconnect()) : source.stop(now + GONE_S * 5)
}
/** What is still to follow was to come by another pace: all such are begun anew. (What goes round turns to it by itself.) */
export function breakRows() {
  for (const [id, { path, next }] of rows) if (next < Infinity) endRow(path.c, id)
}
/** All of them now, told every frame: one that is not among them breaks off, and what was to follow with it. */
export function setRows(all: readonly RowHeard[]) {
  const desk = deskNow()
  if (!desk) return
  const { c, strips } = desk
  const ear = earNow()
  const there = all.map((r) => ({ ...r, id: `${r.name} ${r.who}`, far: ear ? farOf(ear, r.at) : 0 })).filter((r) => r.far < ROWS[r.name].heard)
  const isOwn = ({ name }: RowHeard) => !!ROWS[name].most
  const nearest = (of: typeof there, most: number) => nearestOf(of, most, (r) => rows.has(r.id))
  const own = new Set(there.filter(isOwn).map((r) => r.name))
  const heard = [...nearest(there.filter((r) => !isOwn(r)), ROWS_MOST), ...[...own].flatMap((name) => nearest(there.filter((r) => r.name === name), ROWS[name].most!))]
  for (const id of rows.keys()) if (!heard.some((r) => r.id === id)) endRow(c, id)
  looked++
  for (const [i, { id, name, at }] of heard.entries()) {
    const { kind, file, gain, heard: most, everyS, isBright } = ROWS[name]
    const recording = loopRecording(c, file)
    if (!recording) continue
    let is = rows.get(id)
    if (!is) rows.set(id, (is = { path: new Path(c, strips[kind][isBright ? 'bright' : 'into'], { at, loud: gain * recording.k, heard: most, isFading: true, veil: veilOf(at), mayDull: true }), next: 0, pieces: [] }))
    if (i === looked % heard.length) is.path.veil = veilOf(at)
    is.path.at = at
    is.path.turn(TURNS_S)
    if (is.next > c.currentTime + AHEAD_S) continue
    // (Too late for its time, it begins now.)
    const from = Math.max(is.next, c.currentTime + 0.02)
    const source = c.createBufferSource()
    source.buffer = recording.takes[nextCut(id, recording.takes.length)].buffer
    begin(source, 1)
    if (!everyS) {
      const comes = c.createGain()
      comes.gain.setValueAtTime(0, from)
      comes.gain.linearRampToValueAtTime(1, from + COMES_S)
      source.loop = true
      source.connect(comes).connect(is.path.into)
      source.start(from)
      Object.assign(is, { next: Infinity, pieces: [{ source, at: from }] })
      continue
    }
    source.connect(is.path.into)
    source.start(from)
    is.pieces = [...is.pieces.filter((p) => p.at + everyS * 2 > c.currentTime), { source, at: from }]
    is.next = from + everyS / paceNow()
  }
}

export const goingOnNow = () => ({ loops: loops.size, rows: rows.size })
onSilence((c) => {
  if (c) {
    for (const id of [...loops.keys()]) endLoop(c, id, GONE_S)
    for (const id of [...rows.keys()]) endRow(c, id)
  }
  for (const all of [loops, arounds, rows]) all.clear()
})
