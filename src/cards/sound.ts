import { onAudio } from '@/components/audio'
import { bytes } from '@/layouts/files'

// The card room's sounds: recordings of real cards and clay chips on a table.
//
// The clips in public/sounds/cards are from Kenney's "Casino Audio" (kenney.nl/assets/casino-audio),
// CC0 (public domain), cut to start on the sound and made mono: card-slide (a card dealt across
// the felt), card-place (a card turned over onto it), chip-lay (a chip set on the felt), chips-stack
// (a chip set on a stack) and chips-handle (a handful of chips gathered up).
//
// The sounds not recorded are made here: a win's, two small coins (coinSamples), soft and short, as a
// round is quick and it is heard often; and dou dizhu's bids (bidSamples), a xylophone's notes, a note a
// point rising, and two falling for no bid or a pass.
//
// They play through the site's one audio context (audio.ts), which a gesture starts; the clips are
// decoded once it is there.

const FILES = {
  deal: names('card-slide', 8),
  flip: names('card-place', 4),
  chip1: names('chip-lay', 3),
  chip2: names('chips-stack', 6),
  chip3: names('chips-handle', 6),
}
type Name = keyof typeof FILES | 'coin' | 'bid0' | 'bid1' | 'bid2' | 'bid3' | `skill-${SkillSound}` | 'trap' | 'bomb'

function names(stem: string, n: number) {
  return Array.from({ length: n }, (_, i) => `${stem}-${i + 1}`)
}

let ctx: AudioContext | null = null
let out: GainNode | null = null
let on = true
const bank = new Map<Name, AudioBuffer[]>()

export function setSound(enabled: boolean) {
  on = enabled
}

// On the site's one audio context (audio.ts): a chain of its own on each, and the clips decoded once.
if (typeof window !== 'undefined')
  onAudio(
    (c) => {
      ctx = c
      const comp = c.createDynamicsCompressor()
      comp.threshold.value = -16
      comp.ratio.value = 3
      comp.attack.value = 0.002
      out = c.createGain()
      out.gain.value = 0.9
      // Dry, and a little of the room.
      const room = c.createConvolver()
      room.buffer = roomResponse(c)
      const wet = c.createGain()
      wet.gain.value = 0.12
      out.connect(comp)
      out.connect(room).connect(wet).connect(comp)
      comp.connect(c.destination)
      if (!bank.size) void load(c)
      if (!bank.has('coin')) bank.set('coin', [0, 1, 2].map((v) => coinBuffer(c, v)))
      for (const n of [0, 1, 2, 3] as const) if (!bank.has(`bid${n}`)) bank.set(`bid${n}`, [buffer(c, bidSamples(c.sampleRate, n))])
      for (const k of SKILL_SOUNDS) if (!bank.has(`skill-${k}`)) bank.set(`skill-${k}`, [buffer(c, skillSamples(c.sampleRate, k))])
      if (!bank.has('trap')) bank.set('trap', [buffer(c, trapSamples(c.sampleRate))])
      if (!bank.has('bomb')) bank.set('bomb', [buffer(c, bombSamples(c.sampleRate))])
    },
    () => {
      ctx = null
      out = null
    },
  )

/** Fetches every clip now, in the background, so they are there at the first card (components/preload.ts). */
export function preloadSounds() {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  return Promise.all(Object.values(FILES).flatMap((files) => files.map((f) => bytes(`${base}/sounds/cards/${f}.mp3`).catch(() => null))))
}

async function load(c: AudioContext) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  await Promise.all(
    (Object.keys(FILES) as (keyof typeof FILES)[]).map(async (name) => {
      const bufs = await Promise.all(
        FILES[name].map(async (file) => {
          try {
            return await c.decodeAudioData(await bytes(`${base}/sounds/cards/${file}.mp3`))
          } catch {
            return null
          }
        }),
      )
      bank.set(name, bufs.filter((b): b is AudioBuffer => b !== null))
    }),
  )
}

