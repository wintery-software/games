// The world's sounds: recordings the other games already have, quieter the farther off they are.

import { audio, onAudio } from '@/components/audio'
import type { Sound } from './play'

/** Each sound's file, and how loud it is close by. */
const CLIPS: Record<Sound, { file: string; gain: number }> = {
  dig: { file: 'anycube/smash.mp3', gain: 0.16 },
  put: { file: 'anycube/land.mp3', gain: 0.3 },
  blast: { file: 'cards/bomb.mp3', gain: 0.75 },
  shot: { file: 'anycube/impact.mp3', gain: 0.45 },
}
/** How far each is heard (cells). */
const HEARD: Record<Sound, number> = { dig: 12, put: 12, blast: 45, shot: 28 }
/** The least time between two of the same (ms): a wall dug fast is not a hundred at once. */
const APART_MS = 70
/** Above this it is softened (Hz): no sharp highs. */
const SOFT_HZ = 4500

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
export const loadSounds = () => onAudio((c) => void load(c), () => {})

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
