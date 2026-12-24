// The robots' models (robots.ts): each kind as it is by its level (robotShell.ts), in two looks, each built once and
// shared by all that look so. The two that go on two legs are on a person's bones (figure.ts), moved by motion.ts; the
// rest have bones of their own (robotShapes.ts), moved by robotMotion.ts.

import type * as T from 'three'

import { ANKLE_H, ARM_X, Body, figureOf, FOREARM_L, LEG_X, rigged, THIGH_L, UPPER_ARM_L, type Build } from './figure'
import { Motion, type OnTwoLegs } from './motion'
import { RobotMotion, type Moves } from './robotMotion'
import type { RobotKind } from './robots'
import { bonesOf, isOwnShape, jointOf, shapeOf } from './robotShapes'
import { paintOf, Shell, SOOT, styleOf, TAKEN, type Style } from './robotShell'

export const LOOKS = 2

const buildOf = (kind: OnTwoLegs): Build => ({ legX: LEG_X + 0.015, armX: ARM_X + (kind === 'riot' ? 0.05 : 0.015) })

function onTwoLegs(kind: OnTwoLegs, style: Style, look: number) {
  const isRiot = kind === 'riot'
  const p = paintOf(kind, style, look)
  const whole = new Body(look * 13 + (isRiot ? 8 : 5), buildOf(kind))
  const [hips, chest, head] = (['hips', 'chest', 'head'] as const).map((n) => new Shell(whole.bone(n), style, p))
  const { isWorn, isRemade } = chest
  const wide = isRiot ? 1.16 : 1
  const side = look % 2 ? 1 : -1
  // The waist, thin and dark; the pelvis; the chest in two plates, a light in it.
  hips.box(0.2 * wide, 0.12, 0.15, p.joint, 0, 0.88, 0)
  hips.plate(0.25 * wide, 0.1, 0.17, 0, 0.82, 0, p.shade)
  chest.box(0.15 * wide, 0.16, 0.12, p.joint, 0, 0.98, 0)
  chest.box(0.165 * wide, 0.018, 0.135, p.metal, 0, 1.05, 0)
  chest.plate(0.33 * wide, 0.25, 0.21, 0, 1.13, 0)
  chest.plate(0.24 * wide, 0.09, 0.19, 0, 1.36, -0.005, p.shade)
  chest.box(0.2 * wide, 0.26, 0.05, p.joint, 0, 1.11, -0.125)
  chest.box(0.09, 0.026, 0.012, p.mark, side * 0.09, 1.31, 0.108)
  chest.light(0, 1.225, 0.108, 0.05, 0.05, 0.012, 1.3)
  head.box(0.075, 0.09, 0.075, p.joint, 0, 1.4, 0.01)
  const y = 1.48
  if (isRiot) {
    head.plate(0.21, 0.2, 0.22, 0, y, 0.005)
    head.box(0.23, 0.05, 0.24, p.shade, 0, y + 0.17, 0)
    head.box(0.18, 0.09, 0.02, p.face, 0, y + 0.06, 0.115)
    head.light(0, y + 0.11, 0.127, 0.15, 0.02, 0.01)
    chest.plate(0.42, 0.13, 0.26, 0, 1.27, 0)
    chest.box(0.24, 0.05, 0.012, p.mark, 0, 1.31, 0.134)
  } else {
    head.plate(0.17, 0.2, 0.18, 0, y, 0.015)
    head.plate(0.13, 0.03, 0.14, 0, y + 0.2, 0.01)
    head.box(0.145, 0.15, 0.012, p.face, 0, y + 0.025, 0.108)
    for (const s of [-1, 1]) head.box(0.02, 0.07, 0.07, p.shade, s * 0.092, y + 0.065, 0.01)
    if (isRemade) for (const [x, up] of [[0, 0.135], [-0.042, 0.075], [0.042, 0.075]]) head.light(x, y + up, 0.116, 0.036, 0.036, 0.01)
    else for (const s of [-1, 1]) if (!isWorn || s !== side) head.light(s * 0.034, y + 0.115, 0.116, 0.034, 0.024, 0.008)
  }
  if (isWorn) {
    chest.box(0.13, 0.12, 0.02, p.joint, -side * 0.08, 1.15, 0.1)
    chest.box(0.34 * wide, 0.05, 0.215, SOOT, 0, 1.13, 0)
    chest.wires(-side * 0.1, 1.14, 0.11, 3, 0.2)
    head.box(0.05, 0.09, 0.05, p.joint, side * 0.07, y + 0.13, 0.07)
  }
  if (isRemade) {
    if (isRiot)
      for (const s of [-1, 1]) {
        chest.slab(0.2, 0.05, 0.28, p.shell, s * 0.29, 1.44, 0, 0, 0, -s * 0.35)
        chest.slab(0.05, 0.16, 0.26, p.shade, s * 0.33, 1.34, 0, 0, 0, s * 0.1)
        chest.box(0.05, 0.36, 0.05, TAKEN, s * 0.1, 1.16, -0.18)
      }
    else
      for (const s of [-1, 1]) {
        // Two more arms, another machine's, from its back over its shoulders.
        const arm = [[s * 0.08, 1.24, -0.13], [s * 0.34, 1.56, -0.26], [s * 0.36, 1.66, 0.16], [s * 0.27, 1.5, 0.42]]
        for (let i = 0; i < 3; i++) chest.b.beam(arm[i], arm[i + 1], 0.058 - i * 0.009, i === 1 ? TAKEN : p.joint)
        for (const f of [-1, 1]) chest.b.beam(arm[3], [arm[3][0] + f * 0.05, arm[3][1] - 0.12, arm[3][2] + 0.07], 0.02, p.metal)
      }
    chest.light(0, 1.23, 0.109, 0.012, 0.2, 0.01, 1.6)
    chest.light(0, 1.2, -0.152, 0.03, 0.22, 0.01, 1.4)
  }
  const limb = (make: (s: Shell, side: number) => void) => (b: Shell['b'], s: number) => make(new Shell(b, style, p), s)
  whole.both('leg', limb((s) => {
    s.box(0.12, 0.1, 0.1, p.joint, 0, -0.05, 0)
    s.box(0.07, THIGH_L, 0.07, p.joint, 0, -THIGH_L, 0)
    s.plate(0.12 * wide, 0.27, 0.135 * wide, 0, -0.33, 0.008, p.shell, 0.3)
  }))
  whole.both('shin', limb((s, at) => {
    s.box(0.11, 0.09, 0.09, p.metal, 0, -0.045, 0)
    s.box(0.06, 0.38, 0.06, p.joint, 0, -0.38, -0.01)
    s.plate(0.105 * wide, 0.25, 0.12 * wide, 0, -0.32, 0.01, at === side ? p.shade : p.shell, 0.3)
  }))
  whole.both('foot', limb((s) => (s.box(0.095 * wide, 0.05, 0.23, p.joint, 0, -ANKLE_H, 0.035), s.box(0.085 * wide, 0.045, 0.13, p.shade, 0, -ANKLE_H + 0.04, 0.05))))
  whole.both('arm', limb((s, at) => {
    s.box(0.055, UPPER_ARM_L, 0.055, p.joint, 0, -UPPER_ARM_L, 0)
    s.plate(0.12 * wide, 0.12, 0.13 * wide, at * 0.012, -0.055, 0)
    s.plate(0.085 * wide, 0.15, 0.095 * wide, 0, -0.24, 0, p.shell, 0.35)
  }))
  whole.both('fore', limb((s, at) => {
    s.box(0.085, 0.075, 0.075, p.metal, 0, -0.037, 0)
    // (Worn, one has lost a hand.)
    if (isWorn && !isRiot && at === side) return s.box(0.05, 0.2, 0.05, p.joint, 0, -0.22, 0), s.wires(0, -0.22, 0, 3, 0.14)
    s.plate(0.08 * wide, 0.2, 0.09 * wide, 0, -0.24, 0, at === side ? p.shade : p.shell, 0.15)
    s.box(0.07, 0.07, 0.05, p.joint, 0, -FOREARM_L - 0.035, 0)
    if (!isRiot) for (const f of [-1, 0, 1]) s.box(0.016, 0.075, 0.02, p.metal, f * 0.024, -FOREARM_L - 0.1, 0.01)
    // Its baton at the right, and at the left its shield, before it as the forearm is level: a window in it, a frame round it.
    else if (at < 0) s.slab(0.04, 0.04, 0.5, '#15181b', 0, -FOREARM_L - 0.05, 0.22), s.light(0, -FOREARM_L - 0.05, 0.47, 0.045, 0.045, 0.05, 1.5, '#58c7ff')
    else
      s.b.in(0.07, -0.16, 0.12, 0, () => {
        const [w, h, frame] = [0.56, 1, isRemade ? p.mark : '#1d242b']
        s.slab(w, 0.035, h, isRemade ? '#22272c' : '#46545f', 0, 0, 0)
        for (const k of [-1, 1]) s.slab(0.04, 0.05, h + 0.03, frame, (k * w) / 2, 0, 0), s.slab(w, 0.05, 0.04, frame, 0, 0, (k * h) / 2)
        s.slab(0.34, 0.036, 0.13, '#a9c0c8', 0, -0.004, 0.27)
        s.slab(0.4, 0.038, 0.09, isRemade ? '#2a0f0c' : p.mark, 0, -0.004, -0.02)
        if (isWorn) for (const [x, z] of [[-0.12, 0.1], [0.16, -0.2], [0.05, -0.33], [-0.18, -0.3]]) s.slab(0.05, 0.04, 0.05, SOOT, x, -0.006, z, 0, 0.6)
        if (isRemade) for (const k of [-1, 1]) s.slab(0.06, 0.03, 0.96, TAKEN, k * 0.17, 0.02, 0)
      })
  }))
  return whole.geometry()
}