/** A small, soft room: a casino floor's carpet and low ceiling, its tail a third of a second. */
function roomResponse(c: AudioContext) {
  const sr = c.sampleRate
  const len = Math.ceil(sr * 0.38)
  const b = c.createBuffer(2, len, sr)
  for (let ch = 0; ch < 2; ch++) {
    const d = b.getChannelData(ch)
    const pre = Math.floor(sr * 0.008)
    // Noise, dulled (a one-pole lowpass: the carpet takes the top), dying away.
    let y = 0
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / sr
      y += 0.45 * (Math.random() * 2 - 1 - y)
      d[i] = y * Math.exp(-t * 14) * (1 - Math.exp(-t * 400))
    }
  }
  return b
}

/** The last clip each sound played, so the same one never plays twice running. */
const last = new Map<Name, number>()

/**
 * Plays `name` in `inMs` ms: on the audio clock, not a timer, which a busy page runs late (a phone's above
 * all), so that it is heard as the cards it goes with move; and as much sooner as the device takes to
 * sound it (its output latency), so that it comes out at that moment and not after.
 */
/** The sounds set to start later, each with when (see hush). */
const later = new Map<AudioBufferSourceNode, number>()

/** Every sound still to come, not played after all (what it went with shown at once instead). */
export function hush() {
  if (!ctx) return
  for (const [src, at] of later) if (at > ctx.currentTime) src.stop()
  later.clear()
}

function play(name: Name, gain = 1, inMs = 0, exact = false) {
  if (!on || !ctx || !out || ctx.state !== 'running') return
  const list = bank.get(name)
  if (!list?.length) return
  let i = Math.floor(Math.random() * list.length)
  if (list.length > 1 && i === last.get(name)) i = (i + 1) % list.length
  last.set(name, i)
  const src = ctx.createBufferSource()
  src.buffer = list[i]
  // A recording a little different each time, as real cards are; a chime (exact) always the same.
  src.playbackRate.value = exact ? 1 : 0.97 + Math.random() * 0.06
  const g = ctx.createGain()
  g.gain.value = gain * (exact ? 1 : 0.85 + Math.random() * 0.15)
  const pan = ctx.createStereoPanner()
  pan.pan.value = exact ? 0 : (Math.random() - 0.5) * 0.3
  src.connect(g).connect(pan).connect(out)
  const at = ctx.currentTime + Math.max(0, inMs / 1000 - (ctx.outputLatency || 0))
  src.start(at)
  if (inMs > 0) {
    later.set(src, at)
    src.onended = () => later.delete(src)
  }
}

/** A card dealt across the felt, turned onto it, or a play's cards set down on it (one sound for them all), in `inMs` ms. */
export function cardSound(kind: 'deal' | 'flip' | 'play', inMs = 0) {
  if (kind === 'play') play('flip', 0.7, inMs)
  else play(kind, kind === 'deal' ? 0.75 : 0.8, inMs)
}

/** One card of a whole deal, in `inMs` ms: much softer than a card on its own, so that a deal, each card heard, is a riffle and not a clatter. */
export function dealSound(inMs = 0) {
  play('deal', 0.25, inMs)
}

/** A card of the hand raised or lowered, or passed over by a finger choosing: soft, a little different each time. */
export function selectSound() {
  play('flip', 0.22)
}

/** One chip set down (1), set on a stack (2), or a handful swept up (3), in `inMs` ms. */
export function chipSound(kind: 1 | 2 | 3, inMs = 0) {
  play(`chip${kind}`, kind === 3 ? 0.85 : 0.9, inMs)
}

/** The player's own hand or deal won: two small coins, one just after the other. */
export function winSound() {
  play('coin', 0.1)
}

/** A bid of `points` (1 to 3; 0, no bid, or a pass in play), as it shows on the table: see bidSamples. */
export function bidSound(points: number, inMs = 0) {
  const n = Math.max(0, Math.min(3, Math.round(points))) as 0 | 1 | 2 | 3
  play(`bid${n}`, 0.28, inMs, true)
}

/** A skill card's doing, as it shows on the table (see skillSamples), in `inMs` ms. */
export function skillSound(kind: SkillSound, inMs = 0) {
  play(`skill-${kind}`, kind === 'hit' ? 0.5 : 0.3, inMs, true)
}

