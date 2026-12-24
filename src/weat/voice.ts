// The voice that leads a driver (navigation.ts): phrases recorded once (scripts/weat_navigation_voice.py, which says
// whose voice it is), put together as they are needed. One thing is said at a time and always to its end; what comes
// meanwhile waits, only the newest of it, and is not said at all once it is late.

import { audio } from '@/components/audio'
import { bytes } from '@/layouts/files'
import type { Word } from './navigation'
import { aside } from './sound'
import CUTS from './voice.json'

const FILE = '/assets/voice/navigation.mp3'
let recorded: Promise<AudioBuffer> | null = null
function decoded(c: AudioContext) {
  recorded ??= bytes(FILE).then((b) => c.decodeAudioData(b))
  return recorded.catch(() => (recorded = null))
}
const GAIN = 1
/** Between two phrases of one thing said, and between two things (s). */
const COMMA_S = 0.06
const STOP_S = 0.35
/** What has waited so long is late (ms). */
const LATE_MS = 4000
/** That a way is being worked out is not said again so soon (ms). */
const AGAIN_MS = 12_000

type Cuts = Record<string, number[]>
/** Where the phrases of it lie in the recording: [from, how long] (s). A street that is not recorded is left out. */
export const cutsOf = (words: readonly Word[], cuts: Cuts = CUTS as Cuts) => words.map((w) => cuts[typeof w === 'string' ? w : `onto ${w.onto}`]).filter((c) => !!c)

let waiting: { words: Word[]; at: number } | null = null
/** By the context's clock: until when what is said now goes on. */
let until = 0
let timer = 0
let plannedAt = -Infinity

/** (None: what waits is not said.) */
export function say(words: Word[]) {
  const now = performance.now()
  if (!words.length) return void (waiting = null)
  if (words[0] === 'planning') {
    if (now - plannedAt < AGAIN_MS) return
    plannedAt = now
  }
  waiting = { words, at: now }
  void goOn()
}
/** Nothing more is said; what is being said ends as it would. */
export function hush() {
  waiting = null
  plannedAt = -Infinity
}
async function goOn() {
  clearTimeout(timer)
  const c = audio()
  if (!c || c.state !== 'running') return void (waiting = null)
  const buffer = await decoded(c)
  if (!waiting || !buffer) return
  const leftS = until - c.currentTime
  if (leftS > 0 && leftS < 30) return void (timer = window.setTimeout(() => void goOn(), leftS * 1000))
  const { words, at } = waiting
  waiting = null
  if (performance.now() - at > LATE_MS) return
  let when = c.currentTime + 0.02
  for (const [from, s] of cutsOf(words)) {
    const source = c.createBufferSource()
    source.buffer = buffer
    const gain = c.createGain()
    gain.gain.value = GAIN
    source.connect(gain).connect(aside(c))
    source.start(when, from, s)
    when += s + COMMA_S
  }
  until = when + STOP_S
}
