// andcube's sounds, made as they play (nothing to fetch), through the site's one audio context: each a few
// oscillators and bursts of noise, shaped, into a hall's reverb and a limiter. Weight where things hit (a
// thump under the knock), air where they move, and the black hole's rumble.

import { audio } from '@/components/audio'
import type { Sound } from './stage'

export type { Sound }

let enabled = true

/** The player's setting (GameBase's menu). */
export function setSound(on: boolean) {
  enabled = on
}

/** The context's chain: what each sound goes into (dry, and some into the reverb), the noise to cut bursts from. */
type Chain = { dry: GainNode; wet: GainNode; noise: AudioBuffer; brown: AudioBuffer }
let chain: { c: AudioContext; chain: Chain } | null = null

function chainFor(c: AudioContext): Chain {
  if (chain?.c === c) return chain.chain
  const limiter = c.createDynamicsCompressor()
  limiter.threshold.value = -10
  limiter.knee.value = 6
  limiter.ratio.value = 12
  limiter.attack.value = 0.002
  limiter.release.value = 0.2
  const master = c.createGain()
  master.gain.value = 0.9
  limiter.connect(master).connect(c.destination)
  // A hall's tail: two seconds of noise dying away, a little darker as it goes.
  const len = Math.floor(c.sampleRate * 2.2)
  const ir = c.createBuffer(2, len, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch)
    let low = 0
    for (let i = 0; i < len; i++) {
      const t = i / len
      low += (Math.random() * 2 - 1 - low) * (0.6 - t * 0.5)
      d[i] = low * Math.pow(1 - t, 2.6)
    }
  }
  const verb = c.createConvolver()
  verb.buffer = ir
  const wet = c.createGain()
  wet.gain.value = 0.38
  wet.connect(verb).connect(limiter)
  const dry = c.createGain()
  dry.connect(limiter)
  const noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate)
  const nd = noise.getChannelData(0)
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1
  // Brown noise: the low roar of the ground moving, of lava.
  const brown = c.createBuffer(1, c.sampleRate * 3, c.sampleRate)
  const bd = brown.getChannelData(0)
  let last = 0
  for (let i = 0; i < bd.length; i++) {
    last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02
    bd[i] = last * 3.5
  }
  const made = { dry, wet, noise, brown }
  chain = { c, chain: made }
  return made
}

/** Into the dry chain and, as much as `verb` says, the reverb. */
function out(c: AudioContext, ch: Chain, verb: number) {
  const g = c.createGain()
  g.connect(ch.dry)
  if (verb > 0) {
    const s = c.createGain()
    s.gain.value = verb
    g.connect(s).connect(ch.wet)
  }
  return g
}

/** A burst of noise through a filter, its loudness rising in `attack` s and dying over `ms`, the filter swept from `hz` to `toHz`. */
function burst(c: AudioContext, ch: Chain, o: { at: number; ms: number; hz: number; toHz?: number; q?: number; type?: BiquadFilterType; gain: number; attack?: number; brown?: boolean; verb?: number }) {
  const src = c.createBufferSource()
  src.buffer = o.brown ? ch.brown : ch.noise
  src.loop = true
  const f = c.createBiquadFilter()
  f.type = o.type ?? 'bandpass'
  f.Q.value = o.q ?? 1
  f.frequency.setValueAtTime(o.hz, o.at)
  if (o.toHz) f.frequency.exponentialRampToValueAtTime(o.toHz, o.at + o.ms / 1000)
  const g = c.createGain()
  const attack = o.attack ?? 0.003
  g.gain.setValueAtTime(0.0001, o.at)
  g.gain.exponentialRampToValueAtTime(o.gain, o.at + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, o.at + o.ms / 1000)
  src.connect(f).connect(g).connect(out(c, ch, o.verb ?? 0.3))
  src.start(o.at, Math.random() * 1.5)
  src.stop(o.at + o.ms / 1000 + 0.05)
}

/** A tone gliding from `hz` to `toHz`, dying over `ms`. */
function tone(c: AudioContext, ch: Chain, o: { at: number; ms: number; hz: number; toHz?: number; gain: number; type?: OscillatorType; attack?: number; verb?: number; vibrato?: number }) {
  const osc = c.createOscillator()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(o.hz, o.at)
  if (o.toHz) osc.frequency.exponentialRampToValueAtTime(o.toHz, o.at + o.ms / 1000)
  if (o.vibrato) {
    const lfo = c.createOscillator()
    lfo.frequency.value = 7
    const depth = c.createGain()
    depth.gain.value = o.vibrato
    lfo.connect(depth).connect(osc.frequency)
    lfo.start(o.at)
    lfo.stop(o.at + o.ms / 1000 + 0.05)
  }
  const g = c.createGain()
  const attack = o.attack ?? 0.004
  g.gain.setValueAtTime(0.0001, o.at)
  g.gain.exponentialRampToValueAtTime(o.gain, o.at + attack)
  g.gain.exponentialRampToValueAtTime(0.0001, o.at + o.ms / 1000)
  osc.connect(g).connect(out(c, ch, o.verb ?? 0.25))
  osc.start(o.at)
  osc.stop(o.at + o.ms / 1000 + 0.05)
}

