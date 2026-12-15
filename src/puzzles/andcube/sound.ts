// andcube's sounds, made as they play (nothing to fetch): the cube setting off, knocking into a column,
// landing, falling away, and going into the exit. Soft and short, through the site's one audio context.

import { audio } from '@/components/audio'

let enabled = true

/** The player's setting (GameBase's menu). */
export function setSound(on: boolean) {
  enabled = on
}

export type Sound = 'slide' | 'stop' | 'land' | 'fall' | 'win'

/** A short burst of noise through a band-pass: the sound of a solid knock or a brush. */
function noise(c: AudioContext, at: number, ms: number, hz: number, q: number, gain: number, out: AudioNode) {
  const n = Math.ceil((c.sampleRate * ms) / 1000)
  const buf = c.createBuffer(1, n, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 3)
  const src = c.createBufferSource()
  src.buffer = buf
  const f = c.createBiquadFilter()
  f.type = 'bandpass'
  f.frequency.value = hz
  f.Q.value = q
  const g = c.createGain()
  g.gain.value = gain
  src.connect(f).connect(g).connect(out)
  src.start(at)
}

/** A plain tone that dies away: a knock's body, or a note of the win. */
function tone(c: AudioContext, at: number, hz: number, ms: number, gain: number, out: AudioNode, toHz = hz) {
  const o = c.createOscillator()
  o.type = 'sine'
  o.frequency.setValueAtTime(hz, at)
  o.frequency.exponentialRampToValueAtTime(toHz, at + ms / 1000)
  const g = c.createGain()
  g.gain.setValueAtTime(0.0001, at)
  g.gain.exponentialRampToValueAtTime(gain, at + 0.006)
  g.gain.exponentialRampToValueAtTime(0.0001, at + ms / 1000)
  o.connect(g).connect(out)
  o.start(at)
  o.stop(at + ms / 1000 + 0.02)
}

export function playSound(kind: Sound) {
  const c = audio()
  if (!enabled || !c || c.state !== 'running') return
  const at = c.currentTime + 0.005
  const out = c.destination
  switch (kind) {
    case 'slide':
      noise(c, at, 90, 2400, 0.8, 0.05, out)
      break
    case 'stop':
      tone(c, at, 190, 110, 0.35, out, 120)
      noise(c, at, 40, 1600, 1.2, 0.25, out)
      break
    case 'land':
      tone(c, at, 140, 140, 0.4, out, 80)
      noise(c, at, 50, 900, 1, 0.2, out)
      break
    case 'fall':
      tone(c, at, 520, 600, 0.12, out, 110)
      break
    case 'win':
      // Up a major triad, as a marimba would.
      ;[523.25, 659.25, 783.99, 1046.5].forEach((hz, i) => tone(c, at + i * 0.08, hz, 420, 0.18, out))
      break
  }
}
