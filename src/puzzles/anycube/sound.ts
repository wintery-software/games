// anycube's sounds, through the site's one audio context, into a little of a hall's reverb and a limiter: recordings
// (public/sounds/anycube), each cut, filtered and evened out once, played a little faster or slower each time so that
// none repeats exactly. All CC0. BigSoundBank: 0321 switch, 0580 gate, 0206 spring, 1801 portal, 1797 turn,
// 1795 arrow, 1335 seen, 0595 fall, 0155 rush and emerge. Freesound: 424169 slide (Rooms_Boxes); 268055 impact, land
// and smash (jobel0092); 438683 shatter, 438684 smash and tear, 438686 crack, 438688 rumble, 438690 quake,
// 438691 boom and appear, 675574 burn (craigsmith); 474852 rise and burn (Fission9); 128103 brake (Project_Trident).

import { audio } from '@/components/audio'
import { bytes } from '@/layouts/files'
import type { Sound } from './stage'

export type { Sound }

let enabled = true

/** The player's setting (GameBase's menu). */
export function setSound(on: boolean) {
  enabled = on
}

/** The context's chain: what each sound goes into (dry, and some into the reverb). */
type Chain = { dry: GainNode; wet: GainNode }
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
  wet.gain.value = 0.25
  wet.connect(verb).connect(limiter)
  const dry = c.createGain()
  dry.connect(limiter)
  const made = { dry, wet }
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

/** The recordings: their files, loaded once into the context they play in. */
const CLIPS = ['switch', 'gate', 'slide', 'impact', 'land', 'smash', 'crack', 'tear', 'shatter', 'quake', 'rise', 'burn', 'spring', 'portal', 'turn', 'arrow', 'brake', 'seen', 'fall', 'rumble', 'rush', 'boom', 'emerge', 'appear'] as const
type Clip = (typeof CLIPS)[number]
let clips: { c: AudioContext; buffers: Map<Clip, AudioBuffer> } | null = null

function loadClips(c: AudioContext) {
  if (clips?.c === c) return clips.buffers
  const buffers = new Map<Clip, AudioBuffer>()
  clips = { c, buffers }
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  for (const name of CLIPS)
    bytes(`${base}/sounds/anycube/${name}.mp3`)
      .then((b) => c.decodeAudioData(b))
      .then((b) => buffers.set(name, b))
      .catch(() => {})
  return buffers
}

/**
 * Recording `name` at `at`, into the dry and, as much as `verb` says, the hall. `rate`: its speed (and pitch), so that
 * one heard again and again is not the same each time; `pan`: left (-1) to right (1); `ms`: played only so long, its
 * loudness growing from a sixth over it and then cut off (`swell`), or dying away over its last fifth; `into`: also into this.
 */
function clip(c: AudioContext, ch: Chain, name: Clip, at: number, gain: number, verb: number, o: { rate?: number; pan?: number; ms?: number; swell?: boolean; into?: AudioNode } = {}) {
  const b = loadClips(c).get(name)
  if (!b) return
  const src = c.createBufferSource()
  src.buffer = b
  src.playbackRate.value = o.rate ?? 1
  const g = c.createGain()
  const end = o.ms === undefined ? undefined : at + o.ms / 1000
  if (end !== undefined && o.swell) {
    g.gain.setValueAtTime(gain / 6, at)
    g.gain.exponentialRampToValueAtTime(gain, end)
    g.gain.linearRampToValueAtTime(0, end + 0.04)
  } else if (end !== undefined) {
    g.gain.setValueAtTime(gain, at)
    g.gain.setValueAtTime(gain, end - (o.ms! / 1000) * 0.2)
    g.gain.linearRampToValueAtTime(0, end)
  } else g.gain.value = gain
  src.connect(g)
  let dry: AudioNode = ch.dry
  if (o.pan !== undefined) {
    const p = c.createStereoPanner()
    p.pan.value = o.pan
    p.connect(ch.dry)
    dry = p
  }
  g.connect(dry)
  if (verb > 0) {
    const w = c.createGain()
    w.gain.value = verb
    g.connect(w).connect(ch.wet)
  }
  if (o.into) g.connect(o.into)
  src.start(at)
  if (end !== undefined) src.stop(end + 0.05)
}

/** A speed a little off 1, so that a sound heard again and again is never quite the same. */
const vary = (by = 0.06) => 1 - by + Math.random() * by * 2