/** A trap sprung: a steel trap's jaws snapping shut, in `inMs` ms (see trapSamples). */
export function trapSound(inMs = 0) {
  play('trap', 0.5, inMs, true)
}

/** A bomb played: a blast, in `inMs` ms (see bombSamples). */
export function bombSound(inMs = 0) {
  play('bomb', 0.6, inMs, true)
}

function coinBuffer(c: AudioContext, variant: number) {
  return buffer(c, coinSamples(c.sampleRate, variant))
}

function buffer(c: AudioContext, d: Float32Array) {
  const b = c.createBuffer(1, d.length, c.sampleRate)
  b.getChannelData(0).set(d)
  return b
}

/** No bid's (and a pass's) two notes, falling a fourth (A4, then E4); a bid's, the same upwards, a note a point (E4, A4, D5). */
export const NO_BID_NOTES = [440, 329.63]
export const BID_NOTES = [329.63, 440, 587.33]
/** Each note this long after the one before (s). */
export const BID_STEP = 0.15

/**
 * A bid's notes as a xylophone's: each struck (a 6 ms tap of the mallet, then its bar ringing: its note,
 * and the bar's next mode two octaves up, which dies first), gone in 300 ms, the next sounding over its
 * tail. No bid falls a fourth; a bid rises by fourths, a note a point. Its peak is 1 (play sets the level).
 */
export function bidSamples(sr: number, points: number) {
  const notes = points <= 0 ? NO_BID_NOTES : BID_NOTES.slice(0, Math.min(3, points))
  const len = 0.3
  const modes = [
    { ratio: 1, amp: 1, tau: 0.1 },
    { ratio: 4, amp: 0.22, tau: 0.02 },
  ]
  const n = Math.ceil(sr * (BID_STEP * (notes.length - 1) + len + 0.02))
  const d = new Float32Array(n)
  // The mallet's tap: noise, the same each time.
  let seed = 1
  const noise = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * 2 - 1
  notes.forEach((f, k) => {
    const i0 = Math.round(k * BID_STEP * sr)
    const end = Math.min(n, i0 + Math.ceil(len * sr))
    for (let i = i0; i < end; i++) {
      const t = (i - i0) / sr
      // In over 2 ms, then dying away, at nothing by the end.
      const shape = Math.min(1, t / 0.002) * Math.min(1, (len - t) / 0.03)
      let v = 0
      for (const m of modes) v += m.amp * Math.exp(-t / m.tau) * Math.sin(2 * Math.PI * f * m.ratio * t)
      if (t < 0.006) v += 0.1 * noise() * (1 - t / 0.006)
      d[i] += shape * v
    }
  })
  let peak = 0
  for (const x of d) peak = Math.max(peak, Math.abs(x))
  for (let i = 0; i < n; i++) d[i] /= peak
  return d
}

/**
 * Two coins (one of three takes, each a little different): a light one, and 60 to 80 ms after it a
 * second a fourth higher. Each rings with a small metal disc's few partials, out of tune with one
 * another, the high ones dying first; the whole is half a second. Its peak is 1 (play sets the level).
 */
export function coinSamples(sr: number, variant: number) {
  const gap = [0.062, 0.071, 0.078][variant % 3]
  const tune = [1, 1.012, 0.991][variant % 3]
  const partials = [
    { ratio: 1, amp: 1, life: 1 },
    { ratio: 2.76, amp: 0.32, life: 0.5 },
    { ratio: 5.4, amp: 0.1, life: 0.25 },
  ]
  const strikes = [
    { at: 0, f: 1318.5 * tune, amp: 0.7, len: 0.28 },
    { at: gap, f: 1760 * tune, amp: 1, len: 0.44 },
  ]
  const n = Math.ceil(sr * (gap + 0.44))
  const d = new Float32Array(n)
  for (const s of strikes) {
    const i0 = Math.round(s.at * sr)
    for (const p of partials) {
      const w = (2 * Math.PI * s.f * p.ratio) / sr
      const life = s.len * p.life
      const end = Math.min(n, i0 + Math.ceil(life * sr))
      for (let i = i0; i < end; i++) {
        const t = (i - i0) / sr
        // A 2 ms onset, then down 60 dB over its life.
        d[i] += s.amp * p.amp * Math.min(1, t / 0.002) * Math.exp((-6.9 * t) / life) * Math.sin(w * (i - i0))
      }
    }
  }
  let peak = 0
  for (const x of d) peak = Math.max(peak, Math.abs(x))
  for (let i = 0; i < n; i++) d[i] /= peak
  return d
}

