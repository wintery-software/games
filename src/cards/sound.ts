import { onAudio } from '@/components/audio'
import { bytes } from '@/layouts/files'

// The card room's sounds: recordings of real cards and clay chips on a table.
//
// The clips in public/sounds/cards are from Kenney's "Casino Audio" (kenney.nl/assets/casino-audio),
// CC0 (public domain), cut to start on the sound and made mono: card-slide (a card dealt across
// the felt), card-place (a card turned over onto it), chip-lay (a chip set on the felt), chips-stack
// (a chip set on a stack) and chips-handle (a handful of chips gathered up).
//
// Gan deng yan's trap and bomb are recordings too, all CC0, cut, made mono and evened out: trap-set (a ratchet
// strap pulled tight until it catches, BigSoundBank's "Ratchet tensioner", bigsoundbank.com/sound-1824-…),
// trap-snap (a steel trap's jaws shutting, freesound.org/s/278203, ThePriest909) and bomb (a grenade, freesound.org/s/609587,
// unfa, its harsh top taken off), and bomb-rumble (the low roll a blast leaves, a cannon's tail with only its lows kept,
// freesound.org/s/675608, craigsmith).
//
// A table's bell (turn-bell), struck twice, is a recording as well: "Ding", Nicholas Judy, in The Designer's Choice UCS
// Collection (archive.org/details/Designers-Choice-Collection-Bells), CC0; tuned down a fifth part, its harsh top off.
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
  turnBell: ['turn-bell'],
  trapSet: ['trap-set'],
  trapGem: ['trap-gem'],
  trap: ['trap-snap'],
  bomb: ['bomb'],
  bombRumble: ['bomb-rumble'],
  minionLand: ['minion-land'],
  minionHit: ['minion-hit'],
  minionDie: ['minion-die'],
  'vfx-tornado': ['vfx-tornado'],
  'vfx-frost': ['vfx-frost'],
  'vfx-fire': ['vfx-fire'],
  'vfx-lightning': ['vfx-lightning'],
  'vfx-shadow': ['vfx-shadow'],
  'vfx-light': ['vfx-light'],
  'vfx-curse': ['vfx-curse'],
  'vfx-time': ['vfx-time'],
}
type Name = keyof typeof FILES | 'coin' | 'bid0' | 'bid1' | 'bid2' | 'bid3' | `skill-${SkillSound}` | `card:${string}`

function names(stem: string, n: number) {
  return Array.from({ length: n }, (_, i) => `${stem}-${i + 1}`)
}

let ctx: AudioContext | null = null
let out: GainNode | null = null
let long: GainNode | null = null
/** The clips heard on the long recordings' own chain (see onAudio). */
const LONG: ReadonlySet<Name> = new Set<Name>(['bomb', 'bombRumble', 'minionLand', 'minionDie', 'trapGem', 'vfx-tornado', 'vfx-frost', 'vfx-fire', 'vfx-lightning', 'vfx-shadow', 'vfx-light', 'vfx-curse', 'vfx-time'])
let on = true
/** Over this the tame chain lets little through (Hz). */
const TAME_HZ = 3500
let tame: BiquadFilterNode | null = null
let wild: GainNode | null = null
/** Sounds the user picked as they are (2026-12-16: the trap's crystal, her pick): never softened further by setTame. */
const UNTAMED: ReadonlySet<Name> = new Set<Name>(['trapGem'])
/** How many want it tame now (a page and the table on it may both). */
let tamers = 0
let isTame = false

/** Every high softened still, while anything wants it (gan deng yan: no sharp sound at all); each `true` undone by a `false`. */
export function setTame(enabled: boolean) {
  tamers = Math.max(0, tamers + (enabled ? 1 : -1))
  isTame = tamers > 0
  if (tame && ctx) tame.frequency.setTargetAtTime(isTame ? TAME_HZ : 20000, ctx.currentTime, 0.02)
}
const bank = new Map<Name, AudioBuffer[]>()

export function setSound(enabled: boolean) {
  on = enabled
}

/** No bid's (and a pass's) two notes, falling a fourth (A4, then E4); a bid's, the same upwards, a note a point (E4, A4, D5). */
export const NO_BID_NOTES = [440, 329.63]
export const BID_NOTES = [329.63, 440, 587.33]
/** Each note this long after the one before (s). */
export const BID_STEP = 0.15

/** Fetches every clip now, in the background, so they are there at the first card (components/preload.ts). */
export function preloadSounds() {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  return Promise.all(Object.values(FILES).flatMap((files) => files.map((f) => bytes(`${base}/sounds/cards/${f}.mp3`).catch(() => null))))
}