/** Plays `kind` (`k`: how hard, 0–1, where it varies; for 'win' and 'emerge', how long it lasts, s). */
export function playSound(kind: Sound, k = 1) {
  const c = audio()
  if (!enabled || !c || c.state !== 'running') return
  const ch = chainFor(c)
  loadClips(c)
  const at = c.currentTime + 0.005
  switch (kind) {
    case 'slide':
      // Stone dragged over stone as it goes.
      clip(c, ch, 'slide', at, 0.3, 0.1, { rate: vary(0.08) })
      break
    case 'impact':
      // A block of stone knocking into a higher one.
      clip(c, ch, 'impact', at, 0.12 + k * 0.85, 0.25, { rate: vary() * (1.05 - k * 0.1) })
      break
    case 'land':
      clip(c, ch, 'land', at, 0.12 + k * 0.7, 0.2, { rate: vary() })
      break
    case 'fall': {
      // Down and away: the wind past it, and the cliffs giving it back, again and again, fainter and darker.
      const delay = c.createDelay(1)
      delay.delayTime.value = 0.34
      const back = c.createGain()
      back.gain.value = 0.45
      const dark = c.createBiquadFilter()
      dark.type = 'lowpass'
      dark.frequency.value = 1800
      const echo = c.createGain()
      echo.gain.value = 0.7
      delay.connect(dark).connect(back).connect(delay)
      dark.connect(echo).connect(out(c, ch, 0.3))
      clip(c, ch, 'fall', at, 0.55, 0.2, { into: delay })
      break
    }
    case 'burn':
      // Into the lava: a burst of steam, and the lava gulping.
      clip(c, ch, 'burn', at, 0.75, 0.25)
      break
    case 'shatter':
      // A board breaking up: rock giving way all over it.
      clip(c, ch, 'shatter', at, 0.5 + 0.4 * k, 0.3)
      break
    case 'win': {
      // The black hole taking all, `k` s long: a deep rumble and the wind rushing into it, swelling; then a boom, and nothing.
      const ms = k * 1000
      clip(c, ch, 'rumble', at, 0.9, 0.2, { ms, swell: true })
      clip(c, ch, 'rush', at, 0.55, 0.3, { ms, swell: true, rate: 1.1 })
      clip(c, ch, 'boom', at + k, 0.95, 0.35)
      break
    }
    case 'emerge':
      // Backing out of the black hole into the next level, `k` s long: the wind going out and away.
      clip(c, ch, 'emerge', at, 0.45, 0.3, { ms: k * 1000 })
      break
    case 'portal':
      clip(c, ch, 'portal', at, 0.4, 0.3, { rate: vary() })
      break
    case 'spring':
      // A steel spring let go.
      clip(c, ch, 'spring', at, 0.45, 0.15, { rate: vary(0.04) })
      break
    case 'switch':
      // The button clicking down, and the gates grinding up or down.
      clip(c, ch, 'switch', at, 0.75, 0.2)
      clip(c, ch, 'gate', at + 0.05, 0.8, 0.4)
      break
    case 'crack':
      // A column giving way: the stone cracking apart and falling away below.
      clip(c, ch, 'crack', at, 0.7, 0.3, { rate: vary() })
      break
    case 'smash':
      // A brittle column smashed: a hard blow, its rubble rattling down.
      clip(c, ch, 'smash', at, 0.85, 0.25, { rate: vary() })
      break
    case 'tear': {
      // A column's top torn off by the black hole, somewhere on the board. (A board torn up all at once is not a hundred sounds.)
      if (toreIn === c && at - toreAt < 0.045) break
      toreIn = c
      toreAt = at
      clip(c, ch, 'tear', at, 0.2 + 0.25 * k, 0.25, { rate: vary(0.12), pan: Math.random() * 1.6 - 0.8 })
      break
    }
    case 'quake':
      // The ground moving, and the columns grinding up and down in it (the roar alone is too low for a phone's speaker).
      clip(c, ch, 'quake', at, 0.9, 0.2)
      clip(c, ch, 'gate', at + 0.05, 1, 0.4)
      clip(c, ch, 'gate', at + 0.45, 0.7, 0.4)
      break
    case 'rise':
      // The lava welling up: a deep gurgle.
      clip(c, ch, 'rise', at, 0.7, 0.2)
      break
    case 'brake':
      // Landing in the carpet's deep pile.
      clip(c, ch, 'brake', at, 0.5, 0.1, { rate: vary() })
      break
    case 'arrow':
      clip(c, ch, 'arrow', at, 0.18, 0.15, { rate: vary() * 0.8 })
      break
    case 'seen':
      // A way that only the eye makes: a glass rung.
      clip(c, ch, 'seen', at, 0.25, 0.35)
      break
    case 'turn':
      clip(c, ch, 'turn', at, 0.16, 0.15, { rate: vary() })
      break
    case 'appear':
      // The board coming in: the ground settling, far off.
      clip(c, ch, 'appear', at, 0.5, 0.3)
      break
    case 'tick':
      tone(c, ch, { at, ms: 60, hz: 1800, gain: 0.08 * k + 0.04, type: 'square', verb: 0.2 })
      break
  }
}