/**
 * The sounds of a card game's skill cards (gan deng yan's): a spell cast (`spell`), a minion called (`minion`), a
 * secret laid face down (`secret`), a minion struck (`hit`) or gone (`die`). (A secret sprung is a trap's snap: trapSamples.)
 */
export const SKILL_SOUNDS = ['spell', 'minion', 'secret', 'hit', 'die'] as const
export type SkillSound = (typeof SKILL_SOUNDS)[number]

/**
 * A skill card's sound, made as the bids' are, of struck bars and bells: a spell, three glass notes rising
 * (C6 E6 G6); a minion, a low wooden bar and its fifth (G3, D4); a secret, one low muted note (D4); a strike, a thud whose
 * pitch drops (140 to 55 Hz); a minion gone, a bell's note gliding down an octave and away. Its peak is 1 (play
 * sets the level).
 */
export function skillSamples(sr: number, kind: SkillSound) {
  type Strike = { at: number; f: number; len: number; amp?: number; modes: { ratio: number; amp: number; tau: number }[]; glide?: number }
  const glass = [
    { ratio: 1, amp: 1, tau: 0.22 },
    { ratio: 2.76, amp: 0.25, tau: 0.06 },
    { ratio: 5.4, amp: 0.08, tau: 0.03 },
  ]
  const wood = [
    { ratio: 1, amp: 1, tau: 0.09 },
    { ratio: 3.9, amp: 0.18, tau: 0.015 },
  ]
  const strikes: Strike[] =
    kind === 'spell' ? [1046.5, 1318.5, 1568].map((f, k) => ({ at: k * 0.07, f, len: 0.55, amp: 0.7 + 0.15 * k, modes: glass }))
    : kind === 'minion' ? [{ at: 0, f: 196, len: 0.35, modes: wood }, { at: 0.09, f: 293.66, len: 0.35, amp: 0.8, modes: wood }]
    : kind === 'secret' ? [{ at: 0, f: 293.66, len: 0.25, modes: wood }]
    : kind === 'hit' ? [{ at: 0, f: 140, len: 0.2, modes: [{ ratio: 1, amp: 1, tau: 0.07 }], glide: 140 / 55 }]
    : [{ at: 0, f: 880, len: 0.5, amp: 0.8, modes: glass, glide: 2 }]
  const n = Math.ceil(sr * (Math.max(...strikes.map((s) => s.at + s.len)) + 0.02))
  const d = new Float32Array(n)
  let seed = 7
  const noise = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * 2 - 1
  for (const s of strikes) {
    const i0 = Math.round(s.at * sr)
    const end = Math.min(n, i0 + Math.ceil(s.len * sr))
    for (const m of s.modes) {
      let phase = 0
      for (let i = i0; i < end; i++) {
        const t = (i - i0) / sr
        // (Its pitch falling by `glide` over its length, if it glides.)
        const f = s.f * m.ratio * (s.glide ? s.glide ** (-t / s.len) : 1)
        phase += (2 * Math.PI * f) / sr
        const shape = Math.min(1, t / 0.002) * Math.min(1, (s.len - t) / 0.03)
        d[i] += (s.amp ?? 1) * m.amp * shape * Math.exp(-t / m.tau) * Math.sin(phase)
      }
    }
    // The mallet's tap.
    const tap = 0.08
    for (let i = i0; i < Math.min(n, i0 + Math.ceil(0.006 * sr)); i++) d[i] += tap * noise() * (1 - (i - i0) / (0.006 * sr))
  }
  let peak = 0
  for (const x of d) peak = Math.max(peak, Math.abs(x))
  for (let i = 0; i < n; i++) d[i] /= peak
  return d
}

