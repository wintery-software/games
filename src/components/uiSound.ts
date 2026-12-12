// The menus' sounds, made as they play. Going about the menus is the taps of a phone's keyboard,
// short, dry and soft; opening something is a chord, with a large quiet room after it.
//
// - move: focus steps to the next thing, or another game is picked: a letter key;
// - back: a step back: the delete key, the same tap a little lower;
// - confirm: something opened: a rising chord with a breath of air under it.
//
// They play through the site's one audio context (audio.ts), started at the page's first press or
// key, a moment before the first sound: a sound device can take a while to wake.

import { onAudio, wake } from '@/components/audio'

export type UiSound = 'move' | 'confirm' | 'back'

let out: GainNode | null = null
let wet: GainNode | null = null


/** The hall's two ears, worked out once for a sample rate (see prepareUiSound). */
let hall: { sr: number; ears: Float32Array<ArrayBuffer>[] } | null = null

/** A large, soft room: two seconds of tail, its top dulled, the two ears a little apart. */
function hallEars(sr: number) {
  if (hall?.sr === sr) return hall.ears
  const len = Math.ceil(sr * 2.2)
  const pre = Math.floor(sr * 0.02)
  const ears = [0, 1].map(() => {
    const d = new Float32Array(len)
    let y = 0
    for (let i = pre; i < len; i++) {
      const t = (i - pre) / sr
      // Dulled as it dies: the lowpass closes with time.
      const k = 0.55 * Math.exp(-t * 1.6) + 0.06
      y += k * (Math.random() * 2 - 1 - y)
      d[i] = y * Math.exp(-t * 2.6) * (1 - Math.exp(-t * 60)) * 0.6
    }
    return d
  })
  hall = { sr, ears }
  return ears
}

/**
 * Works out the hall ahead, while the page is idle (components/preload.ts), at the rate a phone's and
 * most computers' audio runs at: made at the first press instead, it held that press's frame back.
 */
export function prepareUiSound() {
  hallEars(48000)
}

function hallResponse(c: AudioContext) {
  const ears = hallEars(c.sampleRate)
  const b = c.createBuffer(2, ears[0].length, c.sampleRate)
  ears.forEach((d, i) => b.copyToChannel(d, i))
  // Kept by the convolver now: this copy is let go.
  hall = null
  return b
}

/**
 * A soft tone at `f` Hz from `t0`: a sine with a little of its octave, up in `attack` s and dying over
 * `decay` s, into the dry mix and `room` of it into the hall.
 */
function tone(c: AudioContext, f: number, t0: number, gain: number, attack: number, decay: number, room: number, pan = 0) {
  const o = c.createOscillator()
  o.type = 'sine'
  o.frequency.value = f
  const o2 = c.createOscillator()
  o2.type = 'sine'
  o2.frequency.value = f * 2.003
  const g2 = c.createGain()
  g2.gain.value = 0.18
  const env = c.createGain()
  env.gain.setValueAtTime(0, t0)
  env.gain.linearRampToValueAtTime(gain, t0 + attack)
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + attack + decay)
  const p = c.createStereoPanner()
  p.pan.value = pan
  o.connect(env)
  o2.connect(g2).connect(env)
  env.connect(p)
  p.connect(out!)
  const send = c.createGain()
  send.gain.value = room
  p.connect(send).connect(wet!)
  const end = t0 + attack + decay + 0.05
  o.start(t0)
  o2.start(t0)
  o.stop(end)
  o2.stop(end)
}

