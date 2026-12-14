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
// round is quick and it is heard often; and dou dizhu's bids (bidSamples), clean electronic chimes, a
// beep a point rising, and two falling for no bid.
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
type Name = keyof typeof FILES | 'coin' | 'bid0' | 'bid1' | 'bid2' | 'bid3'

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
  src.start(ctx.currentTime + Math.max(0, inMs / 1000 - (ctx.outputLatency || 0)))
}

/** A card dealt across the felt, turned onto it, or a play's cards set down on it (one sound for them all), in `inMs` ms. */
export function cardSound(kind: 'deal' | 'flip' | 'play', inMs = 0) {
  if (kind === 'play') play('flip', 0.7, inMs)
  else play(kind, kind === 'deal' ? 0.75 : 0.8, inMs)
}

/** One chip set down (1), set on a stack (2), or a handful swept up (3), in `inMs` ms. */
export function chipSound(kind: 1 | 2 | 3, inMs = 0) {
  play(`chip${kind}`, kind === 3 ? 0.85 : 0.9, inMs)
}

/** The player's own hand or deal won: two small coins, one just after the other. */
export function winSound() {
  play('coin', 0.1)
}

/** A bid of `points` (1 to 3; 0, no bid), as it shows on the table: see bidSamples. */
export function bidSound(points: number, inMs = 0) {
  const n = Math.max(0, Math.min(3, Math.round(points))) as 0 | 1 | 2 | 3
  play(`bid${n}`, n ? 0.2 : 0.22, inMs, true)
}

function coinBuffer(c: AudioContext, variant: number) {
  return buffer(c, coinSamples(c.sampleRate, variant))
}

function buffer(c: AudioContext, d: Float32Array) {
  const b = c.createBuffer(1, d.length, c.sampleRate)
  b.getChannelData(0).set(d)
  return b
}

/** A bid's beeps, BID_STEP s apart: their pitches (Hz), rising (A5, C♯6, E6: a major chord going up). */
export const BID_NOTES = [880, 1108.73, 1318.51]
export const BID_STEP = 0.11
/** No bid's two beeps, falling a fifth (D5, then G4), NO_BID_STEP s apart. */
export const NO_BID_NOTES = [587.33, 392]
export const NO_BID_STEP = 0.13

/**
 * A bid's chime: a beep a point (1 to 3), each a clean tone (a sine with a little of its octave) with a
 * 4 ms onset, falling away over 90 ms, each higher than the one before (BID_NOTES). No bid (0): two
 * duller beeps (a sine with a soft third harmonic: a triangle's, its top taken off), 100 ms each, the
 * second a fifth below the first (NO_BID_NOTES). Its peak is 1 (play sets the level).
 */
export function bidSamples(sr: number, points: number) {
  const no = points <= 0
  const notes = no ? NO_BID_NOTES : BID_NOTES.slice(0, Math.min(3, points))
  const step = no ? NO_BID_STEP : BID_STEP
  const len = no ? 0.1 : 0.09
  const partials = no
    ? [
        { ratio: 1, amp: 1 },
        { ratio: 3, amp: 0.08 },
      ]
    : [
        { ratio: 1, amp: 1 },
        { ratio: 2, amp: 0.12 },
      ]
  const n = Math.ceil(sr * (step * (notes.length - 1) + len + 0.01))
  const d = new Float32Array(n)
  notes.forEach((f, k) => {
    const i0 = Math.round(k * step * sr)
    const end = Math.min(n, i0 + Math.ceil(len * sr))
    for (let i = i0; i < end; i++) {
      const t = (i - i0) / sr
      // In over 4 ms (no click), then a chime's falling away, or no bid's flat beep let go over its last
      // half; both at nothing by the end.
      const out = Math.min(1, (len - t) / (len / 2)) ** 2
      const env = Math.min(1, t / 0.004) * (no ? out : Math.exp(-t / 0.035) * Math.min(1, (len - t) / 0.02))
      let v = 0
      for (const p of partials) v += p.amp * Math.sin((2 * Math.PI * f * p.ratio * (i - i0)) / sr)
      d[i] += env * v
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
