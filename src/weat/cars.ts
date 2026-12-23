// The cars people flee in, as the server moves them (traffic.ts) and the page shows them: how large one is, and what
// is in its way.

/** Across, long and high (m). */
export const CAR_W = 1.86
export const CAR_L = 4.7
export const CAR_H = 1.45
/** From its middle to either pair of wheels. */
export const AXLE = 1.4
/** The bodies there are (model.ts `car`), and what is tied to a roof (0: nothing). */
export const BODIES = 16
export const LOADS = 4

/** `y`: the ground under its middle; `tilt`: how far its nose is down (rad); `v`: how fast it goes (m/s). */
export type CarInfo = { id: number; look: number; x: number; y: number; z: number; facing: number; tilt: number; v: number }
type Point = { x: number; y: number; z: number }

/** The way out of a car for something round that is in it, `r` wide and `h` high: the shorter one, along it or to a side; null: it is not in it. `k`: how much of the car's own size counts. */
export function outOfCar(p: Point, r: number, h: number, car: Point & { facing: number }, k = 1): { x: number; z: number } | null {
  if (p.y > car.y + CAR_H || p.y + h < car.y) return null
  const [sin, cos] = [Math.sin(car.facing), Math.cos(car.facing)]
  const [dx, dz] = [p.x - car.x, p.z - car.z]
  const [along, across] = [dx * sin + dz * cos, dx * cos - dz * sin]
  const [inL, inW] = [(CAR_L / 2) * k + r - Math.abs(along), (CAR_W / 2) * k + r - Math.abs(across)]
  if (inL <= 0 || inW <= 0) return null
  if (inL < inW) return { x: sin * Math.sign(along) * inL, z: cos * Math.sign(along) * inL }
  const side = across < 0 ? -1 : 1
  return { x: cos * side * inW, z: -sin * side * inW }
}