/** Air: noise through a band that sweeps from `f0` to `f1` Hz over `secs`, swelling and fading. */
function air(c: AudioContext, t0: number, secs: number, f0: number, f1: number, gain: number, room: number) {
  const n = Math.ceil(c.sampleRate * secs)
  const buf = c.createBuffer(1, n, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
  const src = c.createBufferSource()
  src.buffer = buf
  const bp = c.createBiquadFilter()
  bp.type = 'bandpass'
  bp.Q.value = 0.9
  bp.frequency.setValueAtTime(f0, t0)
  bp.frequency.exponentialRampToValueAtTime(f1, t0 + secs)
  const env = c.createGain()
  env.gain.setValueAtTime(0, t0)
  env.gain.linearRampToValueAtTime(gain, t0 + secs * 0.55)
  env.gain.linearRampToValueAtTime(0, t0 + secs)
  src.connect(bp).connect(env)
  env.connect(out!)
  const send = c.createGain()
  send.gain.value = room
  env.connect(send).connect(wet!)
  src.start(t0)
}

/**
 * A key of a phone's keyboard: one short, dry tap, as of a small plastic key: no pitch to it, no
 * ring after it and no room round it; soft, its top rolled off. `v` sets how high it sits (1 for a
 * letter key).
 */
function tap(c: AudioContext, t0: number, v: number) {
  const soft = c.createBiquadFilter()
  soft.type = 'lowpass'
  soft.frequency.value = 3800
  soft.Q.value = 0.5
  soft.connect(out!)

  // The click: noise through a broad band, gone in a few hundredths of a second.
  const n = Math.ceil(c.sampleRate * 0.04)
  const buf = c.createBuffer(1, n, c.sampleRate)
  const d = buf.getChannelData(0)
  for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1
  const click = c.createBufferSource()
  click.buffer = buf
  const band = c.createBiquadFilter()
  band.type = 'bandpass'
  band.frequency.value = 1700 * v
  band.Q.value = 1.1
  const clickEnv = c.createGain()
  clickEnv.gain.setValueAtTime(0, t0)
  clickEnv.gain.linearRampToValueAtTime(0.32, t0 + 0.0008)
  clickEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.022)
  click.connect(band).connect(clickEnv).connect(soft)
  click.start(t0)

  // The key's body under it: a moment of something lower, so it is a tap and not a hiss.
  const body = c.createOscillator()
  body.type = 'sine'
  body.frequency.setValueAtTime(420 * v, t0)
  body.frequency.exponentialRampToValueAtTime(260 * v, t0 + 0.02)
  const bodyEnv = c.createGain()
  bodyEnv.gain.setValueAtTime(0, t0)
  bodyEnv.gain.linearRampToValueAtTime(0.09, t0 + 0.001)
  bodyEnv.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.03)
  body.connect(bodyEnv).connect(soft)
  body.start(t0)
  body.stop(t0 + 0.04)
}

let last = 0

export function uiSound(kind: UiSound) {
  const c = wake()
  if (!c || !out) return
  const t = c.currentTime + 0.01
  // (Many moves at once, as a held key repeats, sound as one.)
  if (kind === 'move' && t - last < 0.045) return
  last = t
  const v = 1 + (Math.random() - 0.5) * 0.02
  switch (kind) {
    case 'move':
      tap(c, t, v)
      break
    case 'back':
      tap(c, t, 0.78 * v)
      break
    case 'confirm':
      // E major, rising: E5, B5, E6, G♯6, each a little after the last; air rising under them.
      ;[659.3, 987.8, 1318.5, 1661.2].forEach((f, i) => tone(c, f, t + i * 0.045, 0.07 - i * 0.008, 0.012, 1.1 - i * 0.12, 0.55, (i - 1.5) * 0.12))
      tone(c, 329.6, t, 0.05, 0.03, 0.9, 0.5)
      air(c, t, 0.5, 500, 5000, 0.025, 0.6)
      break
  }
}

// A chain of its own on each of the site's audio contexts (audio.ts).
if (typeof window !== 'undefined')
  onAudio(
    (c) => {
      const comp = c.createDynamicsCompressor()
      comp.threshold.value = -18
      comp.ratio.value = 2.5
      comp.connect(c.destination)
      out = c.createGain()
      out.gain.value = 0.8
      out.connect(comp)
      const hall = c.createConvolver()
      hall.buffer = hallResponse(c)
      wet = c.createGain()
      wet.gain.value = 0.8
      wet.connect(hall).connect(comp)
    },
    () => {
      out = wet = null
    },
  )
