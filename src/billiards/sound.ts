import { askedAt, onAudio, wake } from '@/components/audio'
import { bytes } from '@/layouts/files'

// Recorded table sounds: ball on ball, cushion, pocket and the cue tip.
//
// The clips in public/sounds are cut from CC0 (public domain) recordings on Freesound:
// ball-1, ball-2: 763603 "Pool Ball Strike" by ChloePieterse. ball-3: 539854 "billiard ball clack"
// by Za-Games. cushion: 42364 "pool-ball-bounce-off-rail" and cue: 42365 "pool-ball-strike" by
// mccarthy@bedmas.com. pocket-1, pocket-2: 763601 "Pool Ball Sinking" by ChloePieterse.
// The crowd, also CC0 on Freesound: aww: 124996 "aww.wav" by phmiller42 (a small audience's
// pity moan). cheer: 333404 "Cheer 2.wav" by jayfrosting (a small audience cheering). From the
// same audience, cut to their first seconds: boo-1, boo-2, boo-3: 333391 "Boo 1 very angry",
// 333388 "Boo 4 disapproval", 333390 "Boo 2 disgusted"; jeer-1, jeer-2: 333393 "Boo 5 only a
// couple people", 333389 "Boo 3 surprised"; nice-1, nice-2: 333414 "Murmur 3 approval" (its first
// 2.6 seconds), 333418 "Woo 1 just guys".
//
// They play through the site's one audio context (audio.ts), which a gesture starts.

type Kind = 'ball' | 'cushion' | 'pocket' | 'cue'

// Each list runs from the softest recording to the loudest (measured: ball-2 peaks at -7 dB,
// ball-1 at -1 dB, ball-3 is the densest; pocket-1 is a short drop, pocket-2 a long rattle).
const FILES: Record<Kind, string[]> = {
  ball: ['ball-2', 'ball-1', 'ball-3'],
  cushion: ['cushion'],
  pocket: ['pocket-1', 'pocket-2'],
  cue: ['cue'],
}

/** Which recording a hit of strength `k` (0 to 1) uses: a soft hit the soft one, a hard hit the loud one, with a little overlap. */
function pick(n: number, k: number) {
  if (n === 1) return 0
  const at = k * (n - 1) + (Math.random() - 0.5) * 0.6
  return Math.max(0, Math.min(n - 1, Math.round(at)))
}

/**
 * A pot at this speed (mm/s, as the ball enters the pocket) sounds in full; the long rattle plays
 * from POT_RATTLE of it (about 4,800 mm/s: a full-ball pot at three quarters of the cue's power
 * or more). Half power once gave the rattle almost every time.
 */
const POT_FULL = 6000
const POT_RATTLE = 0.8

let ctx: AudioContext | null = null
let out: AudioNode | null = null
let clips: Partial<Record<Kind, AudioBuffer[]>> = {}
type Crowd = 'aww' | 'cheer' | 'boo' | 'jeer' | 'nice'
/** Each reaction's recordings: one of them, never the same twice running when there are more. */
const CROWD: Record<Crowd, string[]> = { aww: ['aww'], cheer: ['cheer'], boo: ['boo-1', 'boo-2', 'boo-3'], jeer: ['jeer-1', 'jeer-2'], nice: ['nice-1', 'nice-2'] }
const crowd: Partial<Record<Crowd, AudioBuffer[]>> = {}
const lastTake: Partial<Record<Crowd, number>> = {}
/** Table sounds and the crowd off. */
let muted = false
let musicOff = false
let voices = 0
// Hits in one physics frame arrive together: up to three of a kind play at once, a few ms apart.
const last: Record<Kind, { t: number; n: number }> = { ball: { t: 0, n: 0 }, cushion: { t: 0, n: 0 }, pocket: { t: 0, n: 0 }, cue: { t: 0, n: 0 } }

