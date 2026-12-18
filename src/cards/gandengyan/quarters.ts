// Where the plays lie on a gan deng yan table: each in its own player's part of it, the baize shared out evenly by
// seat (the quarters, with four), and never over another's, nor over what lies along the edges. A play's cards are
// one step apart, however many: just enough for each one's number to show; a row too long for its part is two.
// No drawing here (room.ts).

import { CARD_H, CARD_W } from '../art'
import type { Place } from './room'

/** A card to the next in its row, and a row to the next (of a card's own size, mm): the number at the corner in the clear. */
export const PLAY_STEP = 15
export const PLAY_ROW = 21
/** A play this long is laid in one row, at the size all plays are. */
const USUAL = 5
/** Between a play and all else (mm). */
const APART = 8
/** The places tried for a play are this far apart (mm). */
const GRID = 10

export type Area = { x1: number; x2: number; z1: number; z2: number }

/** A play as it lies: its middle (mm), how large its cards are, and how many are in its first row. */
export type Lain = { x: number; z: number; s: number; per: number }

/** How large `n` cards are, `per` to a row (of cards of their own size, mm). */
export const extent = (n: number, per: number): [w: number, h: number] => [CARD_W + (per - 1) * PLAY_STEP, CARD_H + (Math.ceil(n / per) - 1) * PLAY_ROW]

export type Baize = {
  /** How many play: the baize is in so many parts, meeting at (0, `middle`). */
  seats: number
  middle: number
  all: Area
  /** What lies there already, or has the page over it. */
  taken: Area[]
  /** The largest a card may be. */
  most: number
}

/** The half of the angle of the player's own part, as how far out it goes for each mm in: a third of the round, or a quarter. */
const slope = (seats: number) => (seats === 2 ? 0 : seats === 3 ? Math.tan(Math.PI / 6) : 1)

/** Whether this much of the baize is all in the part of the player at `place`. */
export function isIn(place: Place, a: Area, { seats, middle }: Pick<Baize, 'seats' | 'middle'>): boolean {
  const k = slope(seats)
  const out = Math.max(Math.abs(a.x1), Math.abs(a.x2))
  if (place === 'me') return a.z1 - middle >= k * out
  if (place === 'across') return middle - a.z2 >= k * out
  const inner = place === 'left' ? -a.x2 : a.x1
  return inner >= 0 && a.z2 - middle <= k * inner && (seats === 3 || middle - a.z1 <= k * inner)
}

/** Where `w` by `h` (mm) fits in the part of the player at `place`, as near as may be to the middle of it; null: nowhere. */
function spot(place: Place, w: number, h: number, baize: Baize): { x: number; z: number } | null {
  const { all, taken, middle } = baize
  const home = {
    me: { x: 0, z: middle + (all.z2 - middle) * 0.5 },
    across: { x: 0, z: middle + (all.z1 - middle) * 0.5 },
    left: { x: all.x1 * 0.5, z: middle },
    right: { x: all.x2 * 0.5, z: middle },
  }[place]
  const [hw, hh] = [w / 2 + APART / 2, h / 2 + APART / 2]
  let best: { x: number; z: number; far: number } | null = null
  const steps = (from: number, to: number, at: number) => {
    const out: number[] = []
    for (let v = at - Math.floor((at - from) / GRID) * GRID; v <= to; v += GRID) out.push(v)
    return out
  }
  for (const x of steps(all.x1 + hw, all.x2 - hw, home.x))
    for (const z of steps(all.z1 + hh, all.z2 - hh, home.z)) {
      const far = Math.hypot(x - home.x, z - home.z)
      if (best && far >= best.far) continue
      const a = { x1: x - hw, x2: x + hw, z1: z - hh, z2: z + hh }
      if (!isIn(place, a, baize) || taken.some((t) => a.x1 < t.x2 && a.x2 > t.x1 && a.z1 < t.z2 && a.z2 > t.z1)) continue
      best = { x, z, far }
    }
  return best
}

/** The largest so many cards may be in that part, and where. */
function largest(place: Place, n: number, per: number, baize: Baize, most: number): Lain | null {
  const [w, h] = extent(n, per)
  const at = (s: number): Lain | null => {
    const p = spot(place, w * s, h * s, baize)
    return p && { ...p, s, per }
  }
  const all = at(most)
  if (all) return all
  let best: Lain | null = null
  let [low, high] = [0, most]
  for (let i = 0; i < 7; i++) {
    const mid = (low + high) / 2
    const got = at(mid)
    if (got) [best, low] = [got, mid]
    else high = mid
  }
  return best
}

/**
 * How each player's play lies (`n` cards; `isPairs`: pairs in a run, none of them parted between two rows): all of one
 * size, as large as a usual play may be in every part; a row too long at that size is two; and only what is too long
 * even so is smaller.
 */
export function layPlays(plays: readonly { place: Place; n: number; isPairs?: boolean }[], baize: Baize): Lain[] {
  const usual = plays.reduce((s, { place }) => Math.min(s, largest(place, USUAL, USUAL, baize, baize.most)?.s ?? s), baize.most)
  return plays.map(({ place, n, isPairs }) => {
    const row = largest(place, n, n, baize, usual)
    if (row && row.s === usual) return row
    const half = Math.ceil(n / 2)
    const two = n > 2 ? largest(place, n, half + (isPairs && half % 2 ? 1 : 0), baize, usual) : null
    const best = two && (!row || two.s > row.s) ? two : row
    return best ?? { x: 0, z: baize.middle, s: usual * 0.5, per: n }
  })
}
