// One sound, heard once. Each is told as it happens, or how long before it is heard (`inS`): the audio clock starts it to
// the very sample, however late a picture comes. Of more than can be heard at once, the one that is missed least gives
// way: how loud it comes to the ear, how much it matters, and how loud what is still to come of it is.

import type { Sound } from '../hear'
import { farOf, Lately, leastOf, nearness, sideOf, throughAir, type Place } from '../mixer'
import { load, recordingOf, type Recording } from '../recordings'
import type { RoomZoneId } from '../rooms'
import { REST_STEP_S } from '../take'
import { begin, clearPaceNow, deskNow, onSilence, paceNow, type Desk } from './desk'
import { earNow, Path, veilOf } from './path'
import { COMMON, STRAY, WAYS } from './registry'
import { isEchoing, ring, zoneOut } from './zones'

/** How one is told. `k` (0 to 1): as hard as it can be; `zone`: of the room they are in, where it is; `who`: whose it is, where that tells two of a kind apart; `of`: what makes it, that it goes along with; `inS`: only so soon; `cut`: which of its recordings (from 0), where that is not left to chance. */
export type How = { k?: number; zone?: RoomZoneId | null; who?: string; of?: Place; inS?: number; cut?: number }

// ── One after another ──

/** Each thing picked up is heard. Those of a heap picked up at once come one just after another: how far apart (ms), nearer once so many (ms) are still to come, so that a heap does not go on; and how loud, while the one before still sounds (ms), so that many are no louder than one. */
const PICKUPS = { apartMs: 60, nearMs: 45, longMs: 450, soundMs: 110, gain: 0.7 }
/** When the last thing picked up is heard (ms). */
let pickupAt = -Infinity
/** When a thing picked up `now` is heard, the last one at `last` (ms): it sets out for who has it just then, too (play.ts). */
export const nextPickup = (last: number, now: number) => Math.max(now, last + (last - now > PICKUPS.longMs ? PICKUPS.nearMs : PICKUPS.apartMs))
/** For a thing picked up now: how long until it is heard (ms), and how loud (0 to 1). */
export function pickupIn(now: number) {
  const at = nextPickup(pickupAt, now)
  const k = at - pickupAt < PICKUPS.soundMs ? PICKUPS.gain : 1
  pickupAt = at
  return { lateMs: at - now, k }
}

/** Which take of each was played last, by whose it was: the next is another. */
const cuts = new Map<string, number>()
/** (Of whoever is long gone it need not be known.) */
const CUTS_MOST = 1000
/** Any of `n` takes but the last one played of it; or the one that is `chosen`. */
export function nextCut(whose: string, n: number, chosen?: number) {
  const last = cuts.get(whose)
  const cut = chosen !== undefined ? chosen % n : n < 2 ? 0 : last === undefined ? Math.floor(Math.random() * n) : (last + 1 + Math.floor(Math.random() * (n - 1))) % n
  if (cuts.size > CUTS_MOST) cuts.clear()
  cuts.set(whose, cut)
  return cut
}

// ── Those heard now ──

/** `path`: none for one's own; `at`: when it begins (by the context's clock); `rest`: how loud what is still to come of it is, step by step (take.ts), at its `rate`. */
type Voice = { name: Sound; source: AudioBufferSourceNode; gain: GainNode; own: number; path: Path | null; matters: number; at: number; rate: number; rest?: Float32Array }
const voices = new Set<Voice>()
/** So many at once: a phone has less to spare. */
const VOICES_MOST = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 32 : 64
/** One that gives way is gone so soon (s). */
const GIVES_WAY_S = 0.02
/** One's own matters so many times as much as another's; and it is one's own nearer than this (m): heard in the middle, it goes along with who hears it. */
const OWN_MATTERS = 4
const OWN_R = 0.8
/** What is heard as far as this at the least may be behind a wall (m). */
const VEILS_FROM_R = 28
/** Under this it is nothing beside what else is heard, and no voice is given it. */
const NOTHING_K = 0.0004

/** How loud what is still to come of one is, of 1, so long after it began (s). */
export const restAt = (rest: Float32Array | undefined, s: number) => (!rest || s <= 0 ? 1 : (rest[Math.floor(s / REST_STEP_S)] ?? 0))
const weighed = (v: Voice, now: number) => ({ v, loud: (v.path?.k ?? v.own) * restAt(v.rest, (now - v.at) * v.rate), rank: v.matters })
export const turnVoices = () => voices.forEach((v) => v.path?.turn())
export const heardNow = () => ({ voices: voices.size, most: VOICES_MOST })

/** In a room that echoes, how much louder one is, and what of it rings on: a shot; all else, hardly. (As it was recorded, but for that.) */
const RINGS = { shot: { louder: 1.7, rings: 1.1 }, other: { louder: 1, rings: 0.12 }, none: { louder: 1, rings: 0 } }

// ── Those told ──

/** Why one told was not heard: out of earshot, no recording of it, one and the same as one just heard, too many, or too late. */
type Missed = 'far' | 'none' | 'same' | 'many' | 'late'
/** The last of those told, for the dev panel and the checks: when each was heard (ms). `side`: -1 (left) to 1. */
export type Told = { name: Sound; at: number; far: number; missed?: Missed; cut?: number; rate?: number; side?: number; k?: number }
export const told: Told[] = []
const TOLD_MOST = 200
function tell(one: Told) {
  told.push(one)
  if (told.length > TOLD_MOST) told.shift()
}
const lately = new Lately()