// Background music: media/caromhall.m4a, cut by scripts/music.mjs into parts of a few seconds each
// (public/music, AAC, with Opus copies for browsers without AAC). Decoded whole, the 111 s would be
// 41 MB of samples, and more than twice that while decoding: enough, on top of the table's picture,
// for iOS to end the page. So only the part playing and the next are decoded, and the parts are
// played one after another by the same context as the table sounds, each mixed into the next over
// the little each runs past its end. (Played by a media element instead, which decodes as it goes,
// the music would be the phone's "now playing", on its lock screen.) The game page starts it from
// its start button, a real gesture.
const MUSIC = { parts: 8, length: 13.940655, overlap: 0.1 }
const MUSIC_LOOP = MUSIC.parts * MUSIC.length
let wantMusic = false
let musicOn = false
/** Playing: the context's time the track's start was at. */
let musicZero = 0
/** Stopped: how far into the track it was. */
let musicAt = 0
let musicGain: GainNode | null = null
let musicTimer = 0
/** Each stop makes the decoding under way for the last play come to nothing. */
let musicRun = 0
/** The parts decoded (by their count from the track's start, on through each loop), and their sources. */
const parts = new Map<number, Promise<AudioBuffer | null>>()
const partSources = new Map<number, AudioBufferSourceNode>()

/** Table sounds and the crowd. */
export function setEffects(on: boolean) {
  muted = !on
}

export function setMusic(on: boolean) {
  musicOff = !on
  syncMusic()
}

/** The music's parts, in the format this browser should decode first, then the other. */
function partFiles(n: number) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  const probe = document.createElement('audio')
  const aacFirst = probe.canPlayType('audio/mp4; codecs="mp4a.40.2"') || !probe.canPlayType('audio/webm; codecs="opus"')
  return (aacFirst ? ['m4a', 'webm'] : ['webm', 'm4a']).map((ext) => `${base}/music/caromhall-${n % MUSIC.parts}.${ext}`)
}

/** Starts downloading the music, so it is ready when the game starts (the files only: small). */
export function preloadMusic() {
  if (typeof window === 'undefined') return
  for (let n = 0; n < MUSIC.parts; n++) bytes(partFiles(n)[0]).catch(() => {})
}

/** Plays background music, fading in, until the returned function stops it. */
export function enableMusic() {
  preloadMusic()
  wantMusic = true
  document.addEventListener('visibilitychange', syncMusic)
  syncMusic()
  return () => {
    wantMusic = false
    document.removeEventListener('visibilitychange', syncMusic)
    syncMusic()
  }
}

/** Part `k` (counted on through every loop), decoded: once, and let go once it has played. */
function part(c: AudioContext, k: number) {
  let p = parts.get(k)
  if (!p) {
    const [first, second] = partFiles(k)
    p = bytes(first)
      .then((b) => c.decodeAudioData(b))
      .catch(() => bytes(second).then((b) => c.decodeAudioData(b)))
      .catch(() => null)
    parts.set(k, p)
  }
  return p
}

/** Puts part `k` on: from where the track is now if it should be playing already, mixed in and out over its overlaps. */
function playPart(c: AudioContext, k: number, buffer: AudioBuffer) {
  const { length, overlap } = MUSIC
  const from = musicZero + k * length - overlap
  const to = musicZero + (k + 1) * length + overlap
  const now = c.currentTime
  if (now >= to - overlap) return
  const src = c.createBufferSource()
  src.buffer = buffer
  const env = c.createGain()
  if (k > 0 && now < from + overlap) {
    env.gain.setValueAtTime(0, from)
    env.gain.linearRampToValueAtTime(1, from + 2 * overlap)
  }
  env.gain.setValueAtTime(1, to - 2 * overlap)
  env.gain.linearRampToValueAtTime(0, to)
  src.connect(env).connect(musicGain!)
  src.start(Math.max(now, from), Math.max(0, now - from))
  src.stop(to)
  src.onended = () => {
    env.disconnect()
    if (partSources.get(k) === src) partSources.delete(k)
    parts.delete(k)
  }
  partSources.set(k, src)
}

/** While the music plays: the part now and the next are on, or being decoded to be. */
function keepPlaying() {
  if (!ctx || !musicOn) return
  const c = ctx
  const run = musicRun
  const now = Math.floor((c.currentTime - musicZero) / MUSIC.length)
  for (const k of [now, now + 1]) {
    if (partSources.has(k)) continue
    void part(c, k).then((buffer) => {
      if (buffer && run === musicRun && musicOn && !partSources.has(k)) playPart(c, k, buffer)
    })
  }
}

