// What people mutter (mutter.ts has the syllables of it): each says one thing at a time, from where they are.

import { bagOf, lastsOf, mutterOf, type Mood, type Syllable, type Voice } from '../mutter'
import { farOf, nearness, type Place } from '../mixer'
import { recordingOf, type Recording } from '../recordings'
import type { RoomZoneId } from '../rooms'
import { deskNow, onSilence, paceNow } from './desk'
import { earNow, Path } from './path'
import { MUTTER } from './registry'
import { zoneOut } from './zones'

/** A syllable begins and ends so softly (s): short, so as not to swallow its consonants. */
const IN_S = 0.003
const OUT_S = 0.01
/** Between what one of them has just said and the next (s). */
const REST_S = 0.12
let bag: { n: number; draw: () => number } | null = null
/** What each says now, by who they are: in what tone, its syllables that are yet to end, each when (by the context's clock), and how long all of it goes on. */
const muttering = new Map<string, { c: AudioContext; mood: Mood; until: number; path: Path; syllables: { source: AudioBufferSourceNode; at: number; until: number }[] }>()
onSilence((c) => (c ? hushMutter() : muttering.clear()))

export type Muttered = { voice: Voice; mood: Mood; n: number; at: Place; isToMe: boolean; zone: RoomZoneId | null }

/** One syllable into `out`, from `at` on, its source for whoever would stop it. */
export function playSyllable(c: BaseAudioContext, { buffer, from: first }: Recording['takes'][number], { s, from, to, k }: Syllable, at: number, out: AudioNode, slow = 1) {
  const [source, gain] = [c.createBufferSource(), c.createGain()]
  source.buffer = buffer
  source.playbackRate.setValueAtTime(from * slow, at)
  source.playbackRate.linearRampToValueAtTime(to * slow, at + s)
  gain.gain.setValueAtTime(0, at)
  gain.gain.linearRampToValueAtTime(k, at + IN_S)
  gain.gain.setValueAtTime(k, at + s - OUT_S)
  gain.gain.linearRampToValueAtTime(0, at + s)
  source.connect(gain).connect(out)
  source.start(at, first)
  source.stop(at + s)
  return source
}

/** Someone says something: who, in what tone, so many syllables of it, from `at`; `isToMe`: to the player. (The same again while they still say it is not said twice; anything else comes once they have broken off.) */
export function mutter(who: string, { voice, mood, n, at: there, isToMe, zone }: Muttered) {
  const desk = deskNow()
  const ear = earNow()
  const far = ear ? farOf(ear, there) : 0
  const recording = recordingOf(MUTTER.file)
  if (!desk || !recording || (far > MUTTER.heard && !isToMe)) return
  const { c } = desk
  const was = muttering.get(who)
  const isSaying = was?.c === c && was.until > c.currentTime
  if (isSaying && was.mood === mood) return
  if (isSaying) hushMutter(who)
  const from = Math.max(c.currentTime + 0.02, isSaying ? was.until + REST_S : 0)
  const { takes } = recording
  if (bag?.n !== takes.length) bag = { n: takes.length, draw: bagOf(takes.length, Math.random) }
  const said = mutterOf(voice, mood, n, bag.draw, Math.random, (cut) => takes[cut].s)
  const loud = recording.k * (isToMe ? MUTTER.gain.to : MUTTER.gain.by) * nearness(isToMe ? Math.min(far, MUTTER.across) : far, MUTTER.heard)
  const path = new Path(c, zoneOut(desk, zone, MUTTER.kind) ?? desk.strips[MUTTER.kind].into, { at: there, loud })
  muttering.set(who, {
    c,
    mood,
    until: from + lastsOf(said),
    path,
    syllables: said.map((one) => {
      const at = from + one.at
      const source = playSyllable(c, takes[one.cut], one, at, path.into, paceNow())
      return { source, at, until: at + one.s }
    }),
  })
}
/** Whoever it is says no more: the syllable they are at is still heard to its end. (None: all of them.) */
export function hushMutter(who?: string) {
  for (const [id, is] of muttering) {
    if (who !== undefined && id !== who) continue
    const now = is.c.currentTime
    const going = is.syllables.filter((one) => one.at <= now)
    for (const one of is.syllables) if (one.at > now) one.source.disconnect()
    Object.assign(is, { syllables: going, until: Math.min(is.until, Math.max(now, going.at(-1)?.until ?? now)) })
    if (is.until <= now) muttering.delete(id)
  }
}
/** Told every frame. */
export function turnMutter() {
  for (const [who, m] of muttering) m.until > m.c.currentTime ? m.path.turn() : (muttering.delete(who), m.path.end())
}
