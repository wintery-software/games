// Whether anyone among cars can walk away from where they are, and the nearest place from which they can.

/** A place to stand; what is under foot there is its `y`. */
type Spot = { x: number; y: number; z: number }
/** What there is to stand on somewhere, come to from such a height (null: no way through), whether a car is there, and whether there is room to stay. */
export type Ways = { stand: (x: number, z: number, y: number) => Spot | null; isInCar: (p: Spot) => boolean; isFree: (p: Spot) => boolean }

/** Whoever comes so far from a place has got away from it (m). */
const AWAY = 4
/** How finely the way is felt for, and how finely a place to be put is looked for (m). */
const STEP = 0.2
const LOOK_STEP = 0.4
/** How far from where they are one is put at most (m). */
const PUT_MOST = 14
const WAYS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const

/** Every place that can be walked to from one, a step at a time. `isStraight`: far away first, else the nearest first. */
function* walked(from: Spot, step: number, most: number, stand: (x: number, z: number, y: number) => Spot | null, isStraight: boolean) {
  const met = new Set(['0,0'])
  const next = [{ i: 0, j: 0, at: from }]
  // (Read on from `n`, not shifted: there may be thousands.)
  for (let n = 0; isStraight ? next.length : n < next.length; n++) {
    const { i, j, at } = isStraight ? next.pop()! : next[n]
    yield at
    for (const [di, dj] of WAYS) {
      const [a, b] = [i + di, j + dj]
      if (Math.hypot(a, b) * step > most || met.has(`${a},${b}`)) continue
      met.add(`${a},${b}`)
      const to = stand(from.x + a * step, from.z + b * step, at.y)
      if (to) next.push({ i: a, j: b, at: to })
    }
  }
}

/** Whether there is a way on foot from a place to well away from it; `isPastCars`: as if no car were there. */
export function hasWayOut(from: Spot, { stand, isInCar }: Ways, isPastCars = false) {
  const free = (x: number, z: number, y: number) => {
    const at = stand(x, z, y)
    return at && (isPastCars || !isInCar(at)) ? at : null
  }
  for (const at of walked(from, STEP, AWAY + STEP, free, true)) if (Math.hypot(at.x - from.x, at.z - from.z) >= AWAY) return true
  return false
}
/** Whether only the cars around a place keep whoever is there from leaving it. */
export const isShutIn = (at: Spot, ways: Ways) => !hasWayOut(at, ways) && hasWayOut(at, ways, true)
/** The nearest place, gone to as if no car were there, that is in none and has a way out; so it is never behind a wall. */
export function openNear(from: Spot, ways: Ways): Spot | null {
  for (const at of walked(from, LOOK_STEP, PUT_MOST, ways.stand, false)) if (ways.isFree(at) && hasWayOut(at, ways)) return at
  return null
}
