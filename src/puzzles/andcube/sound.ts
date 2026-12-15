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

/** Into the dry chain and, as much as `verb` says, the reverb; `pan`: left (-1) to right (1), or a sweep from one to the other over `ms`. */
function out(c: AudioContext, ch: Chain, verb: number, pan?: { from: number; to?: number; at: number; ms: number }) {
  const g = c.createGain()
  let into: AudioNode = ch.dry
  let wetInto: AudioNode = ch.wet
  if (pan) {
    const p = c.createStereoPanner()
    p.pan.setValueAtTime(pan.from, pan.at)
    if (pan.to !== undefined) p.pan.linearRampToValueAtTime(pan.to, pan.at + pan.ms / 1000)
    p.connect(ch.dry)
    into = p
    wetInto = ch.wet
  }
  g.connect(into)
  if (verb > 0) {
    const s = c.createGain()
    s.gain.value = verb
    g.connect(s).connect(wetInto)
  }
  return g
}

/** A burst of noise through a filter, its loudness rising in `attack` s and dying over `ms`, the filter swept from `hz` to `toHz`. */
function burst(c: AudioContext, ch: Chain, o: { at: number; ms: number; hz: number; toHz?: number; q?: number; type?: BiquadFilterType; gain: number; attack?: number; brown?: boolean; verb?: number; pan?: number; toPan?: number; swell?: boolean }) {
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
  if (o.swell) {
    // (Growing all the way from a sixth of it, heard from the start, then cut off.)
    g.gain.setValueAtTime(o.gain * 0.16, o.at)
    g.gain.exponentialRampToValueAtTime(o.gain, o.at + o.ms / 1000)
    g.gain.linearRampToValueAtTime(0, o.at + o.ms / 1000 + 0.03)
  } else {
    g.gain.exponentialRampToValueAtTime(o.gain, o.at + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, o.at + o.ms / 1000)
  }
  src.connect(f).connect(g).connect(out(c, ch, o.verb ?? 0.3, o.pan === undefined ? undefined : { from: o.pan, to: o.toPan, at: o.at, ms: o.ms }))
  src.start(o.at, Math.random() * 1.5)
  src.stop(o.at + o.ms / 1000 + 0.05)
}

/** A tone gliding from `hz` to `toHz`, dying over `ms`. */
function tone(c: AudioContext, ch: Chain, o: { at: number; ms: number; hz: number; toHz?: number; gain: number; type?: OscillatorType; attack?: number; verb?: number; vibrato?: number; swell?: boolean; steps?: number }) {
  const osc = c.createOscillator()
  osc.type = o.type ?? 'sine'
  osc.frequency.setValueAtTime(o.hz, o.at)
  if (o.toHz && o.steps) {
    // (In steps, like an old machine's.)
    for (let i = 1; i <= o.steps; i++) osc.frequency.setValueAtTime(o.hz * Math.pow(o.toHz / o.hz, i / o.steps), o.at + ((o.ms / 1000) * i) / (o.steps + 1))
  } else if (o.toHz) osc.frequency.exponentialRampToValueAtTime(o.toHz, o.at + o.ms / 1000)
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
  if (o.swell) {
    g.gain.setValueAtTime(o.gain * 0.16, o.at)
    g.gain.exponentialRampToValueAtTime(o.gain, o.at + o.ms / 1000)
    g.gain.linearRampToValueAtTime(0, o.at + o.ms / 1000 + 0.03)
  } else {
    g.gain.exponentialRampToValueAtTime(o.gain, o.at + attack)
    g.gain.exponentialRampToValueAtTime(0.0001, o.at + o.ms / 1000)
  }
  osc.connect(g).connect(out(c, ch, o.verb ?? 0.25))
  osc.start(o.at)
  osc.stop(o.at + o.ms / 1000 + 0.05)
}

/** When a column last tore (s, the context's clock): a board torn up all at once is not a hundred sounds. */
let toreAt = -1
let toreIn: AudioContext | null = null