/** A skill card's own recordings (gan deng yan), named for their files under sounds/cards/gandengyan/: those a table has asked for. */
const cardFiles = new Set<string>()

/** Fetches a skill card's own recordings, if not yet: those a table may play (see cardEffectSound). */
export function loadCardSounds(files: readonly string[]) {
  const fresh = files.filter((f) => !cardFiles.has(f))
  for (const f of fresh) cardFiles.add(f)
  if (ctx && bank.size) void loadCards(ctx, fresh)
}

async function loadCards(c: AudioContext, files: readonly string[]) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  await Promise.all(
    files.map(async (file) => {
      try {
        bank.set(`card:${file}`, [await c.decodeAudioData(await bytes(`${base}/sounds/cards/gandengyan/${file}.mp3`))])
      } catch {
        // (Not there: that moment is silent.)
      }
    }),
  )
}

/** A skill card's own recording, `file` (see loadCardSounds), in `inMs` ms, on the long recordings' chain. */
export function cardEffectSound(file: string, inMs = 0, gain = 0.85) {
  play(`card:${file}`, gain, inMs, true)
}

async function load(c: AudioContext) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  void loadCards(c, [...cardFiles])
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

/** Every sound playing or set to start. */
const sounding = new Set<AudioBufferSourceNode>()

/** Every sound stopped at once, those playing and those still to come (the table they belonged to gone). */
export function silence() {
  for (const src of sounding) src.stop()
  sounding.clear()
  later.clear()
}

