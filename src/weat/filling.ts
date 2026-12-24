// Where the ring of a gun being filled goes: beside whoever fills it, on the side their aim is not, and clear of them.
// As the aim comes round to its side it goes to the other one, over their head.

/** Of the page: 1 the right, -1 the left. */
export type Side = 1 | -1

/** An aim nearer straight up or down the page than this leaves the ring where it is (its share across). */
const ACROSS = 0.3
/** How fast it goes to the other side (1/s). */
const ROUND_K = 12
/** Half the ring, and the room between it and them (px); half of them, with a gun in hand, across (m). */
const HALF_PX = 20
const GAP_PX = 6
const HALF_W = 0.7

/** The side for an aim that goes so far right and down the page (px); `was`: where it is. */
export function sideOf(right: number, down: number, was: Side | null): Side {
  if (was && Math.abs(right) <= Math.hypot(right, down) * ACROSS) return was
  return right > 0 ? -1 : 1
}
/** How far round it is (0: at the right, 1: at the left), `dt` s later. */
export const turnRound = (round: number, side: Side, dt: number) => round + ((side < 0 ? 1 : 0) - round) * (1 - Math.exp(-dt * ROUND_K))

/** The ring's middle on the page, for one whose middle is there, their head so far over it (px), a metre so many px. */
export function besideOf(round: number, { x, y, head, metre }: { x: number; y: number; head: number; metre: number }) {
  const clear = HALF_PX + GAP_PX
  return { x: x + Math.cos(round * Math.PI) * (HALF_W * metre + clear), y: y - Math.sin(round * Math.PI) * (head + clear) }
}