const made = new Map<string, T.BufferGeometry>()
export function robotGeometry(kind: RobotKind, id: number, level: number) {
  const [style, look] = [styleOf(level), id % LOOKS]
  const key = `${kind}/${style}/${look}`
  let g = made.get(key)
  if (!g) made.set(key, (g = isOwnShape(kind) ? shapeOf(kind, style, look) : onTwoLegs(kind, style, look)))
  return g
}
export const isShared = (g: T.BufferGeometry) => [...made.values()].includes(g)

export type RobotBody = { mesh: T.SkinnedMesh; motion: Moves; /** Its bones turned as its motion has them now. */ bend: () => void }
/** One of them on its bones, and what moves it. */
export function robotBody(kind: RobotKind, id: number, level: number, material: T.Material): RobotBody {
  const geometry = robotGeometry(kind, id, level)
  if (isOwnShape(kind)) {
    const motion = new RobotMotion(kind, id)
    const { mesh, bones } = rigged(geometry, material, bonesOf(kind), jointOf(kind))
    return { mesh, motion, bend: () => motion.bend(bones) }
  }
  const motion = new Motion(kind, id, styleOf(level) === 'worn')
  const { mesh, bones } = figureOf(geometry, material, buildOf(kind))
  return { mesh, motion, bend: () => motion.bend(bones, null) }
}