/** Noise the same each time (a sound made once, never different). */
function noiseFrom(seed: number) {
  return () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648) * 2 - 1
}

function normalised(d: Float32Array) {
  let peak = 0
  for (const x of d) peak = Math.max(peak, Math.abs(x))
  for (let i = 0; i < d.length; i++) d[i] /= peak || 1
  return d
}

/**
 * A steel trap's jaws snapping shut: the trigger's click, then 25 ms on the jaws meeting, each a crack of bright
 * noise; the steel ringing at a few out-of-tune partials (from 1.85 kHz), the high ones dying first; a dull knock
 * under the second crack (the jaws' weight); and the spring's twang after, low and wavering, dying away. Half a
 * second. Its peak is 1 (play sets the level).
 */
export function trapSamples(sr: number) {
  const n = Math.ceil(sr * 0.5)
  const d = new Float32Array(n)
  const noise = noiseFrom(11)
  // The two cracks: noise, its lows taken out (each sample less the one before), in 4 ms.
  for (const [at, amp] of [[0, 0.5], [0.025, 1]] as const) {
    const i0 = Math.round(at * sr)
    let was = 0
    for (let i = i0; i < Math.min(n, i0 + Math.ceil(0.004 * sr)); i++) {
      const x = noise()
      d[i] += amp * (x - was) * (1 - (i - i0) / (0.004 * sr))
      was = x
    }
  }
  const ring = (at: number, f: number, amp: number, tau: number, wobble = 0) => {
    const i0 = Math.round(at * sr)
    let phase = 0
    for (let i = i0; i < n; i++) {
      const t = (i - i0) / sr
      phase += (2 * Math.PI * f * (1 + wobble * Math.sin(2 * Math.PI * 9 * t))) / sr
      d[i] += amp * Math.min(1, t / 0.001) * Math.exp(-t / tau) * Math.sin(phase)
    }
  }
  // The steel, struck as the jaws meet.
  for (const [ratio, amp, tau] of [[1, 0.5, 0.12], [1.47, 0.35, 0.09], [2.09, 0.25, 0.06], [2.76, 0.18, 0.04], [3.9, 0.12, 0.025]] as const) ring(0.025, 1850 * ratio, amp, tau)
  // The jaws' weight.
  ring(0.025, 320, 0.6, 0.035)
  // The spring.
  ring(0.04, 150, 0.22, 0.14, 0.04)
  return normalised(d)
}

/**
 * A blast: a deep thump falling from 70 to 35 Hz, and a roar of noise, its top closing as it dies (a lowpass going
 * from 4 kHz to 250 Hz), with crackle in its first half second. A second and a half. Its peak is 1 (play sets the level).
 */
export function bombSamples(sr: number) {
  const len = 1.5
  const n = Math.ceil(sr * len)
  const d = new Float32Array(n)
  const noise = noiseFrom(23)
  let phase = 0
  let y = 0
  for (let i = 0; i < n; i++) {
    const t = i / sr
    // The thump.
    phase += (2 * Math.PI * 70 * 0.5 ** Math.min(1, t / 0.5)) / sr
    const thump = Math.min(1, t / 0.004) * Math.exp(-t / 0.28) * Math.sin(phase)
    // The roar: noise through a one-pole lowpass whose cutoff falls.
    const cut = 250 + 3750 * Math.exp(-t / 0.25)
    const a = 1 - Math.exp((-2 * Math.PI * cut) / sr)
    y += a * (noise() - y)
    const roar = Math.min(1, t / 0.006) * Math.exp(-t / 0.4) * y * 1.6
    // The crackle: a sharp tick now and then.
    const crackle = t < 0.6 && noise() > 0.985 ? noise() * 0.5 * (1 - t / 0.6) : 0
    d[i] = thump + roar + crackle
  }
  // At nothing by the end.
  for (let i = n - Math.ceil(0.05 * sr); i < n; i++) d[i] *= (n - i) / (0.05 * sr)
  return normalised(d)
}