function syncMusic() {
  if (!ctx) return
  const c = ctx
  const on = wantMusic && !musicOff && document.visibilityState === 'visible' && c.state === 'running'
  if (on === musicOn) return
  musicOn = on
  musicRun++
  if (!on) {
    musicAt = (((c.currentTime - musicZero) % MUSIC_LOOP) + MUSIC_LOOP) % MUSIC_LOOP
    clearInterval(musicTimer)
    for (const src of partSources.values()) src.stop()
    partSources.clear()
    parts.clear()
    return
  }
  if (!musicGain) {
    musicGain = c.createGain()
    musicGain.connect(c.destination)
  }
  // On from where it was left, once its part is decoded, fading in.
  const run = musicRun
  const k = Math.floor(musicAt / MUSIC.length)
  void part(c, k).then(() => {
    if (run !== musicRun) return
    musicZero = c.currentTime - musicAt
    const g = musicGain!.gain
    g.cancelScheduledValues(c.currentTime)
    g.setValueAtTime(0, c.currentTime)
    g.linearRampToValueAtTime(0.3, c.currentTime + 3)
    keepPlaying()
    musicTimer = window.setInterval(keepPlaying, 500)
  })
}

/** A master chain: a compressor so a busy break never clips. */
function makeOut(c: BaseAudioContext) {
  const gain = c.createGain()
  gain.gain.value = 0.9
  const comp = c.createDynamicsCompressor()
  comp.threshold.value = -12
  comp.knee.value = 8
  comp.ratio.value = 4
  comp.attack.value = 0.001
  comp.release.value = 0.1
  gain.connect(comp).connect(c.destination)
  return gain
}

/** Fetches every clip and the music now, in the background, so they are there when the game starts (components/preload.ts). */
export function preloadSounds() {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  const files = [...Object.values(FILES).flatMap((names) => names.map((n) => `${base}/sounds/${n}.wav`)), ...Object.values(CROWD).flatMap((names) => names.map((n) => `${base}/sounds/${n}.mp3`))]
  preloadMusic()
  return Promise.all(files.map((f) => bytes(f).catch(() => null)))
}

async function load(c: AudioContext) {
  const base = import.meta.env.BASE_URL.replace(/\/$/, '')
  await Promise.all([
    ...(Object.keys(FILES) as Kind[]).map(async (kind) => {
      const bufs = await Promise.all(
        FILES[kind].map(async (name) => {
          return c.decodeAudioData(await bytes(`${base}/sounds/${name}.wav`))
        }),
      )
      clips = { ...clips, [kind]: bufs }
    }),
    ...(Object.keys(CROWD) as Crowd[]).map(async (name) => {
      crowd[name] = await Promise.all(
        CROWD[name].map(async (file) => {
          return c.decodeAudioData(await bytes(`${base}/sounds/${file}.mp3`))
        }),
      )
    }),
  ])
}

/**
 * The people round the table: one reaction at a time, a moment after what they react to. Each
 * clip ends in a long fade, and the hall (a reverb) carries on a moment after it; a reaction cut
 * short by the next fades out over CROWD_OUT_S seconds.
 */
const CROWD_OUT_S = 0.6
let crowdVoice: { src: AudioBufferSourceNode; gain: GainNode } | null = null
let hall: { input: GainNode } | null = null

/** A hall's reverb: a burst of noise dying away over about two seconds, a little of it mixed in. */
function makeHall(c: AudioContext, to: AudioNode) {
  const len = Math.round(c.sampleRate * 2.2)
  const ir = c.createBuffer(2, len, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = ir.getChannelData(ch)
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp((-i / c.sampleRate) * 3.2)
  }
  const verb = c.createConvolver()
  verb.buffer = ir
  const wet = c.createGain()
  wet.gain.value = 0.22
  const input = c.createGain()
  input.connect(to)
  input.connect(verb).connect(wet).connect(to)
  return { input }
}

function cheerOrSigh(name: Crowd, delay: number, level: number) {
  if (!ctx || !out || muted || ctx.state !== 'running') return
  const takes = crowd[name]
  if (!takes?.length) return
  let take = Math.floor(Math.random() * takes.length)
  if (takes.length > 1 && take === lastTake[name]) take = (take + 1 + Math.floor(Math.random() * (takes.length - 1))) % takes.length
  lastTake[name] = take
  const buf = takes[take]
  const now = ctx.currentTime
  if (crowdVoice) {
    const { src, gain } = crowdVoice
    gain.gain.cancelScheduledValues(now)
    gain.gain.setValueAtTime(gain.gain.value, now)
    gain.gain.linearRampToValueAtTime(0, now + CROWD_OUT_S)
    src.stop(now + CROWD_OUT_S)
  }
  hall ??= makeHall(ctx, out)
  const src = ctx.createBufferSource()
  src.buffer = buf
  src.playbackRate.value = 0.97 + Math.random() * 0.06
  const gain = ctx.createGain()
  gain.gain.value = level
  src.connect(gain).connect(hall.input)
  const voice = { src, gain }
  src.onended = () => {
    src.disconnect()
    if (crowdVoice === voice) crowdVoice = null
  }
  crowdVoice = voice
  src.start(now + delay)
}

