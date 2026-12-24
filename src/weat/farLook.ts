// Looking far off along the gun in hand: the camera goes from the player toward whatever way it is pushed, faster the
// longer it is and the farther it has come, and no farther than the gun reaches.

type Way = { x: number; z: number }

/** How fast it goes, pushed right out: so much (m/s), and so many times as much each second as it has come; at the most so much. */
const V = 25
const V_EACH = 0.9
const V_MOST = 160
/** It goes no faster than the land there is drawn: in full with this share of the picture drawn, hardly on with that. */
const DRAWN = [0.65, 0.98]
const V_LEAST_K = 0.05
/** It starts at this share of that, and has all of it once pushed for so long (s). */
const START = 0.1
const FULL_S = 1.4
/** Pushed with the mouse: not while the pointer is this near the middle of the picture, and right out at its edge (shares of half its lesser side). */
const STILL = 0.4
const EDGE = 0.95
/** Farther off than this, the way back is not seen: it begins so near (m). */
export const BACK_FROM = 60

/** How hard the pointer pushes, being so far from the middle of a picture that wide and that high: right and up, 1 at the most. */
export function pushOf(x: number, y: number, w: number, h: number): { x: number; y: number } {
  const [dx, dy] = [x - w / 2, h / 2 - y]
  const far = Math.hypot(dx, dy) / (Math.min(w, h) / 2)
  if (far <= STILL) return { x: 0, y: 0 }
  const k = Math.min(1, (far - STILL) / (EDGE - STILL)) ** 2 / Math.hypot(dx, dy)
  return { x: dx * k, y: dy * k }
}

/** Where it is after `dt`, having been `aside`, pushed over the ground by `push` for so long already (s), with that share of the picture `drawn`. */
export function goneFar(aside: Way, push: Way, pushedS: number, dt: number, range: number, drawn = 1): Way {
  const ready = Math.max(V_LEAST_K, Math.min(1, (drawn - DRAWN[0]) / (DRAWN[1] - DRAWN[0])))
  const v = Math.min(V_MOST, V + V_EACH * Math.hypot(aside.x, aside.z)) * Math.min(1, START + pushedS / FULL_S) * ready
  return within({ x: aside.x + push.x * v * dt, z: aside.z + push.z * v * dt }, range)
}
/** No farther than that. */
export function within({ x, z }: Way, most: number): Way {
  const k = Math.min(1, most / (Math.hypot(x, z) || 1))
  return { x: x * k, z: z * k }
}
