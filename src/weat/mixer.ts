// Where a sound is to who hears it, and what becomes of it on its way: to which side it lies in the picture, how much
// of it is left so far off, how dull it is by then or behind a wall, how much higher one coming nearer is; and, of more
// than can be heard at once, which gives way. Worked out here alone, for sound.ts to play by.

export type Place = { x: number; y: number; z: number }
/** Who hears: where they are, and what is to the right in the picture, along x and z. `veilOf`: how much stands between them and a place, 0 (nothing) to 1 (acoustics.ts). */
export type Ear = Place & { right: { x: number; z: number }; veilOf?: (at: Place) => number }

export const farOf = (a: Place, b: Place) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

/** As far to a side as one is heard at the most, of 1, so that the other ear never goes without; and nearer than this it comes to the middle, by degrees (m). */
const SIDE_MOST = 0.85
const BESIDE_R = 2.5
/** To which side a place is heard, -1 (left) to 1. */
export function sideOf(ear: Ear, at: Place) {
  const [x, z] = [at.x - ear.x, at.z - ear.z]
  return (SIDE_MOST * (x * ear.right.x + z * ear.right.z)) / Math.hypot(x, at.y - ear.y, z, BESIDE_R)
}
/** What a panner takes from what is in the middle, given back: there it is as loud as with none. */
export const MIDDLE_K = Math.SQRT2

/** How much is left of what is heard as far as `most`, so far off. */
export const nearness = (far: number, most: number) => Math.max(0, 1 - far / most) ** 1.6

/** Above this nothing is taken away (Hz). From this share of as far as it is heard on, its highs go first, down to so much where it ends. */
const CLEAR_HZ = 9000
const DULLS_FROM = 0.3
const DULLEST_HZ = 1700
/** Behind a wall: dull above so much (Hz), and so much of it left. */
const VEILED_HZ = 1300
const VEILED_K = 0.55
/** What is left of a sound, and above what it is dull (Hz), at such a share of as far as it is heard (0 to 1), so much between (0 to 1). */
export function throughAir(share: number, veil: number) {
  const t = Math.min(1, Math.max(0, (share - DULLS_FROM) / (1 - DULLS_FROM)))
  const [air, wall] = [CLEAR_HZ * (DULLEST_HZ / CLEAR_HZ) ** t, CLEAR_HZ * (VEILED_HZ / CLEAR_HZ) ** veil]
  return { k: 1 - (1 - VEILED_K) * veil, hz: Math.min(air, wall) }
}
export const isDulled = (hz: number) => hz < CLEAR_HZ * 0.9

/** How much faster what goes away at `v` (m/s; nearer: under 0) is heard; no more than so much, whatever a slip of its place makes of it. */
const SOUND_V = 343
const SHIFT_MOST = 0.1
export const shiftOf = (v: number) => Math.min(1 + SHIFT_MOST, Math.max(1 - SHIFT_MOST, SOUND_V / Math.max(1, SOUND_V + v)))

/** Two of one kind are one and the same, heard once, nearer to each other than this in time (ms) and in place (m). */
export const APART_MS = 70
const APART_R = 0.5
/** And of one kind, wherever they are, no more than so many in that time: a wall dug fast is not a hundred at once. */
const ALIKE_MOST = 4
type Told = Place & { at: number; who: string }
/** What has just been heard of each kind, to tell whether one is heard twice. `who`: whose it is, where that is known: then it is one by that. */
export class Lately {
  private all = new Map<string, Told[]>()
  /** Whether this one is new; and then it is kept. (`at`: when it is heard, which one told later may be before.) */
  isNew(name: string, one: Told, apartMs = APART_MS) {
    const of = (this.all.get(name) ?? []).filter((o) => one.at - o.at < apartMs)
    const near = of.filter((o) => o.at - one.at < apartMs)
    const isSame = (o: Told) => (one.who || o.who ? o.who === one.who : farOf(o, one) < APART_R)
    const is = near.length < ALIKE_MOST && !near.some(isSame)
    if (is) of.push(one)
    this.all.set(name, of)
    return is
  }
}

/** Heard now, how loud (as it comes to the ear, and as what of it is still to come is), and how much it matters. */
export type Weighed = { loud: number; rank: number }
/** Which gives way, where one more would be too many: the one that is missed least; null: the new one itself. */
export function leastOf<V extends Weighed>(all: Iterable<V>, one: Weighed): V | null {
  let [least, by]: [V | null, number] = [null, one.loud * one.rank]
  for (const v of all) if (v.loud * v.rank < by) [least, by] = [v, v.loud * v.rank]
  return least
}

/** The nearest of them, so many; one of those already heard gives way only to one nearer by so much (m), so that two do not take turns. */
const HOLDS_R = 3
export const nearestOf = <C extends { far: number }>(all: readonly C[], most: number, isHeard: (c: C) => boolean) =>
  all.map((c) => ({ c, by: c.far - (isHeard(c) ? HOLDS_R : 0) })).sort((a, b) => a.by - b.by).slice(0, most).map(({ c }) => c)
