// What a recording says of itself, so that any file put in the place of another plays as it should: where its sound
// begins and ends, how loud it is, where it may go round, and how often an engine in it fires. recordings.ts asks it of
// what the page has decoded, scripts/sounds.mjs of the files as they are. (Nothing is imported here: the script reads it too.)

/** Under this a sample is nothing: what a decoder or an encoder has put before it and after it. */
const NOTHING = 0.0015
/** So much is left before the first of it that is heard (s). */
const LEAD_S = 0.004
/** How loud a short one is, by its loudest so long (s). */
const LOUDEST_S = 0.05

const rmsOf = (x: Float32Array, from: number, to: number) => {
  let s = 0
  for (let i = from; i < to; i++) s += x[i] * x[i]
  return Math.sqrt(s / Math.max(1, to - from))
}
/** Where it is first and last more than nothing (samples; the last is not in it). */
export function boundsOf(x: Float32Array, rate: number): [from: number, to: number] {
  let from = 0
  while (from < x.length && Math.abs(x[from]) < NOTHING) from++
  if (from === x.length) return [0, 0]
  let to = x.length
  while (Math.abs(x[to - 1]) < NOTHING) to--
  return [Math.max(0, from - Math.round(LEAD_S * rate)), to]
}
/** How loud it is (root mean square): the loudest 50 ms of a short one, the whole of what goes round. */
export function levelOf(x: Float32Array, rate: number, isLoop = false) {
  if (isLoop) return rmsOf(x, 0, x.length)
  const w = Math.min(x.length, Math.round(LOUDEST_S * rate))
  let most = 0
  for (let i = 0; i + w <= x.length; i += Math.max(1, w >> 2)) most = Math.max(most, rmsOf(x, i, i + w))
  return most
}

/** What of one is told by itself, how loud it still becomes (s). */
export const REST_STEP_S = 0.05
/** How loud what is still to come of it is, from each such step on, of 1 as loud as it gets: a shot's last half second is next to nothing. */
export function restOf(x: Float32Array, rate: number) {
  const w = Math.round(REST_STEP_S * rate)
  const rest = Float32Array.from({ length: Math.max(1, Math.ceil(x.length / w)) }, (_, i) => rmsOf(x, i * w, Math.min(x.length, (i + 1) * w)))
  for (let i = rest.length - 2; i >= 0; i--) rest[i] = Math.max(rest[i], rest[i + 1])
  const most = rest[0] || 1
  return rest.map((v) => v / most)
}

/** Every `k` samples as one. */
function thinned(x: Float32Array, k: number) {
  const out = new Float32Array(Math.floor(x.length / k))
  for (let i = 0; i < out.length; i++) {
    let s = 0
    for (let j = 0; j < k; j++) s += x[i * k + j]
    out[i] = s / k
  }
  return out
}
/** How alike the `n` samples from `a` and those from `b` are, -1 to 1. */
function alike(x: Float32Array, a: number, b: number, n: number) {
  let [ab, aa, bb] = [0, 0, 0]
  for (let i = 0; i < n; i++) {
    const [u, v] = [x[a + i], x[b + i]]
    ab += u * v
    aa += u * u
    bb += v * v
  }
  return ab / (Math.sqrt(aa * bb) || 1)
}

/** Its end is laid over its beginning for so long (s), and where is looked for so far into it (s); of a short one, no more than such a share. */
const LAP_S = 0.25
const LAP_SHARE = 1 / 8
const SEEK_S = 1.1
const THIN = 8
/**
 * What of it goes round without a seam: its end laid over the place near its beginning that is most like it. Of a
 * recording that was made to go round, with a little over at each end, that is the very same place, and nothing of it
 * is changed; any other is made to. `alike`: how alike the two are, to 1.
 */
export function loopOf(x: Float32Array, rate: number): { loop: Float32Array; alike: number } {
  const thin = thinned(x, THIN)
  const n = Math.round(Math.min(LAP_S * rate, x.length * LAP_SHARE) / THIN)
  const end = thin.length - n - 1
  const seek = Math.min(Math.round((SEEK_S * rate) / THIN), thin.length >> 2)
  if (n < 8 || seek < 1) return { loop: x, alike: 0 }
  const best = (y: Float32Array, at: number, w: number, from: number, to: number) => {
    let [k, r] = [from, -Infinity]
    for (let i = from; i <= to; i++) {
      const is = alike(y, at, i, w)
      if (is > r) [k, r] = [i, is]
    }
    return [k, r]
  }
  const near = best(thin, end, n, 0, seek)[0] * THIN
  const [at, w] = [end * THIN, n * THIN]
  const [from, r] = best(x, at, w, Math.max(0, near - THIN), near + THIN)
  const loop = x.slice(from + w, at + w)
  // (As loud in the middle of it, however alike they are.)
  const both = Math.max(0, r)
  for (let i = 0; i < w; i++) {
    const t = ((i + 0.5) / w) * (Math.PI / 2)
    const [out, come] = [Math.cos(t), Math.sin(t)]
    loop[loop.length - w + i] = (x[at + i] * out + x[from + i] * come) / Math.sqrt(1 + 2 * both * out * come)
  }
  return { loop, alike: r }
}

/** One made to go round from its very first sample to its very last is as long as it was made (s), to so little: a decoder that leaves in what an encoder put before it and after it gives more. */
const WHOLE_NEAR_S = 0.0005
/** What goes round of all a file has in it (`x`). `whole`: it was made to go round just as it is, and is so long (s). */
export function roundOf(x: Float32Array, rate: number, whole?: number) {
  if (whole && Math.abs(x.length / rate - whole) < WHOLE_NEAR_S) return x
  const [from, to] = boundsOf(x, rate)
  return loopOf(x.subarray(from, to), rate).loop
}

/** An engine's firing is looked for so far either side of what is told, and is sure from here on; and this near it, it is as told. (No nearer: two recordings of one engine that turn apart by a fiftieth beat against each other.) */
const HZ_K = 1.35
const HZ_SURE = 0.25
const HZ_NEAR = 0.004
/** How often what is in it repeats (Hz), near `told`; null: not clear. */
export function hzOf(x: Float32Array, rate: number, told: number): number | null {
  const k = Math.max(1, Math.floor(rate / told / 60))
  const y = thinned(x, k)
  const [least, most] = [Math.floor(rate / k / told / HZ_K), Math.ceil((rate / k / told) * HZ_K)]
  const n = Math.min(y.length - most - 2, Math.round((2 * rate) / k))
  if (n < most * 4) return null
  const all: number[] = []
  let at = least
  for (let lag = least; lag <= most; lag++) if ((all[lag] = alike(y, 0, lag, n)) > all[at]) at = lag
  if (all[at] < HZ_SURE) return null
  // (Between two lags, by how high it is on either side.)
  const [a, b, c] = [all[at - 1] ?? all[at], all[at], all[at + 1] ?? all[at]]
  const off = a - 2 * b + c ? (a - c) / (2 * (a - 2 * b + c)) : 0
  const hz = rate / k / (at + (Math.abs(off) < 1 ? off : 0))
  return Math.abs(hz / told - 1) < HZ_NEAR ? told : hz
}
