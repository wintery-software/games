// The world's sounds: recordings the other games already have, quieter the farther off they are; and the rain, a
// recording of its own (OpenGameArt, "Rain (loopable)" by Ylmir, CC0; 26 s of it, its end laid over its start, softened).

import { audio, onAudio } from '@/components/audio'
import type { Sound } from './play'

/** Each sound's file, and how loud it is close by. */
const CLIPS: Record<Sound, { file: string; gain: number }> = {
  dig: { file: 'anycube/smash.mp3', gain: 0.16 },
  put: { file: 'anycube/land.mp3', gain: 0.3 },
  blast: { file: 'cards/bomb.mp3', gain: 0.75 },
  shot: { file: 'anycube/impact.mp3', gain: 0.45 },
  hurt: { file: 'cards/minion-hit.mp3', gain: 0.75 },
  fall: { file: 'cards/minion-die.mp3', gain: 0.8 },
  thunder: { file: 'cards/vfx-lightning.mp3', gain: 0.6 },
}
/** How far each is heard (cells). */
const HEARD: Record<Sound, number> = { dig: 12, put: 12, blast: 45, shot: 28, thunder: 70, hurt: 20, fall: 26 }
/** The least time between two of the same (ms): a wall dug fast is not a hundred at once. */
const APART_MS = 70
/** Above this it is softened (Hz): no sharp highs. */
const SOFT_HZ = 4500

/** The rain: its file, how loud it is at its hardest, how long it takes to turn (s), and where in the file it goes round (s; there is a little over at each end, as decoders add their own). */
const RAIN = { file: 'weat/rain.mp3', gain: 0.32, turnS: 0.8, from: 0.5, to: 26.5 }

let loaded: { c: AudioContext; out: AudioNode; buffers: Map<Sound, AudioBuffer> } | null = null
const playedAt = new Map<Sound, number>()

function load(c: AudioContext) {
  if (loaded?.c === c) return loaded
  const soft = c.createBiquadFilter()
  soft.type = 'lowpass'
  soft.frequency.value = SOFT_HZ
  const even = c.createDynamicsCompressor()
  soft.connect(even).connect(c.destination)
  const made = (loaded = { c, out: soft as AudioNode, buffers: new Map<Sound, AudioBuffer>() })
  for (const [name, { file }] of Object.entries(CLIPS) as [Sound, { file: string }][])
    void fetch(`/sounds/${file}`)
      .then((r) => r.arrayBuffer())
      .then((b) => c.decodeAudioData(b))
      .then((b) => made.buffers.set(name, b))
      .catch(() => {})
  return made
}

/** Loads them once there is sound to play; returns what stops waiting for it. */
export const loadSounds = () => onAudio((c) => {
    load(c)
    setRain(rainNow)
  })

/** Plays one, `far` cells away. */
export function playSound(name: Sound, far: number) {
  const c = audio()
  if (!c || c.state !== 'running' || far > HEARD[name]) return
  const { buffers, out } = load(c)
  const buffer = buffers.get(name)
  const now = performance.now()
  if (!buffer || now - (playedAt.get(name) ?? 0) < APART_MS) return
  playedAt.set(name, now)
  const source = c.createBufferSource()
  source.buffer = buffer
  source.playbackRate.value = 0.94 + Math.random() * 0.12
  const gain = c.createGain()
  gain.gain.value = CLIPS[name].gain * (1 - far / HEARD[name]) ** 1.6
  source.connect(gain).connect(out)
  source.start()
}

let rain: { c: AudioContext; gain: GainNode | null } | null = null
let rainNow = 0
/** How hard it is heard to rain, 0 to 1; its recording is fetched the first time it does. */
export function setRain(k: number) {
  rainNow = k
  const c = audio()
  if (!c || (!k && rain?.c !== c)) return
  if (rain?.c !== c) {
    const mine: typeof rain = (rain = { c, gain: null })
    void fetch(`/sounds/${RAIN.file}`)
      .then((r) => r.arrayBuffer())
      .then((b) => c.decodeAudioData(b))
      .then((buffer) => {
        const source = c.createBufferSource()
        Object.assign(source, { buffer, loop: true, loopStart: RAIN.from, loopEnd: RAIN.to })
        mine.gain = c.createGain()
        mine.gain.gain.value = 0
        source.connect(mine.gain).connect(load(c).out)
        source.start()
        setRain(rainNow)
      })
      .catch(() => (rain = null))
  }
  rain!.gain?.gain.setTargetAtTime(RAIN.gain * k ** 0.7, c.currentTime, RAIN.turnS)
}