/**
 * Starts audio if it is not running (the site's one context, audio.ts): from a user gesture, as the
 * start button. Every gesture on the page tries too, and again after iOS stops it.
 */
export function unlock() {
  if (typeof window === 'undefined') return
  wake()
  syncMusic()
}

// On each context: the table's chain, music that follows it (on while it runs, off while iOS
// suspends it), and the clips decoded once. As it goes, the music stops where it is.
if (typeof window !== 'undefined')
  onAudio(
    (c) => {
      ctx = c
      out = makeOut(c)
      hall = null
      crowdVoice = null
      musicGain = null
      c.addEventListener('statechange', syncMusic)
      if (!clips.ball) void load(c)
    },
    () => {
      syncMusic()
      ctx = null
      out = null
    },
  )

/**
 * Plays one clip. `v` is how hard the hit was, 0 to 1: it sets the level, and a soft hit also
 * loses its top end, the way a gentle touch of two balls is duller than a hard one.
 */
function play(kind: Kind, v: number) {
  if (!ctx || !out || muted) return
  // A gesture that just asked the context to start may still be waiting for it: sounds made
  // then (the cue on the finger that let go of the power slider) start with it.
  if (ctx.state !== 'running' && performance.now() - askedAt() > 500) return
  const bufs = clips[kind]
  if (!bufs?.length || voices > 12) return
  const at = last[kind]
  if (ctx.currentTime - at.t > 0.012) {
    at.t = ctx.currentTime
    at.n = 0
  }
  if (at.n >= 3) return
  const now = ctx.currentTime + at.n * 0.006
  at.n++

  const k = Math.max(0, Math.min(1, v))
  const src = ctx.createBufferSource()
  // The long rattle only for a hard pot (see POT_RATTLE); the rest drop in with the short knock.
  src.buffer = bufs[kind === 'pocket' ? (k > POT_RATTLE + (Math.random() - 0.5) * 0.08 ? 1 : 0) : pick(bufs.length, k)]
  const tone = ctx.createBiquadFilter()
  tone.type = 'lowpass'
  tone.Q.value = 0.5
  const gain = ctx.createGain()
  if (kind === 'pocket') {
    // A ball that rolls in drops with a dull, short knock; a hard pot rings and rattles. Slower
    // also sounds a touch lower and heavier.
    src.playbackRate.value = 0.86 + 0.16 * k + Math.random() * 0.06
    tone.frequency.value = 600 + 19000 * Math.pow(k, 1.6)
    gain.gain.setValueAtTime(0.12 + 0.78 * Math.pow(k, 0.7), now)
    gain.gain.setTargetAtTime(0, now + 0.08 + 0.5 * k, 0.06 + 0.12 * k)
  } else {
    src.playbackRate.value = 0.94 + Math.random() * 0.12
    tone.frequency.value = 1800 + 18000 * Math.pow(k, 1.4)
    gain.gain.value = 0.08 + 0.92 * Math.pow(k, 0.8)
  }
  src.connect(tone).connect(gain).connect(out)
  voices++
  src.onended = () => {
    voices--
    src.disconnect()
  }
  src.start(now)
}

export const sound = {
  ball: (speed: number) => speed > 30 && play('ball', speed / 4000),
  cushion: (speed: number) => speed > 60 && play('cushion', speed / 4000),
  /** `speed`: the ball's as it enters the pocket, mm/s. */
  pocket: (speed: number) => play('pocket', speed / POT_FULL),
  cue: (power: number) => play('cue', 0.25 + 0.75 * power),
  /** The cue ball went down. */
  aww: () => cheerOrSigh('aww', 0.25, 0.75),
  /** Somebody at this screen won. */
  cheer: () => cheerOrSigh('cheer', 0.1, 0.8),
  /** Nobody at this screen won: the computer or the other player online did. */
  boo: () => cheerOrSigh('boo', 0.2, 0.8),
  /** A big mistake by either player: the cue ball down, or the black 8 down too early. */
  jeer: () => cheerOrSigh('jeer', 0.35, 0.7),
  /** A good shot by either player: two balls or more in one shot, or a fourth ball in a row. Quieter than a win. */
  nice: () => cheerOrSigh('nice', 0.15, 0.6),
}
