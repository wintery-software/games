// The files of Weat's sounds: all of them, by name, are in public/assets/sounds, and sounds.json there says of each what
// it is and how many takes there are of it. A file is replaced by another of the same name and nothing else: how long it
// is, how loud, where it goes round and how fast an engine in it turns is found in the file itself (take.ts).
// sound.ts plays them.

import { bytes } from '@/layouts/files'
import { boundsOf, hzOf, levelOf, roundOf } from './take'

const HOME = '/assets/sounds/'
/** What sounds.json has of one that the page goes by. `variants`: how many takes, if more than one; `seconds`: how long; `level`: how loud what stands there was when its place in the world was given (sound.ts): another is played as loud; `whole`: it goes round just as it is, from its first sample to its last, and is so long (s); `hz`: of an engine, how often it fires. */
export type Entry = { variants?: number; seconds: number; level: number; loop?: boolean; whole?: number; hz?: number }
export type List = { sounds: Record<string, Entry> }
/** The files of one, by the list. */
export const filesOf = (id: string, { variants = 1 }: Pick<Entry, 'variants'>) => (variants > 1 ? Array.from({ length: variants }, (_, i) => `${id}-${i + 1}.mp3`) : [`${id}.mp3`])

/** One decoded: its takes, each from where it is heard (s); how much louder to play it than what was there; how long the longest is (s); and how often an engine fires in it. */
export type Recording = { takes: { buffer: AudioBuffer; from: number; s: number }[]; k: number; s: number; hz?: number }

const kept = new Map<string, Recording>()
const asked = new Map<string, Promise<Recording | null>>()
/** What is ready of it now. */
export const recordingOf = (id: string) => kept.get(id)
/** How long one is heard (s); none, while it is not there. */
export const secondsOf = (id: string) => kept.get(id)?.s ?? 0

let list: Promise<List> | null = null
const listed = () => {
  list ??= bytes(`${HOME}sounds.json`).then((b) => JSON.parse(new TextDecoder().decode(b)) as List)
  list.catch(() => (list = null))
  return list
}

/** So many are fetched at once: what the world itself needs goes on beside them. */
const AT_ONCE = 6
let going = 0
const waiting: (() => void)[] = []
async function fetched(file: string) {
  if (going >= AT_ONCE) await new Promise<void>((go) => waiting.push(go))
  else going++
  try {
    return await bytes(HOME + file)
  } finally {
    const next = waiting.shift()
    if (next) next()
    else going--
  }
}

/** Louder or quieter than what was there by less than this is as loud. */
const SAME_K = 0.08
/** And by no more than so much, either way. */
const MOST_K = 8

/** All of its channels as one. */
function mono(b: AudioBuffer) {
  if (b.numberOfChannels === 1) return b.getChannelData(0)
  const out = new Float32Array(b.length)
  for (let c = 0; c < b.numberOfChannels; c++) b.getChannelData(c).forEach((v, i) => (out[i] += v / b.numberOfChannels))
  return out
}
function made(c: AudioContext, entry: Entry, decoded: AudioBuffer[]): Recording | null {
  const levels: number[] = []
  let hz = entry.hz
  const takes = decoded.flatMap((buffer) => {
    const { sampleRate: rate } = buffer
    const all = mono(buffer)
    const [from, to] = boundsOf(all, rate)
    if (to - from < 2) return []
    if (!entry.loop) return levels.push(levelOf(all.subarray(from, to), rate)), [{ buffer, from: from / rate, s: (to - from) / rate }]
    const loop = roundOf(all, rate, entry.whole)
    levels.push(levelOf(loop, rate, true))
    if (entry.hz) hz = hzOf(loop, rate, entry.hz) ?? entry.hz
    const round = c.createBuffer(1, loop.length, rate)
    round.copyToChannel(loop as Float32Array<ArrayBuffer>, 0)
    return [{ buffer: round, from: 0, s: loop.length / rate }]
  })
  if (!takes.length) return null
  const k = entry.level / (levels.reduce((s, v) => s + v, 0) / levels.length)
  return { takes, k: Math.abs(k - 1) < SAME_K ? 1 : Math.min(MOST_K, Math.max(1 / MOST_K, k)), s: Math.max(...takes.map((t) => t.s)), hz }
}

/** One of them, once it is there; null: it is not. Asked for once. */
export function load(c: AudioContext, id: string) {
  let is = asked.get(id)
  if (!is) {
    is = listed()
      .then(async ({ sounds }) => {
        const entry = sounds[id]
        if (!entry) return null
        // (Of its takes, those that are there.)
        const all = await Promise.all(filesOf(id, entry).map((f) => fetched(f).then((b) => c.decodeAudioData(b)).catch(() => null)))
        const recording = made(c, entry, all.filter((b) => !!b))
        if (recording) kept.set(id, recording)
        return recording
      })
      .catch(() => null)
      .then((r) => (r || asked.delete(id), r))
    asked.set(id, is)
  }
  return is
}
/** Fetches them, that they are at hand once there is sound to play. */
export const fetchAll = (ids: Iterable<string>) =>
  void listed()
    .then(({ sounds }) => {
      for (const id of new Set(ids)) if (sounds[id]) for (const file of filesOf(id, sounds[id])) void fetched(file).catch(() => {})
    })
    .catch(() => {})
