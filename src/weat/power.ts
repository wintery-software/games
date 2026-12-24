// The town's current, as it fails and comes back over it (the opening's, openingScene.ts): the windows, and all the lamps,
// go by it.

import * as T from 'three'

/** What of the town has current, from a place on outward, as far as `r` (m): it `goes` out so far, or `comes` back; null: all of it has. */
export type Power = { x: number; z: number; r: number; is: 'going' | 'coming' } | null
/** It goes and comes a little sooner here and later there: that changes over so far (m), each time by up to six of so much, with no seam between (a lamp's light on the ground would be cut along it); and at each place so fast. */
const POWER_PIECE = 7
const POWER_LATE = 2.2
const POWER_EDGE = 2.5
/** For a shader: how much current there is at a place (0 to 1). */
export const POWERED = `
uniform vec4 power;
float powered(vec2 at) {
  if (power.w == 0.) return 1.;
  vec2 piece = floor(at / ${POWER_PIECE.toFixed(1)});
  vec2 on = smoothstep(0., 1., at / ${POWER_PIECE.toFixed(1)} - piece);
  vec4 late = mod(piece.x * 3. + piece.y * 5. + vec4(0., 3., 5., 8.), 7.);
  float k = smoothstep(power.z - ${POWER_EDGE.toFixed(1)}, power.z, distance(at, power.xy) + mix(mix(late.x, late.y, on.x), mix(late.z, late.w, on.x), on.y) * ${POWER_LATE.toFixed(1)});
  return power.w > 0. ? 1. - k : k;
}`
/** The same, asked of one place. */
export function poweredAt(power: Power, x: number, z: number) {
  if (!power) return 1
  const { euclideanModulo, lerp, smoothstep } = T.MathUtils
  const [px, pz] = [Math.floor(x / POWER_PIECE), Math.floor(z / POWER_PIECE)]
  const [kx, kz] = [smoothstep(x / POWER_PIECE - px, 0, 1), smoothstep(z / POWER_PIECE - pz, 0, 1)]
  const lateAt = (dx: number, dz: number) => euclideanModulo((px + dx) * 3 + (pz + dz) * 5, 7)
  const late = lerp(lerp(lateAt(0, 0), lateAt(1, 0), kx), lerp(lateAt(0, 1), lateAt(1, 1), kx), kz) * POWER_LATE
  const k = smoothstep(Math.hypot(x - power.x, z - power.z) + late, power.r - POWER_EDGE, power.r)
  return power.is === 'coming' ? 1 - k : k
}
