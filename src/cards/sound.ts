import { onAudio } from '@/components/audio'
import { bytes } from '@/layouts/files'

// The card room's sounds: recordings of real cards and clay chips on a table.
//
// The clips in public/sounds/cards are from Kenney's "Casino Audio" (kenney.nl/assets/casino-audio),
// CC0 (public domain), cut to start on the sound and made mono: card-slide (a card dealt across
// the felt), card-place (a card turned over onto it), chip-lay (a chip set on the felt), chips-stack
// (a chip set on a stack) and chips-handle (a handful of chips gathered up).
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
type Name = keyof typeof FILES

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
    (Object.keys(FILES) as Name[]).map(async (name) => {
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

function play(name: Name, gain = 1) {
  if (!on || !ctx || !out || ctx.state !== 'running') return
  const list = bank.get(name)
  if (!list?.length) return
  let i = Math.floor(Math.random() * list.length)
  if (list.length > 1 && i === last.get(name)) i = (i + 1) % list.length
  last.set(name, i)
  const src = ctx.createBufferSource()
  src.buffer = list[i]
  src.playbackRate.value = 0.97 + Math.random() * 0.06
  const g = ctx.createGain()
  g.gain.value = gain * (0.85 + Math.random() * 0.15)
  const pan = ctx.createStereoPanner()
  pan.pan.value = (Math.random() - 0.5) * 0.3
  src.connect(g).connect(pan).connect(out)
  src.start()
}

/** A card dealt across the felt, turned onto it, or a play's cards set down on it (one sound for them all). */
export function cardSound(kind: 'deal' | 'flip' | 'play') {
  if (kind === 'play') play('flip', 0.7)
  else play(kind, kind === 'deal' ? 0.75 : 0.8)
}

/** One chip set down (1), set on a stack (2), or a handful swept up (3). */
export function chipSound(kind: 1 | 2 | 3) {
  play(`chip${kind}`, kind === 3 ? 0.85 : 0.9)
}