/** Plays `kind` (`k`: how hard, 0–1, where it varies). */
export function playSound(kind: Sound, k = 1) {
  const c = audio()
  if (!enabled || !c || c.state !== 'running') return
  const ch = chainFor(c)
  const at = c.currentTime + 0.005
  switch (kind) {
    case 'slide':
      // Air past it as it goes.
      burst(c, ch, { at, ms: 320, hz: 500, toHz: 2200, q: 0.9, gain: 0.12, attack: 0.05, verb: 0.15 })
      break
    case 'impact':
      // A thump under a hard knock of stone.
      tone(c, ch, { at, ms: 260 + k * 200, hz: 95, toHz: 38, gain: 0.5 + k * 0.4, verb: 0.35 })
      tone(c, ch, { at, ms: 120, hz: 220, toHz: 120, gain: 0.25 * k, type: 'triangle' })
      burst(c, ch, { at, ms: 90, hz: 2600, q: 0.7, gain: 0.35 * k + 0.1, verb: 0.5 })
      burst(c, ch, { at, ms: 220, hz: 600, q: 0.8, gain: 0.2 * k, verb: 0.4 })
      break
    case 'land':
      tone(c, ch, { at, ms: 220, hz: 80, toHz: 40, gain: 0.35 + k * 0.4, verb: 0.3 })
      burst(c, ch, { at, ms: 80, hz: 1400, q: 0.8, gain: 0.15 + k * 0.2, verb: 0.4 })
      break
    case 'fall':
      // Down and away, the wind past it.
      burst(c, ch, { at, ms: 1100, hz: 1800, toHz: 300, q: 1.4, gain: 0.18, attack: 0.15, verb: 0.4 })
      break
    case 'burn':
      // Into the lava: a hiss and a deep gulp.
      burst(c, ch, { at, ms: 900, hz: 4000, toHz: 1500, q: 0.5, type: 'highpass', gain: 0.25, attack: 0.02, verb: 0.3 })
      tone(c, ch, { at: at + 0.1, ms: 600, hz: 120, toHz: 45, gain: 0.5, verb: 0.4 })
      break
    case 'shatter':
      // A board breaking up: many small cracks over a low boom.
      tone(c, ch, { at, ms: 900, hz: 70, toHz: 30, gain: 0.55 * k, verb: 0.6 })
      for (let i = 0; i < 26 * k; i++) burst(c, ch, { at: at + Math.random() * 0.5, ms: 40 + Math.random() * 90, hz: 1500 + Math.random() * 5000, q: 2, gain: 0.08 + Math.random() * 0.12, verb: 0.5 })
      break
    case 'win':
      // The black hole: a rumble swelling up from below hearing, a sound falling into it, and a deep shimmer.
      tone(c, ch, { at, ms: 2600, hz: 32, toHz: 55, gain: 0.7, attack: 0.9, verb: 0.5 })
      burst(c, ch, { at, ms: 1400, hz: 300, toHz: 5000, q: 0.8, gain: 0.22, attack: 1.1, verb: 0.6 })
      tone(c, ch, { at: at + 0.15, ms: 900, hz: 880, toHz: 110, gain: 0.12, type: 'sawtooth', verb: 0.8 })
      ;[220, 277.18, 329.63, 440].forEach((hz, i) => tone(c, ch, { at: at + 0.9 + i * 0.05, ms: 1800, hz, toHz: hz * 0.5, gain: 0.07, attack: 0.3, verb: 0.9, type: 'triangle' }))
      break
    case 'portal':
      tone(c, ch, { at, ms: 380, hz: 300, toHz: 1400, gain: 0.14, vibrato: 30, verb: 0.7 })
      tone(c, ch, { at: at + 0.03, ms: 380, hz: 303, toHz: 1390, gain: 0.1, vibrato: 25, type: 'triangle', verb: 0.7 })
      break
    case 'spring':
      tone(c, ch, { at, ms: 320, hz: 180, toHz: 520, gain: 0.25, vibrato: 40, type: 'triangle', verb: 0.3 })
      break
    case 'switch':
      burst(c, ch, { at, ms: 30, hz: 3500, q: 3, gain: 0.3, verb: 0.2 })
      tone(c, ch, { at: at + 0.04, ms: 380, hz: 120, toHz: 70, gain: 0.35, type: 'square', verb: 0.5 })
      burst(c, ch, { at: at + 0.05, ms: 400, hz: 800, toHz: 400, q: 4, gain: 0.12, verb: 0.5 })
      break
    case 'crack':
      for (let i = 0; i < 8; i++) burst(c, ch, { at: at + i * 0.025 + Math.random() * 0.02, ms: 40, hz: 2000 + Math.random() * 3000, q: 3, gain: 0.25, verb: 0.4 })
      tone(c, ch, { at: at + 0.05, ms: 700, hz: 90, toHz: 35, gain: 0.35, verb: 0.6 })
      break
    case 'quake':
      // The ground moving: a long low roar, the rock groaning in it.
      burst(c, ch, { at, ms: 1500, hz: 140, q: 0.7, type: 'lowpass', gain: 0.9, attack: 0.08, brown: true, verb: 0.4 })
      tone(c, ch, { at, ms: 1300, hz: 45, toHz: 30, gain: 0.6, attack: 0.05, verb: 0.3 })
      for (let i = 0; i < 6; i++) burst(c, ch, { at: at + 0.1 + Math.random() * 0.9, ms: 120, hz: 300 + Math.random() * 500, q: 2, gain: 0.15, verb: 0.5 })
      break
    case 'rise':
      // The lava welling up: a deep gurgle.
      burst(c, ch, { at, ms: 1100, hz: 260, toHz: 120, q: 3, gain: 0.5, attack: 0.2, brown: true, verb: 0.5 })
      for (let i = 0; i < 6; i++) tone(c, ch, { at: at + Math.random() * 0.8, ms: 90, hz: 90 + Math.random() * 120, toHz: 200 + Math.random() * 200, gain: 0.18 })
      break
    case 'brake':
      burst(c, ch, { at, ms: 220, hz: 2600, toHz: 1600, q: 6, gain: 0.18, verb: 0.3 })
      break
    case 'arrow':
      tone(c, ch, { at, ms: 90, hz: 1200, toHz: 1500, gain: 0.08, type: 'triangle', verb: 0.4 })
      break
    case 'seen':
      // A way that only the eye makes: a glassy chord.
      ;[523.25, 783.99, 1174.66].forEach((hz, i) => tone(c, ch, { at: at + i * 0.02, ms: 900, hz, gain: 0.06, attack: 0.02, verb: 0.9, type: 'sine' }))
      break
    case 'turn':
      burst(c, ch, { at, ms: 360, hz: 700, toHz: 1500, q: 0.7, gain: 0.07, attack: 0.12, verb: 0.3 })
      break
    case 'appear':
      // The board coming in: a rising swell and a low settle.
      burst(c, ch, { at, ms: 900, hz: 200, toHz: 3000, q: 0.6, gain: 0.1, attack: 0.6, verb: 0.6 })
      tone(c, ch, { at: at + 0.6, ms: 700, hz: 60, toHz: 45, gain: 0.3, verb: 0.5 })
      break
    case 'scream': {
      // Over the edge: a voice crying out “啊——”, high and falling away below. A buzz through the three formants of an
      // open “ah”, its pitch shaking and dropping, darker and quieter as it goes down out of sight.
      const ms = 1900
      const end = at + ms / 1000
      const voice = c.createOscillator()
      voice.type = 'sawtooth'
      voice.frequency.setValueAtTime(560, at)
      voice.frequency.linearRampToValueAtTime(640, at + 0.18)
      voice.frequency.exponentialRampToValueAtTime(170, end)
      const shake = c.createOscillator()
      shake.frequency.value = 6.5
      const shakeDepth = c.createGain()
      shakeDepth.gain.value = 22
      shake.connect(shakeDepth).connect(voice.frequency)
      const away = c.createBiquadFilter()
      away.type = 'lowpass'
      away.frequency.setValueAtTime(6000, at)
      away.frequency.exponentialRampToValueAtTime(700, end)
      const level = c.createGain()
      level.gain.setValueAtTime(0.0001, at)
      level.gain.exponentialRampToValueAtTime(0.5, at + 0.07)
      level.gain.setValueAtTime(0.5, at + 0.5)
      level.gain.exponentialRampToValueAtTime(0.0001, end)
      const sum = c.createGain()
      for (const [hz, q, g] of [
        [820, 7, 1],
        [1180, 9, 0.6],
        [2850, 12, 0.3],
      ]) {
        const f = c.createBiquadFilter()
        f.type = 'bandpass'
        f.frequency.value = hz
        f.Q.value = q
        const fg = c.createGain()
        fg.gain.value = g * 3
        voice.connect(f).connect(fg).connect(sum)
      }
      sum.connect(away).connect(level).connect(out(c, ch, 0.7))
      voice.start(at)
      shake.start(at)
      voice.stop(end + 0.05)
      shake.stop(end + 0.05)
      // Breath in it.
      burst(c, ch, { at, ms: ms * 0.8, hz: 1400, toHz: 600, q: 1.5, gain: 0.05, attack: 0.05, verb: 0.6 })
      break
    }
    case 'tick':
      tone(c, ch, { at, ms: 60, hz: 1800, gain: 0.08 * k + 0.04, type: 'square', verb: 0.2 })
      break
  }
}