/** Plays `kind` (`k`: how hard, 0–1, where it varies; for 'win' and 'emerge', how long it lasts, s). */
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
    case 'win': {
      // The black hole taking all, `k` s long: a roar from below hearing swelling and climbing, air rushing round
      // and round into it (whooshes going by, left and right), a vortex's beating drone opening up, a whine rising
      // over all; then the last gulp, a deep boom, and nothing.
      const ms = k * 1000
      const end = at + k
      tone(c, ch, { at, ms, hz: 28, toHz: 70, gain: 0.9, verb: 0.3, swell: true })
      burst(c, ch, { at, ms, hz: 120, toHz: 600, q: 0.8, type: 'lowpass', gain: 0.9, brown: true, verb: 0.4, swell: true })
      burst(c, ch, { at, ms, hz: 300, toHz: 7000, q: 0.9, type: 'highpass', gain: 0.32, verb: 0.6, swell: true })
      for (const hz of [55, 55.9, 82.4]) {
        const osc = c.createOscillator()
        osc.type = 'sawtooth'
        osc.frequency.setValueAtTime(hz, at)
        osc.frequency.exponentialRampToValueAtTime(hz * 2.2, end)
        const f = c.createBiquadFilter()
        f.type = 'lowpass'
        f.Q.value = 6
        f.frequency.setValueAtTime(140, at)
        f.frequency.exponentialRampToValueAtTime(3200, end)
        const g = c.createGain()
        g.gain.setValueAtTime(0.11 * 0.16, at)
        g.gain.exponentialRampToValueAtTime(0.11, end)
        g.gain.linearRampToValueAtTime(0, end + 0.03)
        osc.connect(f).connect(g).connect(out(c, ch, 0.5))
        osc.start(at)
        osc.stop(end + 0.05)
      }
      tone(c, ch, { at, ms, hz: 180, toHz: 1900, gain: 0.07, type: 'triangle', verb: 0.8, swell: true })
      // Round and round: whooshes passing, ever quicker.
      for (let t = 0.1, i = 0; t < k - 0.15; t += 0.32 * Math.pow(1 - t / k, 0.8) + 0.06, i++) {
        const side = i % 2 ? 1 : -1
        burst(c, ch, { at: at + t, ms: 260, hz: 350, toHz: 2400, q: 1.6, gain: 0.08 + 0.18 * (t / k), attack: 0.12, verb: 0.5, pan: side, toPan: -side * 0.3 })
      }
      // Gone: the gulp and the boom, ringing away in the hall.
      burst(c, ch, { at: end, ms: 600, hz: 9000, toHz: 50, q: 0.7, type: 'lowpass', gain: 0.8, attack: 0.005, verb: 0.9 })
      tone(c, ch, { at: end, ms: 2200, hz: 70, toHz: 22, gain: 1, attack: 0.005, verb: 0.9 })
      tone(c, ch, { at: end, ms: 400, hz: 160, toHz: 40, gain: 0.5, attack: 0.002, type: 'triangle', verb: 0.6 })
      break
    }
    case 'emerge': {
      // Backing out of the black hole into the next level, `k` s long: a breath of deep air going out and away,
      // the roar dying from loud to nothing, a high shimmer opening as the world comes into sight.
      const ms = k * 1000
      burst(c, ch, { at, ms, hz: 2500, toHz: 120, q: 0.7, type: 'lowpass', gain: 0.45, attack: 0.02, brown: true, verb: 0.6 })
      burst(c, ch, { at, ms: ms * 0.8, hz: 6000, toHz: 900, q: 0.8, type: 'bandpass', gain: 0.12, attack: 0.05, verb: 0.7, pan: -0.6, toPan: 0.6 })
      tone(c, ch, { at, ms, hz: 60, toHz: 28, gain: 0.6, attack: 0.01, verb: 0.5 })
      ;[392, 587.33, 880, 1318.5].forEach((hz, i) => tone(c, ch, { at: at + k * 0.35 + i * 0.07, ms: ms * 0.9, hz, gain: 0.045, attack: 0.25, verb: 0.95, type: 'sine' }))
      break
    }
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
      // A column giving way: a sharp snap, the stone crunching apart, a low groan, its pieces knocking as they fall
      // away below, fainter and fainter.
      burst(c, ch, { at, ms: 25, hz: 5000, type: 'highpass', q: 0.7, gain: 0.7, verb: 0.5 })
      for (let i = 0; i < 14; i++) burst(c, ch, { at: at + 0.01 + Math.random() * 0.3, ms: 30 + Math.random() * 60, hz: 900 + Math.random() * 3500, q: 2.5, gain: 0.18 + Math.random() * 0.2, verb: 0.4, pan: Math.random() * 1.2 - 0.6 })
      burst(c, ch, { at, ms: 700, hz: 400, q: 0.7, type: 'lowpass', gain: 0.7, attack: 0.01, brown: true, verb: 0.5 })
      tone(c, ch, { at: at + 0.03, ms: 900, hz: 85, toHz: 32, gain: 0.55, verb: 0.6 })
      for (let i = 0; i < 9; i++) {
        const t = 0.35 + i * 0.09 + Math.random() * 0.06
        burst(c, ch, { at: at + t, ms: 50, hz: 700 + Math.random() * 1200, q: 3, gain: 0.2 * (1 - i / 10), verb: 0.7, pan: Math.random() * 0.8 - 0.4 })
      }
      break
    case 'tear': {
      // A column's top torn off by the black hole: rock ripping, a thud, somewhere on the board.
      // (A new context's clock starts again from 0.)
      if (toreIn === c && at - toreAt < 0.045) break
      toreIn = c
      toreAt = at
      const pan = Math.random() * 1.6 - 0.8
      burst(c, ch, { at, ms: 180, hz: 1800, toHz: 350, q: 1.4, gain: 0.25 + 0.2 * k, verb: 0.4, pan })
      for (let i = 0; i < 4; i++) burst(c, ch, { at: at + Math.random() * 0.08, ms: 30, hz: 2500 + Math.random() * 3000, q: 3, gain: 0.15, verb: 0.3, pan })
      tone(c, ch, { at, ms: 260, hz: 75, toHz: 38, gain: 0.3 + 0.2 * k, verb: 0.3 })
      break
    }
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
      // Over the edge: a man's yell, “啊——”, held as he falls, rough with strain, going away, and the cliffs
      // giving it back, echo after echo. A buzz (and its octave below, the roughness of a voice pushed hard) and
      // breath, through the formants of an open “ah”, a little ragged in pitch, then a delay feeding back.
      const ms = 1700
      const end = at + ms / 1000
      const voice = c.createGain()
      const pitch = (o: OscillatorNode, k: number) => {
        o.frequency.setValueAtTime(300 * k, at)
        o.frequency.exponentialRampToValueAtTime(410 * k, at + 0.12)
        // (Never quite steady: strained.)
        for (let t = 0.16; t < ms / 1000; t += 0.045) o.frequency.setTargetAtTime(410 * k * (1 - (t / (ms / 1000)) * 0.18) * (1 + (Math.random() - 0.5) * 0.05), at + t, 0.02)
      }
      const oscs: OscillatorNode[] = []
      for (const [k, g] of [
        [1, 1],
        [0.5, 0.35],
        [1.005, 0.4],
      ]) {
        const o = c.createOscillator()
        o.type = 'sawtooth'
        pitch(o, k)
        const og = c.createGain()
        og.gain.value = g
        o.connect(og).connect(voice)
        oscs.push(o)
      }
      const breath = c.createBufferSource()
      breath.buffer = ch.noise
      breath.loop = true
      const bg = c.createGain()
      bg.gain.value = 0.25
      breath.connect(bg).connect(voice)
      // Pushed hard: clipped a little.
      const rough = c.createWaveShaper()
      rough.curve = new Float32Array(Array.from({ length: 1024 }, (_, i) => Math.tanh(((i / 1023) * 2 - 1) * 2.2)))
      const sum = c.createGain()
      for (const [hz, q, g] of [
        [900, 6, 1],
        [1350, 7, 0.7],
        [2700, 9, 0.35],
        [3600, 10, 0.15],
      ]) {
        const f = c.createBiquadFilter()
        f.type = 'bandpass'
        f.frequency.value = hz
        f.Q.value = q
        const fg = c.createGain()
        fg.gain.value = g * 2.5
        voice.connect(f).connect(fg).connect(sum)
      }
      // Going away below: darker and quieter.
      const away = c.createBiquadFilter()
      away.type = 'lowpass'
      away.frequency.setValueAtTime(7000, at)
      away.frequency.exponentialRampToValueAtTime(1800, end)
      const level = c.createGain()
      level.gain.setValueAtTime(0.0001, at)
      level.gain.exponentialRampToValueAtTime(0.55, at + 0.06)
      level.gain.setValueAtTime(0.55, at + 0.6)
      level.gain.exponentialRampToValueAtTime(0.0001, end)
      sum.connect(rough).connect(away).connect(level)
      level.connect(out(c, ch, 0.35))
      // The echo off the cliffs: again and again, each further and darker.
      const delay = c.createDelay(1)
      delay.delayTime.value = 0.36
      const back = c.createGain()
      back.gain.value = 0.5
      const dark = c.createBiquadFilter()
      dark.type = 'lowpass'
      dark.frequency.value = 2200
      const echo = c.createGain()
      echo.gain.value = 0.7
      level.connect(delay)
      delay.connect(dark).connect(back).connect(delay)
      dark.connect(echo).connect(out(c, ch, 0.6))
      for (const o of oscs) {
        o.start(at)
        o.stop(end + 0.05)
      }
      breath.start(at, Math.random())
      breath.stop(end + 0.05)
      break
    }
    case 'tick':
      tone(c, ch, { at, ms: 60, hz: 1800, gain: 0.08 * k + 0.04, type: 'square', verb: 0.2 })
      break
  }
}