/** One that is to come later than this waits until then (s): how loud it is, and whether there is room for it, is told by how it is then. */
const AHEAD_S = 0.1
/** What is later than this is not heard any more (ms): the page stood still, or its recording was not there. */
const LATE_MS = 150
/** `dueAt`: when it is heard (ms). */
type Due = { name: Sound; at: Place | null; how: How; dueAt: number }
let coming: Due[] = []
onSilence((c) => {
  coming = []
  if (!c) return voices.clear()
  for (const v of voices) v.source.stop(c.currentTime + GIVES_WAY_S * 5)
})

/** All that is heard of these is broken off: gone so soon (s). */
export function breakOff(of: RegExp, s: number) {
  coming = coming.filter((d) => !of.test(d.name))
  for (const voice of voices) {
    if (!of.test(voice.name)) continue
    voices.delete(voice)
    const { gain, source } = voice
    const now = gain.context.currentTime
    gain.gain.setTargetAtTime(0, now, s / 3)
    source.stop(now + s * 2)
  }
}
/** Plays one that is heard from `at`; null: it is in the ear. */
export function playSound(name: Sound, at: Place | null, how: How = {}) {
  const desk = deskNow()
  if (!desk) return
  const due = { name, at, how, dueAt: performance.now() + (how.inS ?? 0) * 1000 }
  if ((how.inS ?? 0) > AHEAD_S) coming.push(due)
  else play(desk, due)
}
/** Told every frame: what is due by the next is given to the audio. */
export function playDue() {
  const desk = coming.length ? deskNow() : null
  if (!desk) return
  const now = performance.now()
  const isDue = (d: Due) => d.dueAt - now <= AHEAD_S * 1000
  const due = coming.filter(isDue)
  if (!due.length) return
  coming = coming.filter((d) => !isDue(d))
  for (const d of due) play(desk, d)
}

function play(desk: Desk, due: Due) {
  const { name, at, dueAt } = due
  const way = WAYS[name]
  const ear = earNow()
  const now = performance.now()
  const far = at && ear ? farOf(ear, at) : 0
  const missed = (why: Missed) => tell({ name, at: dueAt, far, missed: why })
  if (now - dueAt > LATE_MS) return missed('late')
  if (far > way.heard) return missed('far')
  const recording = recordingOf(way.file)
  if (recording) return start(desk, due, recording, far)
  // (Asked for now, it is still heard if it comes soon enough.)
  void load(desk.c, way.file).then((r) => {
    if (r && performance.now() - dueAt <= LATE_MS && deskNow() === desk) start(desk, due, r, far)
    else missed('none')
  })
}

function start(desk: Desk, { name, at, how: { k = 1, zone = null, who = '', of, cut: chosen }, dueAt }: Due, recording: Recording, far: number) {
  const { c, strips } = desk
  const way = WAYS[name]
  const ear = earNow()
  const now = performance.now()
  const missed = (why: Missed) => tell({ name, at: dueAt, far, missed: why })
  if (!way.isPickup && !lately.isNew(name, { x: 0, y: 0, z: 0, ...at, at: dueAt, who }, way.apartMs)) return missed('same')
  const { lateMs, k: many } = way.isPickup ? pickupIn(now) : { lateMs: 0, k: 1 }
  const isOwn = !at || far < OWN_R
  const strip = strips[way.kind]
  const inZone = way.isClear ? null : zoneOut(desk, zone, way.kind, way.isBright)
  const isEchoed = !!inZone && isEchoing(zone)
  const { louder, rings } = isEchoed ? name.startsWith('gun-') ? RINGS.shot : RINGS.other : RINGS.none
  const full = way.gain * recording.k * k * many
  const own = full * louder
  // (In a room its walls are told by its zones.)
  const veil = isOwn || zone || way.heard < VEILS_FROM_R ? 0 : veilOf(at)
  const matters = (way.rank ?? COMMON) * (isOwn ? OWN_MATTERS : 1)
  const loud = own * (isOwn ? 1 : nearness(far, way.heard) * throughAir(far / way.heard, veil).k)
  if (loud < NOTHING_K && !isEchoed) return missed('far')
  if (voices.size >= VOICES_MOST) {
    const least = leastOf([...voices].map((v) => weighed(v, c.currentTime)), { loud, rank: matters })
    if (!least) return missed('many')
    voices.delete(least.v)
    least.v.gain.gain.setTargetAtTime(0, c.currentTime, GIVES_WAY_S)
    least.v.source.stop(c.currentTime + GIVES_WAY_S * 5)
  }
  const cut = nextCut(`${name} ${who}`, recording.takes.length, chosen)
  const take = recording.takes[cut]
  const source = c.createBufferSource()
  source.buffer = take.buffer
  const rate = (way.rate ?? 1) * (1 + (Math.random() * 2 - 1) * (way.stray ?? STRAY))
  if (way.isClear) source.playbackRate.value = rate * clearPaceNow()
  else begin(source, rate)
  const out = way.isClear ? strip.clear : (inZone ?? strip[way.isBright ? 'bright' : 'into'])
  const path = isOwn ? null : new Path(c, out, { at: of ?? at, loud: own, heard: way.heard, isFading: true, veil })
  const gain = path?.into ?? c.createGain()
  if (!path) (gain.gain.value = own), gain.connect(out)
  source.connect(gain)
  if (isEchoed) ring(source, zone!, way.kind, full * rings, far / way.heard)
  const from = c.currentTime + Math.max(0, dueAt - now + lateMs) / 1000
  const voice: Voice = { name, source, gain, own, path, matters, at: from, rate: rate * paceNow(), rest: take.rest }
  voices.add(voice)
  source.addEventListener('ended', () => (voices.delete(voice), path ? path.end() : gain.disconnect()))
  source.start(from, take.from)
  tell({ name, at: Math.max(now, dueAt) + lateMs, far, cut, rate, side: isOwn || !ear ? 0 : sideOf(ear, at), k: loud })
}