function play(name: Name, gain = 1, inMs = 0, exact = false, rate = 1) {
  if (!on || !ctx || !out || ctx.state !== 'running') return
  const list = bank.get(name)
  if (!list?.length) return
  let i = Math.floor(Math.random() * list.length)
  if (list.length > 1 && i === last.get(name)) i = (i + 1) % list.length
  last.set(name, i)
  const src = ctx.createBufferSource()
  src.buffer = list[i]
  // A recording a little different each time, as real cards are; a chime (exact) always the same.
  src.playbackRate.value = rate * (exact ? 1 : 0.97 + Math.random() * 0.06)
  const g = ctx.createGain()
  g.gain.value = gain * (exact ? 1 : 0.85 + Math.random() * 0.15)
  const pan = ctx.createStereoPanner()
  pan.pan.value = exact ? 0 : (Math.random() - 0.5) * 0.3
  src.connect(g).connect(pan).connect(UNTAMED.has(name) && wild ? wild : (LONG.has(name) || name.startsWith('card:')) && long ? long : out)
  const at = ctx.currentTime + Math.max(0, inMs / 1000 - (ctx.outputLatency || 0))
  src.start(at)
  sounding.add(src)
  if (inMs > 0) later.set(src, at)
  src.onended = () => {
    sounding.delete(src)
    later.delete(src)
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

/** The table's bell, struck twice: the player's turn. */
export function turnBellSound(inMs = 0) {
  play('turnBell', 0.45, inMs, true)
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

/** A trap laid: its spring pulled open until it catches, in `inMs` ms. */
export function trapSetSound(inMs = 0) {
  play('trapSet', 0.5, inMs)
}

/** A trap's crystal lit on its player's mark: glass wind chimes, short (the user's pick, as it is), in `inMs` ms. */
export function trapGemSound(inMs = 0) {
  play('trapGem', 0.5, inMs)
}

/** A trap sprung: a trap's jaws snapping shut, one short snap, in `inMs` ms. */
export function trapSound(inMs = 0) {
  play('trap', 0.6, inMs)
}

/**
 * A bomb landing: a grenade going off, loud, and a low roll that goes on after it, in `inMs` ms (as it lands). The stronger
 * (`power`: 1 and up, see bombPower), the louder, the deeper, and the longer it rolls on.
 */
export function bombSound(inMs = 0, power = 1) {
  const more = power - 1
  play('bomb', 0.95 * (1 + 0.3 * more), inMs, false, 1 - 0.1 * more)
  play('bombRumble', 0.85 * (1 + 0.35 * more), inMs + 90, false, 1 - 0.16 * more)
  // (Rolling on, an octave or so down.)
  if (more > 0) play('bombRumble', 0.85 * Math.min(1, more), inMs + 420, false, 0.72 - 0.1 * more)
}

/** A skill card's effect (gan deng yan's vfx kinds): a rise, a strike and a tail, recorded and layered, in `inMs` ms (as it rises). */
export function vfxSound(kind: 'tornado' | 'frost' | 'fire' | 'lightning' | 'shadow' | 'light' | 'curse' | 'time' | 'paradox', inMs = 0) {
  // (A paradox has none of its own yet.)
  play(`vfx-${kind === 'paradox' ? 'time' : kind}`, 0.8, inMs)
}

/** A minion struck: a soft, heavy thump, in `inMs` ms. */
export function minionHitSound(inMs = 0) {
  play('minionHit', 0.6, inMs)
}

/** A minion gone: stone crumbling and settling, in `inMs` ms. */
export function minionDieSound(inMs = 0) {
  play('minionDie', 0.6, inMs)
}

/** A minion thrown down on its place: a heavy thud, sand kicked up and settling, in `inMs` ms (as it lands). */
export function minionLandSound(inMs = 0) {
  play('minionLand', 0.8, inMs)
}

function coinBuffer(c: AudioContext, variant: number) {
  return buffer(c, coinSamples(c.sampleRate, variant))
}

function buffer(c: AudioContext, d: Float32Array) {
  const b = c.createBuffer(1, d.length, c.sampleRate)
  b.getChannelData(0).set(d)
  return b
}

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
 * minion struck (`hit`) or gone (`die`). (A trap laid or sprung, and a bomb, are recordings: trapSetSound, trapSound, bombSound.)
 */
export const SKILL_SOUNDS = ['spell', 'minion', 'hit', 'die'] as const
export type SkillSound = (typeof SKILL_SOUNDS)[number]

/**
 * A skill card's sound, made as the bids' are, of struck bars and bells: a spell, three glass notes rising
 * (C6 E6 G6); a minion, a low wooden bar and its fifth (G3, D4); a strike, a thud whose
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

// (Last in the file: where the site's context is there already, the sounds are made at once, and all they use must be set by then.)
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
      wet.gain.value = 0.04
      // Every clip a little softer at the top (the user's ear: no sharp highs, little echo).
      const soft = c.createBiquadFilter()
      soft.type = 'highshelf'
      soft.frequency.value = 6000
      soft.gain.value = -4
      // A game may ask for every high quieter still (setTame): gan deng yan, the user's ear, no sharp sound at all.
      tame = c.createBiquadFilter()
      tame.type = 'lowpass'
      tame.frequency.value = isTame ? TAME_HZ : 20000
      tame.Q.value = 0.5
      soft.connect(tame).connect(c.destination)
      // The sounds the user picked as they are, which the tame chain leaves alone (UNTAMED).
      wild = c.createGain()
      wild.gain.value = 0.9
      const wildSoft = c.createBiquadFilter()
      wildSoft.type = 'highshelf'
      wildSoft.frequency.value = 6000
      wildSoft.gain.value = -4
      wild.connect(wildSoft).connect(c.destination)
      out.connect(comp)
      out.connect(room).connect(wet).connect(comp)
      comp.connect(soft)
      // The long recordings (an effect, a bomb, a minion landing, a trap's banner) on a chain of their own: a card
      // laid or a pass heard over one does not press it down, and it plays out whole. Only its own peaks are held.
      const longComp = c.createDynamicsCompressor()
      longComp.threshold.value = -6
      longComp.ratio.value = 4
      longComp.attack.value = 0.003
      longComp.release.value = 0.5
      long = c.createGain()
      long.gain.value = 0.9
      const longWet = c.createGain()
      longWet.gain.value = 0.04
      const longRoom = c.createConvolver()
      longRoom.buffer = room.buffer
      long.connect(longComp)
      long.connect(longRoom).connect(longWet).connect(longComp)
      longComp.connect(soft)
      if (!bank.size) void load(c)
      // (Made one at a time, after the tap that started the sound, which they held up.)
      if (!bank.has('coin')) {
        const coins: AudioBuffer[] = []
        bank.set('coin', coins)
        for (const v of [0, 1, 2]) setTimeout(() => coins.push(coinBuffer(c, v)))
      }
      for (const n of [0, 1, 2, 3] as const) if (!bank.has(`bid${n}`)) setTimeout(() => bank.set(`bid${n}`, [buffer(c, bidSamples(c.sampleRate, n))]))
      for (const k of SKILL_SOUNDS) if (!bank.has(`skill-${k}`)) setTimeout(() => bank.set(`skill-${k}`, [buffer(c, skillSamples(c.sampleRate, k))]))
    },
    () => {
      ctx = null
      out = null
      long = null
      tame = null
      wild = null
    },
  )
