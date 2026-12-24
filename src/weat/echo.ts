// What a room with hard walls gives back of a sound made in it (rooms.ts, a zone that `echoes`): worked out from how
// large it is. First the walls' own answers, each as late and as faint as its way is long, and duller the more walls it
// has met; then, too many to tell apart, all of them together, dying away, the highs soonest. The recordings themselves
// are left as they are: sound.ts sends them through this beside.

export type Size = { w: number; d: number; h: number }

const SOUND_V = 343
/** What each kind of wall gives back of what meets it: the side walls, the far end with what stops the shots, the end one stands at, the floor, the ceiling. */
const SIDE = 0.84
const FAR_END = 0.62
const NEAR_END = 0.86
const FLOOR = 0.82
const CEILING = 0.72
/** The answers are told one by one for so long; all of it is over after so long (s). */
const APART_S = 0.26
export const ECHO_S = 1.5
/** It is down by 60 dB after so long (s). */
const DIES_S = 1.25
/** What is met by no wall yet, and by one more and one more, is dull above so much (Hz). */
const HZ = 6500
const DULLER = 0.86
const HZ_LEAST = 700
const ORDERS = 14
/** Where who fires stands, and who hears it: from the north-west corner, as shares of the length and from the near end (m); and how far apart the ears are. */
const FROM = { x: 0.47, z: 3.4, y: 1.2 }
const EARS = { x: 0.5, z: 2.2, y: 1.55, apart: 0.5 }

/** Lets through what is under `hz`, which may be another at each sample. */
function dull(a: Float32Array, rate: number, hz: (i: number) => number) {
  let y = 0
  for (let i = 0; i < a.length; i++) a[i] = y += (a[i] - y) * (1 - Math.exp((-2 * Math.PI * hz(i)) / rate))
}
const energy = (a: Float32Array, from: number, to: number) => {
  let e = 0
  for (let i = from; i < to; i++) e += a[i] * a[i]
  return e / (to - from)
}

/** For each ear, what is heard after a single clap (which is not in it): samples, so many a second. `rnd`: chance. */
export function echoOf({ w, d, h }: Size, rate: number, rnd: () => number): [Float32Array, Float32Array] {
  const n = Math.round(rate * ECHO_S)
  const most = APART_S * SOUND_V
  const ear = (side: number) => {
    const at = { x: w * EARS.x + (side * EARS.apart) / 2, y: EARS.y, z: d - EARS.z }
    const orders = Array.from({ length: ORDERS + 1 }, () => new Float32Array(n))
    /** The places a sound seems to come from along one length, each with what is left of it and how many walls it has met. */
    const along = (from: number, ear: number, long: number, low: number, high: number) => {
      const all: { off: number; k: number; met: number }[] = []
      for (let i = -Math.ceil(most / long / 2) - 1; i <= Math.ceil(most / long / 2) + 1; i++)
        for (const isTurned of [false, true]) {
          const off = 2 * i * long + (isTurned ? -from : from) - ear
          if (Math.abs(off) > most) continue
          const lows = Math.abs(isTurned ? i - 1 : i)
          const highs = Math.abs(i)
          all.push({ off, k: low ** lows * high ** highs, met: lows + highs })
        }
      return all
    }
    const [xs, ys, zs] = [along(w * FROM.x, at.x, w, SIDE, SIDE), along(FROM.y, at.y, h, FLOOR, CEILING), along(d - FROM.z, at.z, d, FAR_END, NEAR_END)]
    for (const x of xs)
      for (const z of zs)
        for (const y of ys) {
          const met = x.met + y.met + z.met
          const far = Math.hypot(x.off, y.off, z.off)
          if (!met || far > most) continue
          const i = Math.round((far / SOUND_V) * rate)
          // (Each a little one way or the other: a wall is not a mirror.)
          orders[Math.min(ORDERS, met)][i] += ((x.k * y.k * z.k) / far) * (rnd() < 0.18 ? -1 : 1)
        }
    const out = new Float32Array(n)
    orders.forEach((a, met) => {
      dull(a, rate, () => Math.max(HZ_LEAST, HZ * DULLER ** met))
      for (let i = 0; i < n; i++) out[i] += a[i]
    })
    // All together, as loud as those told apart are where it takes over from them.
    const tail = Float32Array.from({ length: n }, () => rnd() * 2 - 1)
    dull(tail, rate, (i) => Math.max(HZ_LEAST, HZ * 0.5 ** (i / rate / 0.3)))
    for (let i = 0; i < n; i++) tail[i] *= 10 ** ((-3 * i) / rate / DIES_S)
    const [a, b] = [Math.round(rate * APART_S * 0.6), Math.round(rate * APART_S * 0.95)]
    const k = Math.sqrt(energy(out, a, b) / energy(tail, a, b))
    for (let i = 0; i < n; i++) {
      const in_ = Math.max(0, Math.min(1, (i - a) / (b - a)))
      const end = Math.min(1, (n - i) / (rate * 0.15))
      out[i] = (out[i] * Math.sqrt(1 - in_) + tail[i] * k * Math.sqrt(in_)) * end
    }
    return out
  }
  return [ear(-1), ear(1)]
}
