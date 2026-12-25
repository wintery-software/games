// anycube's sounds, through the site's one audio context and a limiter: a recording for each thing that happens
// (public/sounds/anycube), all of one set, dry and close, several takes of what is heard again and again. The player
// chose each of them by ear: the levels here are all that is set in code.

import { audio, onAudio } from '@/components/audio'
import { bytes } from '@/layouts/files'
import type { Sound } from './stage'

export type { Sound }

let enabled = true

/** The player's setting (GameBase's menu). */
export function setSound(on: boolean) {
  enabled = on
}

/** Each sound's takes, and how much it is turned up or down by. */
const TAKES: Record<Sound, { takes: number; gain: number }> = {
  slide: { takes: 3, gain: 0.24 },
  impact: { takes: 4, gain: 0.69 },
  land: { takes: 4, gain: 0.68 },
  fall: { takes: 2, gain: 1.31 },
  burn: { takes: 2, gain: 1.22 },
  smash: { takes: 3, gain: 0.68 },
  crack: { takes: 3, gain: 1.44 },
  quake: { takes: 2, gain: 1.28 },
  rise: { takes: 2, gain: 0.75 },
  brake: { takes: 2, gain: 0.32 },
  arrow: { takes: 2, gain: 0.76 },
  switch: { takes: 2, gain: 1.33 },
  spring: { takes: 3, gain: 0.99 },
  portal: { takes: 2, gain: 1.07 },
  seen: { takes: 2, gain: 1.19 },
  turn: { takes: 1, gain: 0.75 },
  appear: { takes: 1, gain: 0.92 },
  win: { takes: 1, gain: 1.94 },
  // (Many over one another, under the black hole's own.)
  tear: { takes: 4, gain: 1.46 },
  emerge: { takes: 1, gain: 1.55 },
}

/** What is heard again and again: played a little faster or slower each time (by at most this much), never quite the same. */
const VARIED: Partial<Record<Sound, number>> = { slide: 0.03, impact: 0.03, land: 0.03, turn: 0.06, tear: 0.06 }

/** When in its recording the black hole has swallowed all (s): it falls together with the picture going black. */
const WIN_BLACK_S = 2.65

/** Two columns torn closer together than this are heard as one (s): a board torn up all at once is not a hundred sounds. */
const TEAR_APART_S = 0.045

/** The limiter all go through, in the context they play in. */
let desk: { c: AudioContext; into: AudioNode } | null = null

function deskFor(c: AudioContext) {
  if (desk?.c === c) return desk.into
  const limiter = c.createDynamicsCompressor()
  limiter.threshold.value = -10
  limiter.knee.value = 6
  limiter.ratio.value = 12
  limiter.attack.value = 0.002
  limiter.release.value = 0.2
  const master = c.createGain()
  master.gain.value = 0.9
  limiter.connect(master).connect(c.destination)
  desk = { c, into: limiter }
  return limiter
}

/** The recordings decoded, by their files' names: they belong to no context, and are kept. */
const buffers = new Map<string, AudioBuffer>()
const asked = new Set<string>()

const fileOf = (kind: Sound, take: number) => (TAKES[kind].takes === 1 ? kind : `${kind}-${take + 1}`)

function load(c: AudioContext) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  for (const kind of Object.keys(TAKES) as Sound[])
    for (let take = 0; take < TAKES[kind].takes; take++) {
      const file = fileOf(kind, take)
      if (asked.has(file)) continue
      asked.add(file)
      // (A new address: a phone's kept copy of an older recording is never played.)
      bytes(`${base}/sounds/anycube/${file}.mp3?v=3`)
        .then((b) => c.decodeAudioData(b))
        .then((b) => buffers.set(file, b))
        // (Asked for again at the next sound.)
        .catch(() => asked.delete(file))
    }
}

/** Has the recordings ready from the first gesture on, while a board is there to play on; returns what ends that. */
export const prepareSounds = () => onAudio(load)

/** The take each sound last played: never the same twice running. */
const lastTake = new Map<Sound, number>()

function nextTake(kind: Sound) {
  const n = TAKES[kind].takes
  const last = lastTake.get(kind)
  const take = last === undefined ? Math.floor(Math.random() * n) : n === 1 ? 0 : (last + 1 + Math.floor(Math.random() * (n - 1))) % n
  lastTake.set(kind, take)
  return take
}

/** When a column last tore (s, the context's clock). */
let toreAt = -1
let toreIn: AudioContext | null = null

/** Plays `kind` (`k`: how hard, 0–1, where it varies; for 'win' and 'emerge', how long the picture takes, s). */
export function playSound(kind: Sound, k = 1) {
  const c = audio()
  if (!enabled || !c || c.state !== 'running') return
  load(c)
  const at = c.currentTime + 0.005
  if (kind === 'tear') {
    // (A new context's clock starts again from 0.)
    if (toreIn === c && at - toreAt < TEAR_APART_S) return
    toreIn = c
    toreAt = at
  }
  const buffer = buffers.get(fileOf(kind, nextTake(kind)))
  if (!buffer) return
  const src = c.createBufferSource()
  src.buffer = buffer
  const by = VARIED[kind] ?? 0
  src.playbackRate.value = kind === 'win' ? WIN_BLACK_S / k : 1 - by + Math.random() * by * 2
  const gain = c.createGain()
  // (A soft knock or landing clearly softer than a hard one.)
  gain.gain.value = TAKES[kind].gain * (kind === 'impact' || kind === 'land' ? 0.15 + k * 0.95 : 1)
  src.connect(gain)
  if (kind === 'tear') {
    // Somewhere on the board.
    const pan = c.createStereoPanner()
    pan.pan.value = Math.random() * 1.6 - 0.8
    gain.connect(pan).connect(deskFor(c))
  } else gain.connect(deskFor(c))
  src.start(at)
}
