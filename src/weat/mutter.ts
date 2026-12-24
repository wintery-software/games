// How those who may be talked to in the rooms sound as they say something (the user, 2026-12-24: as in Minecraft): no
// words, a muttering, as long as what is said. Each has a voice of their own, always the same, and says each thing in
// its tone. Which syllables, when, how high and how loud is worked out here; sound.ts plays them. Each is a file
// of its own (public/assets/sounds/npc); how their kind is spoken is in mutter.json.

import { idHash } from './model'
import KIND from './mutter.json'

/** In what tone something is said: to who comes; asking something of them; turning them away; once something is settled; and to themselves. */
export type Mood = 'greets' | 'asks' | 'refuses' | 'thanks' | 'grumbles'
/** `high`: how high, to a man's of 1; `pace`: how fast; `lilt`: how far it goes up and down. */
export type Voice = { high: number; pace: number; lilt: number }
/** One syllable: which of the recording's; when, and for how long (s); how fast it is played as it begins and ends; and how loud (0 to 1). */
export type Syllable = { cut: number; at: number; s: number; from: number; to: number; k: number }

const WAY = KIND.way
export const MUTTER = { file: 'npc/npc-talk-chirp' }

/** Those who always serve at one place, by it: a woman of some age, an old man, a young man. */
const VOICES: Record<string, Voice> = {
  aid: { high: 1.46, pace: 1.04, lilt: 1 },
  'aid-downtown': { high: 0.86, pace: 0.88, lilt: 0.8 },
  'costco-gas': { high: 1.08, pace: 1.1, lilt: 1.15 },
  // (The alliance's engineers: alliance.ts.)
  power: { high: 0.92, pace: 0.96, lilt: 0.9 },
  comms: { high: 1.52, pace: 1.12, lilt: 1.1 },
  network: { high: 1, pace: 1.14, lilt: 1.12 },
  training: { high: 1.14, pace: 1.06, lilt: 0.95 },
}
/** Of anyone else a man's voice is somewhere in here, and a woman's. */
const MAN = [0.84, 1.14] as const
const WOMAN = [1.36, 1.62] as const
/** The voice of whoever that is, by their id. */
export function voiceOf(id: string, isWoman = false): Voice {
  if (VOICES[id]) return VOICES[id]
  const h = Math.imul(idHash(id) ^ (idHash(id) >>> 13), 0x5bd1e995) >>> 0
  const share = (from: number) => ((h >>> from) % 64) / 63
  const [low, high] = isWoman ? WOMAN : MAN
  return { high: low + (high - low) * share(0), pace: 0.9 + share(6) * 0.24, lilt: 0.8 + share(12) * 0.4 }
}

/** Whether that is a woman's voice. */
export const isWomans = ({ high }: Voice) => high >= WOMAN[0]

/** What is said with no text to go by is so many syllables long, by its tone; and nothing is shorter or longer than so many. */
const LENGTH: Record<Mood, number> = { greets: 4, asks: 6, refuses: 3, thanks: 4, grumbles: 6 }
const LEAST = 2
const MOST = 11
/** A Chinese character, a kana or a hangul is a syllable; of the letters of others so many are. */
const WIDE = /[぀-ヿ㐀-鿿가-힯]/g
const LETTERS = 2.8
export function syllablesIn(text: string) {
  const wide = text.match(WIDE)?.length ?? 0
  const letters = text.replace(WIDE, '').match(/[\p{L}\p{N}]/gu)?.length ?? 0
  return wide + letters / LETTERS
}
/** So many of what is written are muttered: it is over sooner than it would be read out. */
const SAID_SHARE = 0.8
export const lengthOf = (mood: Mood, text?: string) => Math.max(LEAST, Math.min(MOST, text ? Math.round(syllablesIn(text) * SAID_SHARE) : LENGTH[mood]))

/** How high each syllable is, `t` of the way through (0 to 1), and by how much it goes up or down in itself; how loud; and how fast all of it goes. */
type Tone = { high: (t: number, isLast: boolean) => number; glides: (t: number, isLast: boolean) => number; k: number; pace: number }
const TONES: Record<Mood, Tone> = {
  // Up a little, and down to rest.
  greets: { high: (t) => 1.04 + 0.1 * Math.sin(t * Math.PI) - 0.1 * t, glides: (_, isLast) => (isLast ? 0.88 : 1.03), k: 0.9, pace: 1 },
  // Even, and up at its end.
  asks: { high: (t, isLast) => (isLast ? 1.14 : 1.02 - 0.05 * t), glides: (_, isLast) => (isLast ? 1.22 : 1), k: 0.9, pace: 1 },
  // Low, slow and falling.
  refuses: { high: (t) => 0.92 - 0.12 * t, glides: () => 0.88, k: 1, pace: 0.86 },
  // High and light, down at the end.
  thanks: { high: (t) => 1.16 - 0.16 * t, glides: (t) => (t < 0.5 ? 1.08 : 0.92), k: 0.85, pace: 1.08 },
  // Low and flat, under the breath.
  grumbles: { high: (t) => 0.95 - 0.06 * t, glides: (_, isLast) => (isLast ? 0.86 : 0.97), k: 0.65, pace: 0.92 },
}
/** No two syllables are quite as high or as loud. */
const STRAY = { high: 0.04, k: 0.18 }
/** So many are said in a row, somewhere between, and then a short rest (s). */
const ROW = [4, 7] as const
const REST_S = [0.07, 0.13] as const

/** A bag of them all, in any order, drawn from until it is empty: none is heard twice in a row. */
export function bagOf(n: number, rnd: () => number) {
  let bag: number[] = []
  let last = -1
  return () => {
    if (!bag.length) {
      bag = Array.from({ length: n }, (_, i) => i)
      for (let i = n - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1))
        ;[bag[i], bag[j]] = [bag[j], bag[i]]
      }
      if (n > 1 && bag.at(-1) === last) bag.reverse()
    }
    return (last = bag.pop()!)
  }
}

/** Something said: so many syllables in that tone by that voice. `longOf`: how long each of the recorded ones is (s). */
export function mutterOf(voice: Voice, mood: Mood, n: number, draw: () => number, rnd: () => number, longOf: (cut: number) => number): Syllable[] {
  const tone = TONES[mood]
  const stray = (by: number) => 1 + (rnd() * 2 - 1) * by
  const between = ([least, most]: readonly number[]) => least + rnd() * (most - least)
  // (Slower or quicker is told by what is between them more than by them: each is a sound of its own, heard whole.)
  const pace = (voice.pace * tone.pace) ** 2
  let at = 0
  let left = Math.round(between(ROW))
  return Array.from({ length: n }, (_, i) => {
    const isLast = i === n - 1
    const t = n > 1 ? i / (n - 1) : 1
    const lilt = (v: number) => 1 + (v - 1) * voice.lilt
    const from = WAY.rate * voice.high ** WAY.spread * lilt(tone.high(t, isLast)) * stray(STRAY.high)
    const to = from * lilt(tone.glides(t, isLast))
    const cut = draw()
    const s = (longOf(cut) * 2) / (from + to)
    const one = { cut, at, s, from, to, k: tone.k * stray(STRAY.k) * (isLast ? 0.85 : 1) }
    at += s + between(WAY.gapS) / pace
    // (No rest before the last one alone.)
    if (!--left && n - i > 2) (at += between(REST_S) / pace), (left = Math.round(between(ROW)))
    return one
  })
}
export const lastsOf = (said: readonly Syllable[]) => (said.length ? said.at(-1)!.at + said.at(-1)!.s : 0)
