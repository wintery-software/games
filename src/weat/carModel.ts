// The cars people flee in (traffic.ts), as they are drawn: the parked ones' bodies (model.ts `car`), what was tied to
// the roof in a hurry, and their lamps, which are meshes of their own: lit by night, and as they brake. Each is built
// once and shared by all that look so.

import type * as T from 'three'

import { BODIES, isTallCar, sizeOf } from './cars'
import { Builder, car } from './model'

/** `lamps`: before and behind, lit by night; `brakes`: lit as it slows. */
type Parts = { body: T.BufferGeometry; lamps: T.BufferGeometry; brakes: T.BufferGeometry }

const ROPE = '#c9b98d'
/** From the middle of the roof back, how high it is, and what lies on it. */
function load(b: Builder, kind: number, y: number, z: number) {
  if (!kind) return
  for (const k of [-0.62, 0.62]) b.box(1.3, 0.05, 0.05, '#2b2e31', 0, y, z + k, 0, 0)
  const on = y + 0.05
  if (kind === 1) {
    // Suitcases.
    b.box(0.62, 0.26, 0.92, '#7a3f36', -0.3, on, z - 0.2, 0.05)
    b.box(0.5, 0.3, 0.74, '#3d5a72', 0.33, on, z - 0.3, -0.08)
    b.box(0.56, 0.24, 0.42, '#b08a4c', 0.2, on, z + 0.42, 0.12)
    b.box(0.46, 0.2, 0.6, '#4a5a44', -0.26, on + 0.26, z - 0.16, -0.12)
  } else if (kind === 2) {
    // A mattress, bent down at its ends.
    b.box(1.36, 0.2, 1.7, '#d9d3c4', 0, on, z, 0, 0.02)
    for (const s of [-1, 1]) b.part('box', '#cfc8b7', 0, on + 0.06, z + s * 0.94, 1.36, 0.19, 0.34, s * 0.32, 0, 0, 0, 0.02)
    for (const x of [-0.45, 0.15]) b.box(0.14, 0.012, 1.7, '#8fa3b5', x, on + 0.2, z, 0, 0)
  } else {
    // Boxes and a bag, under a cover.
    b.box(1.08, 0.36, 0.8, '#3f6b8c', -0.04, on, z - 0.36, 0.04)
    b.box(0.6, 0.32, 0.52, '#a9835a', 0.2, on, z + 0.36, -0.1)
    b.part('ball', '#5b5f52', -0.36, on + 0.16, z + 0.36, 0.26, 0.17, 0.32)
  }
  const top = on + (kind === 2 ? 0.215 : kind === 1 ? 0.3 : 0.38)
  for (const k of [-0.42, 0.42]) b.box(1.38, 0.025, 0.035, ROPE, 0, kind === 2 ? top : top - 0.02, z + k, 0, 0)
}

function build(look: number): Parts {
  const [body, lamps, brakes] = [new Builder(look + 11), new Builder(1), new Builder(1)]
  const kind = look % BODIES
  const isTall = isTallCar(kind)
  car(body, kind)
  load(body, Math.floor(look / BODIES), isTall ? 1.69 : 1.41, isTall ? -0.75 : -0.5)
  // (Just over the unlit ones it is drawn with.)
  const end = sizeOf(kind).l / 2 + 0.03
  for (const s of [-1, 1]) {
    lamps.part('box', '#fff3d0', s * 0.66, 0.615, end, 0.36, 0.12, 0.03, 0, 0, 0, 2.2, 0)
    lamps.part('box', '#c01c14', s * 0.68, 0.66, -end, 0.34, 0.1, 0.03, 0, 0, 0, 0.9, 0)
    brakes.part('box', '#ff2a1c', s * 0.68, 0.66, -end - 0.01, 0.38, 0.15, 0.03, 0, 0, 0, 2.4, 0)
  }
  return { body: body.geometry(), lamps: lamps.geometry(), brakes: brakes.geometry() }
}

const made = new Map<number, Parts>()
export function carParts(look: number): Parts {
  let parts = made.get(look)
  if (!parts) made.set(look, (parts = build(look)))
  return parts
}
export const isCarPart = (g: T.BufferGeometry) => [...made.values()].some((p) => p.body === g || p.lamps === g || p.brakes === g)
