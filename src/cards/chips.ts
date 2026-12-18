// The card room's chips, the same at every table: their values, and an account's chips given again when they run out.

/** The chips' values: clay to $500K, then stones and metals to $1B (see art.ts). */
export const CHIPS = [1, 5, 25, 100, 500, 1000, 5000, 10_000, 50_000, 100_000, 500_000, 1_000_000, 5_000_000, 10_000_000, 50_000_000, 100_000_000, 500_000_000, 1_000_000_000] as const
export type Chip = (typeof CHIPS)[number]

/** Amount in chips, largest first (as they are stacked, largest at the bottom). */
export function chipsFor(amount: number): Chip[] {
  const out: Chip[] = []
  let left = Math.max(0, Math.floor(amount))
  // Each value's count at once, by a division: a step a value, then the chips themselves.
  for (let i = CHIPS.length - 1; i >= 0; i--) {
    const n = Math.floor(left / CHIPS[i])
    for (let k = 0; k < n; k++) out.push(CHIPS[i])
    left -= n * CHIPS[i]
  }
  return out
}

/** Chips a player is given again when they have run out (an account starts with as many). */
export const START = 1000
/** How many times an account is given them (领取), in all. */
export const CLAIMS = 3

/** Of each value but the largest, at least this many in a player's stacks, as far as their chips go (see bankChips). */
const HANDFUL = 6

/**
 * How a player stacks their chips: of each value but the largest, enough to make change and a
 * handful more (so there is some of everything to bet with), and the rest in the largest that fit.
 * A step a value, each count worked out at once (no chip counted one at a time).
 */
export function bankChips(amount: number): [Chip, number][] {
  let left = Math.max(0, Math.floor(amount))
  const out: [Chip, number][] = []
  for (let i = 0; i < CHIPS.length; i++) {
    const d = CHIPS[i]
    const next = CHIPS[i + 1]
    let n: number
    if (!next) n = Math.floor(left / d)
    else {
      n = Math.floor((left % next) / d)
      // Short of a handful: as few whole `next`s more of it as make one, as far as the amount goes.
      const r = next / d
      if (n < HANDFUL) n += Math.min(Math.ceil((HANDFUL - n) / r), Math.floor((left - n * d) / next)) * r
    }
    if (n) out.push([d, n])
    left -= n * d
  }
  return out
}
