// The town's current, as it fails and comes back over it (the opening's, openingScene.ts): the windows, and all the lamps,
// go by it.

import * as T from 'three'

/** What of the town has current, from a place on outward, as far as `r` (m): it `goes` out so far, or `comes` back; null: all of it has. */
export type Power = { x: number; z: number; r: number; is: 'going' | 'coming' } | null
/** It goes and comes by pieces of the town so large, each a little sooner or later than its neighbours (m); and at each so fast. */
const POWER_PIECE = 7
const POWER_LATE = 2.2
const POWER_EDGE = 2.5
/** For a shader: how much current there is at a place (0 to 1). */
export const POWERED = `
uniform vec4 power;
float powered(vec2 at) {
  if (power.w == 0.) return 1.;
  vec2 piece = floor(at / ${POWER_PIECE.toFixed(1)});
  float k = smoothstep(power.z - ${POWER_EDGE.toFixed(1)}, power.z, distance(at, power.xy) + mod(piece.x * 3. + piece.y * 5., 7.) * ${POWER_LATE.toFixed(1)});
  return power.w > 0. ? 1. - k : k;
}`
/** The same, asked of one place. */
export function poweredAt(power: Power, x: number, z: number) {
  if (!power) return 1
  const late = ((((Math.floor(x / POWER_PIECE) * 3 + Math.floor(z / POWER_PIECE) * 5) % 7) + 7) % 7) * POWER_LATE
  const k = T.MathUtils.smoothstep(Math.hypot(x - power.x, z - power.z) + late, power.r - POWER_EDGE, power.r)
  return power.is === 'coming' ? 1 - k : k
}
