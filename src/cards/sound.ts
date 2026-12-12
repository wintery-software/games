// The card room's sounds, made by code: a card sliding out of the shoe across the felt, a card
// snapped over, and clay chips clicking onto each other and clattering into a stack.
//
// Each is a few short buffers of samples, made once with a little variation, so no two deals sound
// quite alike. Browsers start audio only after a gesture: `armSound` waits for the first.

let ctx: AudioContext | null = null
let out: GainNode | null = null
let on = true
const bank = new Map<string, AudioBuffer[]>()

export function setSound(enabled: boolean) {
  on = enabled
}

/** Starts audio on the page's first touch, click or key. */
export function armSound() {
  const start = () => {
    if (!ctx) {
      ctx = new AudioContext()
      const comp = ctx.createDynamicsCompressor()
      comp.threshold.value = -14
      comp.ratio.value = 4
      out = ctx.createGain()
      out.gain.value = 0.8
      out.connect(comp).connect(ctx.destination)
      make(ctx)
    }
    void ctx.resume()
  }
  for (const ev of ['pointerdown', 'keydown'] as const) addEventListener(ev, start, { passive: true })
  return () => {
    for (const ev of ['pointerdown', 'keydown'] as const) removeEventListener(ev, start)
  }
}

function make(c: AudioContext) {
  const sr = c.sampleRate
  let seed = 9
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const buf = (secs: number, fill: (d: Float32Array) => void) => {
    const b = c.createBuffer(1, Math.ceil(secs * sr), sr)
    fill(b.getChannelData(0))
    return b
  }
  // A one-pole filter's state, run over noise: lowpass `k` (0–1, higher is brighter).
  const filtered = (d: Float32Array, from: number, to: number, k: (t: number) => number, gain: (t: number) => number) => {
    let lp = 0
    let lp2 = 0
    for (let i = from; i < to && i < d.length; i++) {
      const t = (i - from) / sr
      const n = rnd() * 2 - 1
      lp += (n - lp) * k(t)
      // Lowpass twice and take the difference: a band.
      lp2 += (lp - lp2) * k(t) * 0.25
      d[i] += (lp - lp2) * gain(t)
    }
  }
  const click = (d: Float32Array, at: number, f: number, amp: number) => {
    const from = Math.floor(at * sr)
    const partials = [f, f * 1.47, f * 2.09, f * 2.71]
    for (let i = from; i < d.length && i < from + sr * 0.06; i++) {
      const t = (i - from) / sr
      let s = 0
      partials.forEach((p, k) => (s += Math.sin(2 * Math.PI * p * t) * Math.exp(-t * (90 + k * 40)) / (k + 1)))
      // The contact: a tick of noise at the start.
      s += (rnd() * 2 - 1) * Math.exp(-t * 900) * 0.8
      d[i] += s * amp
    }
  }
  const deal: AudioBuffer[] = []
  for (let v = 0; v < 4; v++) {
    const len = 0.16 + rnd() * 0.05
    deal.push(
      buf(len + 0.05, (d) => {
        // The slide: a soft hiss rising and falling.
        filtered(d, 0, Math.floor(len * sr), () => 0.35 + rnd() * 0.05, (t) => 0.5 * Math.sin(Math.PI * Math.min(1, t / len)) ** 1.5)
        // And it lands: a soft pat.
        filtered(d, Math.floor(len * 0.85 * sr), d.length, () => 0.15, (t) => 0.9 * Math.exp(-t * 60))
      }),
    )
  }
  const flip: AudioBuffer[] = []
  for (let v = 0; v < 3; v++) {
    flip.push(
      buf(0.12, (d) => {
        filtered(d, 0, d.length, () => 0.6, (t) => 1.2 * Math.exp(-t * 140))
        filtered(d, Math.floor(0.05 * sr), d.length, () => 0.2, (t) => 0.7 * Math.exp(-t * 80))
      }),
    )
  }
  const chips = (n: number, spread: number) => {
    const list: AudioBuffer[] = []
    for (let v = 0; v < 4; v++) {
      list.push(
        buf(spread + 0.12, (d) => {
          for (let i = 0; i < n; i++) click(d, i === 0 ? 0 : rnd() * spread, 2600 + rnd() * 900, 0.35 * (i === 0 ? 1 : 0.5 + rnd() * 0.5))
        }),
      )
    }
    return list
  }
  bank.set('deal', deal)
  bank.set('flip', flip)
  bank.set('chip1', chips(1, 0))
  bank.set('chip2', chips(2, 0.05))
  bank.set('chip3', chips(7, 0.16))
}

function play(name: string, gain = 1) {
  if (!on || !ctx || !out || ctx.state !== 'running') return
  const list = bank.get(name)
  if (!list) return
  const src = ctx.createBufferSource()
  src.buffer = list[Math.floor(Math.random() * list.length)]
  src.playbackRate.value = 0.94 + Math.random() * 0.12
  const g = ctx.createGain()
  g.gain.value = gain
  src.connect(g).connect(out)
  src.start()
}

export function cardSound(kind: 'deal' | 'flip') {
  play(kind)
}

/** One chip set down (1), set on a stack (2), or a handful swept up (3). */
export function chipSound(kind: 1 | 2 | 3) {
  play(`chip${kind}`, kind === 3 ? 0.8 : 1)
}
