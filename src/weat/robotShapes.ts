// The robots that are not shaped as a person is: what they are built of and the bones they have, each part whole on its
// bone. Their front is +z, their right side −x, and they are built as they stand on the ground, or hang over it.
// robotMotion.ts moves the bones.

import type * as T from 'three'

import { jointed, type Joint } from './figure'
import { Builder } from './model'
import { SENTRY_MUZZLE, type RobotKind } from './robots'
import { MUD, paintOf, RUST, Shell, SOOT, TAKEN, type Style } from './robotShell'

export type OwnShape = Exclude<RobotKind, 'humanoid' | 'riot'>
export const isOwnShape = (kind: RobotKind): kind is OwnShape => kind !== 'humanoid' && kind !== 'riot'

/** A wheel's radius, and how far apart the bars of a track are. */
export const WHEEL_R = 0.1
export const BAR_EVERY = 0.13
/** How high the back of a hound is, how long the upper and the lower half of its leg, and how high the middle of its foot; where its legs are. */
export const HOUND = { h: 0.6, thigh: 0.3, shin: 0.36, foot: 0.035, x: 0.17, z: 0.29 } as const
export const HOUND_LEGS = [['FR', -1, 1], ['FL', 1, 1], ['BR', -1, -1], ['BL', 1, -1]] as const
/** How high a sprayer hangs, and how low it can sink from there till it is on its feet. */
export const HOVER_H = 1.32
export const HOVER_DROP = 0.83
export const ROTORS = [0, 1, 2, 3, 4, 5] as const

const base: Joint = { of: null, at: [0, 0, 0] }
const on = (of: string, x: number, y: number, z: number): Joint => ({ of, at: [x, y, z] })
/** `base`, the first of each: all of it, on the point it stands at. */
const BONES: Record<OwnShape, Record<string, Joint>> = {
  courier: { base, body: on('base', 0, 0.12, 0), axleF: on('base', 0, WHEEL_R, 0.27), axleM: on('base', 0, WHEEL_R, 0.02), axleB: on('base', 0, WHEEL_R, -0.26), mast: on('body', -0.17, 0.48, -0.28), lid: on('body', -0.2, 0.4, 0), saw: on('body', 0, 0.17, 0.48) },
  hound: {
    base,
    body: on('base', 0, HOUND.h, 0),
    arm: on('body', 0, 0.7, 0.12),
    fore: on('arm', 0, 0.96, -0.04),
    jaw: on('fore', 0, 0.92, 0.32),
    ...Object.fromEntries(HOUND_LEGS.flatMap(([n, x, z]) => [[`hip${n}`, on('body', x * HOUND.x, HOUND.h, z * HOUND.z)], [`knee${n}`, on(`hip${n}`, x * HOUND.x, HOUND.h - HOUND.thigh, z * HOUND.z)]])),
  },
  charger: { base, axleF: on('base', 0, WHEEL_R, 0.2), axleB: on('base', 0, WHEEL_R, -0.2), body: on('base', 0, 0.2, 0), cells: on('body', 0, 0.75, 0.14), sides: on('body', 0, 0.75, -0.02), cable: on('body', 0.28, 1.2, 0), plug: on('cable', 0.36, 0.72, 0.04), arm: on('body', -0.26, 1.15, 0) },
  sprayer: { base, body: on('base', 0, HOVER_H, 0), boom: on('body', 0, HOVER_H - 0.18, 0.04), ...Object.fromEntries(ROTORS.map((i) => [`rotor${i}`, on('body', ...rotorAt(i))])) },
  patrol: { base, body: on('base', 0, 0.1, 0), head: on('body', 0, 1.14, 0), lamp: on('head', 0, 1.56, 0), horns: on('body', 0, 1.12, 0.04) },
  sentry: { base, turret: on('base', 0, 0.42, 0), guns: on('turret', 0, SENTRY_MUZZLE.h, 0), barrels: on('guns', 0, SENTRY_MUZZLE.h, 0.16), lamp: on('turret', 0, 1.16, -0.16) },
  demolisher: { base, trackR: on('base', 0, 0, 0), trackL: on('base', 0, 0, 0), turret: on('base', 0, 0.5, -0.03), boom: on('turret', 0, 0.86, 0.1), stick: on('boom', 0, 1.72, -0.12), breaker: on('stick', 0, 2.02, 0.5), claw: on('turret', 0.26, 0.86, 0.1), grab: on('claw', 0.62, 1.4, 0.2) },
}
function rotorAt(i: number): [number, number, number] {
  const a = (i / 6) * Math.PI * 2 + 0.52
  return [Math.sin(a) * 0.52, HOVER_H + 0.13, Math.cos(a) * 0.52]
}
export const bonesOf = (kind: OwnShape) => Object.keys(BONES[kind])
export const jointOf = (kind: OwnShape) => (bone: string) => BONES[kind][bone]

type On = (bone: string) => Shell

function courier(on: On) {
  const [d, mast, lid] = [on('body'), on('mast'), on('lid')]
  const { p, isWorn, isRemade, b } = d
  for (const [axle, z] of [['axleF', 0.27], ['axleM', 0.02], ['axleB', -0.26]] as const) for (const x of [-1, 1]) if (!(isWorn && x > 0 && axle === 'axleF')) on(axle).wheel(x * 0.24, WHEEL_R, z, WHEEL_R, 0.075)
  d.box(0.36, 0.1, 0.66, p.joint, 0, 0.12, 0)
  d.plate(0.46, 0.2, 0.7, 0, 0.2, 0)
  d.box(0.475, 0.035, 0.715, p.mark, 0, 0.27, 0)
  // The lid; worn, torn half open over what it carried.
  if (isWorn) d.box(0.38, 0.03, 0.56, p.joint, 0, 0.4, 0), lid.slab(0.04, 0.4, 0.58, d.tone(p.shade), -0.2, 0.52, -0.05, 0, 0, 0.35), d.box(0.16, 0.1, 0.18, '#b08a5a', 0.06, 0.4, 0.1, 0.3), d.box(0.12, 0.08, 0.14, '#b08a5a', 0.02, 0.4, -0.14, -0.4)
  else lid.plate(0.4, 0.11, 0.6, 0, 0.4, -0.02, p.shade)
  d.box(0.36, 0.13, 0.02, p.face, 0, 0.24, 0.352)
  for (const s of [-1, 1]) if (!isWorn || s < 0) d.light(s * 0.1, 0.315, 0.364, 0.075, 0.05, 0.01)
  // The mast with its flag, that drivers may see it.
  mast.box(0.018, isWorn ? 0.3 : 0.62, 0.018, p.joint, -0.17, 0.48, -0.28)
  if (isWorn) mast.b.beam([-0.17, 0.77, -0.28], [0.03, 0.62, -0.4], 0.018, p.joint), d.wires(0.23, 0.26, 0.26, 3, 0.16)
  else if (isRemade) mast.light(-0.17, 1.1, -0.28, 0.04, 0.05, 0.04)
  else mast.box(0.15, 0.11, 0.012, '#f0702a', -0.1, 0.97, -0.28)
  if (!isRemade) return
  // A saw at its front.
  const saw = on('saw')
  saw.b.part('tube', p.metal, 0, 0.17, 0.48, 0.2, 0.018, 0.2, 0, 0, 0, 0, 0)
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2
    saw.b.part('gem', '#8d959a', Math.sin(a) * 0.2, 0.17, 0.48 + Math.cos(a) * 0.2, 0.035, 0.012, 0.05, 0, a + 0.5, 0, 0, 0)
  }
  b.beam([0, 0.2, 0.3], [0, 0.2, 0.48], 0.06, p.joint)
  for (const s of [-1, 1]) b.beam([s * 0.25, 0.24, 0.1], [s * 0.12, 0.2, 0.46], 0.04, TAKEN)
  lid.light(0, 0.515, -0.02, 0.02, 0.01, 0.5, 1.5)
}

function hound(on: On) {
  const [d, arm, fore, jaw] = [on('body'), on('arm'), on('fore'), on('jaw')]
  const { p, isWorn, isRemade } = d
  const y = HOUND.h
  d.plate(0.2, 0.15, 0.62, 0, y - 0.05, 0)
  d.box(0.215, 0.05, 0.5, p.joint, 0, y - 0.075, 0)
  d.box(0.05, 0.02, 0.44, p.mark, 0, y + 0.1, -0.02)
  for (const z of [0.29, -0.29]) d.box(0.23, 0.13, 0.1, p.shade, 0, y - 0.045, z)
  d.box(0.17, 0.11, 0.07, p.face, 0, y - 0.03, 0.365)
  for (const s of [-1, 1]) if (!isWorn || s > 0) d.light(s * 0.045, y + 0.035, 0.403, 0.035, 0.03, 0.01)
  for (const [n, sx, sz] of HOUND_LEGS) {
    const [x, z] = [sx * HOUND.x, sz * HOUND.z]
    const [hip, knee] = [on(`hip${n}`), on(`knee${n}`)]
    hip.box(0.1, 0.13, 0.13, p.joint, x - sx * 0.02, y - 0.065, z)
    hip.box(0.075, HOUND.thigh, 0.1, isWorn && n === 'FL' ? p.metal : d.tone(p.shell), x, y - HOUND.thigh, z)
    knee.box(0.055, 0.07, 0.07, p.metal, x, y - HOUND.thigh - 0.035, z)
    knee.box(0.042, HOUND.shin, 0.045, p.joint, x, y - HOUND.thigh - HOUND.shin, z)
    knee.box(0.06, 0.05, 0.07, '#1b1d1f', x, y - HOUND.thigh - HOUND.shin - 0.03, z)
  }
  // The arm on its back, made to open doors.
  const k = isRemade ? 1.35 : 1
  arm.b.beam([0, 0.7, 0.12], [0, 0.96, -0.04], 0.055 * k, p.joint)
  fore.b.beam([0, 0.96, -0.04], [0, 0.92, 0.32], 0.047 * k, p.shade)
  fore.box(0.08 * k, 0.07, 0.07, p.metal, 0, 0.925, -0.04)
  jaw.box(0.07 * k, 0.06, 0.05, p.joint, 0, 0.89, 0.33)
  for (const s of [-1, 1]) jaw.b.beam([s * 0.028 * k, 0.92, 0.34], [s * (isRemade ? 0.05 : 0.03), 0.9, isRemade ? 0.6 : 0.46], 0.024, p.metal, 0, isRemade ? 'gem' : 'box')
  if (isWorn) d.wires(0.1, y - 0.02, -0.1, 3, 0.2), d.box(0.1, 0.1, 0.16, p.joint, 0.07, y - 0.02, 0.1), d.box(0.21, 0.03, 0.2, SOOT, 0, y + 0.085, -0.2)
  if (!isRemade) return
  // Another's lenses on a mast, and a battery slung on its back.
  d.box(0.17, 0.09, 0.2, TAKEN, 0, y + 0.1, -0.2)
  d.box(0.03, 0.2, 0.03, p.joint, 0.08, y + 0.1, 0.24)
  d.box(0.13, 0.06, 0.06, p.face, 0.08, y + 0.29, 0.25)
  for (const s of [-1, 1]) d.light(0.08 + s * 0.032, y + 0.32, 0.283, 0.034, 0.03, 0.008), d.light(s * 0.102, y + 0.03, 0, 0.008, 0.015, 0.4, 1.5)
}

function charger(on: On) {
  const [d, cells, sides, cable, plug] = [on('body'), on('cells'), on('sides'), on('cable'), on('plug')]
  const { p, b, isWorn, isRemade } = d
  for (const [axle, z] of [['axleF', 0.2], ['axleB', -0.2]] as const) for (const x of [-1, 1]) on(axle).wheel(x * 0.24, WHEEL_R, z, WHEEL_R, 0.08)
  d.box(0.56, 0.14, 0.62, p.joint, 0, 0.1, 0)
  d.box(0.58, 0.05, 0.64, p.mark, 0, 0.2, 0)
  // The cabinet; its screen, and under that the cells, so swollen that its front is off, and hot between them till they glow.
  d.plate(0.5, 1.2, 0.46, 0, 0.25, -0.02)
  d.box(0.52, 0.09, 0.5, p.shade, 0, 1.45, -0.01)
  d.box(0.36, 0.3, 0.02, p.face, 0, 1.08, 0.215)
  for (const s of [-1, 1]) if (!isWorn || s < 0) d.light(s * 0.07, 1.27, 0.23, 0.06, 0.045, 0.01)
  for (let i = 0; i < 4; i++) d.box(0.1, 0.07, 0.01, i % 2 ? '#1d2023' : '#e2b32f', -0.15 + i * 0.1, 0.3, 0.214)
  d.box(0.38, 0.56, 0.02, '#1a1512', 0, 0.45, 0.214)
  const wide = isRemade ? 1.25 : 1
  for (let i = 0; i < 5; i++) {
    const y = 0.52 + i * 0.1
    cells.slab(0.33 * wide, 0.07, 0.1 * wide, isWorn && i === 1 ? '#5a4c42' : '#aeb5b8', (i % 2 ? 1 : -1) * 0.01, y, 0.225 + (i === 2 ? 0.03 : i % 2 ? 0.015 : 0), 0, i % 2 ? 0.05 : -0.05)
    if (i < 4) cells.light(0, y + 0.05, 0.226, 0.33, 0.022, 0.03, 1.5, '#ff7a1e')
  }
  // (Its sides pushed out from within.)
  for (const s of [-1, 1]) sides.box(0.05 * wide, 0.62, 0.34, d.tone(p.shade), s * 0.262, 0.44, -0.02), sides.box(0.04 * wide, 0.42, 0.24, d.tone(p.shell), s * (0.295 + (wide - 1) * 0.06), 0.54, -0.02)
  // The cable it filled cars by, and its plug.
  d.box(0.05, 0.16, 0.12, p.joint, 0.275, 1.12, 0)
  cable.b.beam([0.28, 1.2, 0], [0.36, 0.72, 0.04], 0.045, '#17191c')
  plug.b.beam([0.36, 0.72, 0.04], [0.37, 0.36, 0.12], 0.04, '#17191c')
  plug.box(0.075, 0.13, 0.07, p.mark, 0.37, 0.24, 0.13)
  d.light(0, 1.58, -0.05, 0.08, 0.08, 0.08, 1.1, isRemade ? '#5a1a14' : '#d8492c')
  if (isWorn) d.wires(-0.18, 1.06, 0.22, 3, 0.22), sides.slab(0.03, 0.62, 0.3, d.tone(p.shade), -0.3, 0.6, 0.27, 0, -0.6, 0.06), d.box(0.505, 0.16, 0.465, SOOT, 0, 1.2, -0.025)
  if (!isRemade) return
  // Coils at its top, live, and an arm that holds a second plug out.
  for (const s of [-1, 1]) {
    d.box(0.07, 0.24, 0.07, TAKEN, s * 0.17, 1.54, -0.08)
    for (let i = 0; i < 3; i++) d.box(0.1, 0.025, 0.1, p.metal, s * 0.17, 1.58 + i * 0.07, -0.08)
    b.part('gem', '#7ad0ff', s * 0.17, 1.83, -0.08, 0.05, 0.05, 0.05, 0, 0, 0, 1.6, 0)
  }
  const arm = on('arm')
  arm.b.beam([-0.26, 1.15, 0], [-0.46, 1.32, 0.14], 0.06, p.joint)
  arm.b.beam([-0.46, 1.32, 0.14], [-0.4, 1.1, 0.5], 0.05, p.metal)
  arm.box(0.08, 0.08, 0.12, TAKEN, -0.4, 1.05, 0.54)
  for (const s of [-1, 1]) arm.light(-0.4 + s * 0.022, 1.09, 0.63, 0.015, 0.015, 0.07, 1.4, '#7ad0ff')
  d.light(0, 0.85, -0.255, 0.06, 0.9, 0.01, 1.4)
}

const LIQUID = '#a6d63c'
function sprayer(on: On) {
  const [d, boom] = [on('body'), on('boom')]
  const { p, b, isWorn, isRemade } = d
  const y = HOVER_H
  d.plate(0.3, 0.12, 0.36, 0, y, 0)
  d.box(0.2, 0.06, 0.26, p.mark, 0, y + 0.115, 0)
  d.box(0.18, 0.09, 0.05, p.face, 0, y + 0.01, 0.2)
  d.light(0, y + 0.055, 0.229, 0.1, 0.03, 0.008)
  // Six arms, each with a rotor; worn, one has none.
  for (const i of ROTORS) {
    const [x, , z] = rotorAt(i)
    b.beam([x * 0.2, y + 0.06, z * 0.2], [x, y + 0.08, z], 0.038, p.joint)
    d.box(0.07, 0.09, 0.07, isRemade ? TAKEN : p.metal, x, y + 0.055, z)
    if (!isWorn || i !== 4) for (const t of [0, 1]) on(`rotor${i}`).box(0.44, 0.01, 0.042, isRemade ? '#8d959a' : '#30353a', x, y + 0.15, z, i * 0.7 + (t * Math.PI) / 2)
  }
  // The tank, with what is in it to be seen, and the bar with its nozzles; the feet it lands on.
  d.box(0.3, 0.2, 0.26, isRemade ? '#30363a' : '#e9ebe3', 0, y - 0.22, -0.02)
  d.light(0, y - 0.12, 0.115, 0.2, 0.11, 0.012, 0.7, LIQUID)
  for (const s of [-1, 1]) d.light(s * 0.153, y - 0.12, -0.02, 0.01, 0.1, 0.18, 0.6, LIQUID)
  boom.box(0.9, 0.024, 0.024, p.metal, 0, y - 0.29, 0.06)
  boom.box(0.03, 0.1, 0.03, p.joint, 0, y - 0.27, 0.05)
  for (const x of [-0.42, -0.21, 0, 0.21, 0.42]) boom.box(0.035, 0.05, 0.035, '#3a4046', x, y - 0.335, 0.06)
  for (const s of [-1, 1]) {
    b.beam([s * 0.13, y - 0.02, 0], [s * 0.27, y - 0.46, 0], 0.024, p.joint)
    if (!isWorn || s < 0) d.box(0.024, 0.024, 0.46, p.joint, s * 0.27, y - 0.47, 0)
  }
  if (isWorn) d.wires(0.08, y, -0.17, 3, 0.24), d.box(0.31, 0.04, 0.27, MUD, 0, y - 0.21, -0.02), boom.light(0.05, y - 0.4, 0.06, 0.012, 0.14, 0.012, 0.5, LIQUID)
  if (!isRemade) return
  for (const s of [-1, 1]) {
    // A drum more at each side, and a lance.
    b.part('tube', TAKEN, s * 0.24, y - 0.13, -0.02, 0.075, 0.3, 0.075, Math.PI / 2, 0, 0, 0, 0)
    d.light(s * 0.24, y - 0.13, 0.135, 0.07, 0.07, 0.01, 0.8, LIQUID)
    boom.b.beam([s * 0.07, y - 0.24, 0.1], [s * 0.05, y - 0.32, 0.46], 0.026, p.metal)
  }
}

/** A shape turned round a line that stands up: rings of `at` (how wide, how high). */
function lathe(b: Builder, at: readonly (readonly [number, number])[], c: string) {
  const SIDES = 10
  const [corners, normals]: number[][] = [[], []]
  for (let i = 0; i < at.length - 1; i++)
    for (let k = 0; k < SIDES; k++) {
      const [[r0, y0], [r1, y1]] = [at[i], at[i + 1]]
      const [a0, a1] = [(k / SIDES) * Math.PI * 2, ((k + 1) / SIDES) * Math.PI * 2]
      const put = (r: number, y: number, a: number) => (corners.push(Math.sin(a) * r, y, Math.cos(a) * r), normals.push(Math.sin(a), (r0 - r1) / Math.max(0.001, y1 - y0), Math.cos(a)))
      put(r0, y0, a0), put(r0, y0, a1), put(r1, y1, a1)
      if (r1) put(r0, y0, a0), put(r1, y1, a1), put(r1, y1, a0)
    }
  b.faces(c, corners, normals)
}

function patrol(on: On) {
  const [d, head, lamp, horns] = [on('body'), on('head'), on('lamp'), on('horns')]
  const { p, b, isWorn, isRemade } = d
  // A tall smooth body, narrower and narrower; a ring of cameras, that turns; a dome.
  lathe(b, [[0, 0.05], [0.34, 0.05], [0.34, 0.14]], p.joint)
  lathe(b, [[0.36, 0.13], [0.365, 0.3], [0.335, 0.62], [0.292, 0.94]], d.tone(p.shell))
  lathe(b, [[0.296, 0.94], [0.284, 1.02]], d.tone(p.shade))
  lathe(b, [[0.28, 1.02], [0.258, 1.14]], d.tone(p.shell))
  lathe(head.b, [[0.262, 1.14], [0.248, 1.27]], p.face)
  lathe(head.b, [[0.25, 1.27], [0.232, 1.37], [0.17, 1.47], [0.07, 1.525], [0, 1.53]], d.tone(p.shell))
  for (const i of [-1, 0, 1]) if (!isWorn || i < 1) head.light(i * 0.1, 1.205, 0.252 - Math.abs(i) * 0.025, 0.065, 0.04, 0.02)
  d.box(0.17, 0.2, 0.02, p.joint, 0, 0.5, 0.335)
  for (const y of [0.54, 0.6]) d.box(0.14, 0.02, 0.03, p.metal, 0, y, 0.335)
  d.box(0.13, 0.045, 0.02, p.mark, 0, 0.84, 0.3)
  // The siren: a horn at each side, two lamps on top.
  const wide = isRemade ? 1.8 : 1
  for (const s of [-1, 1]) horns.b.part('cone', isRemade ? p.shade : p.metal, s * (0.24 + 0.03 * wide), 1.12, 0.04 * wide, 0.075 * wide, 0.12 * wide, 0.075 * wide, -Math.PI / 2, 0, 0, 0, 0)
  head.box(0.16, 0.03, 0.16, '#1d2023', 0, 1.53, 0)
  lamp.light(-0.045, 1.6, 0, 0.075, 0.08, 0.08, 2)
  lamp.light(0.045, 1.6, 0, 0.075, 0.08, 0.08, 1.6, '#3a7dff')
  if (isWorn) d.box(0.22, 0.2, 0.05, p.joint, 0.15, 0.84, 0.21, 0.6), d.wires(0.17, 0.98, 0.25, 3, 0.26), lathe(b, [[0.352, 0.46], [0.347, 0.52]], SOOT), lathe(b, [[0.367, 0.2], [0.369, 0.25]], RUST)
  if (!isRemade) return
  // Aerials it has gathered.
  for (const [x, h, z] of [[-0.15, 0.46, -0.1], [0.12, 0.6, -0.12], [0, 0.36, -0.17]]) {
    head.box(0.022, h, 0.022, p.metal, x, 1.42, z)
    for (const i of [0, 1]) head.box(0.2 - i * 0.07, 0.014, 0.014, TAKEN, x, 1.37 + h - i * 0.09, z, 0.3)
  }
  for (const s of [-1, 1]) d.light(s * 0.13, 0.4, 0.33, 0.015, 0.2, 0.02, 1.5)
}

/** A gun on a mount that is bolted down: it turns, and goes nowhere. */
function sentry(on: On) {
  const [d, turret, guns, barrels, lamp] = [on('base'), on('turret'), on('guns'), on('barrels'), on('lamp')]
  const { p, b, isWorn, isRemade } = d
  const { h, out } = SENTRY_MUZZLE
  // Its foot, with bolts round it, and the ring it turns on.
  b.part('tube', p.joint, 0, 0.05, 0, 0.5, 0.1, 0.5, 0, 0, 0, 0, 0)
  for (let i = 0; i < 6; i++) d.box(0.07, 0.05, 0.07, p.metal, Math.sin((i / 6) * Math.PI * 2) * 0.42, 0.1, Math.cos((i / 6) * Math.PI * 2) * 0.42, i)
  b.part('tube', p.shade, 0, 0.22, 0, 0.28, 0.24, 0.28, 0, 0, 0, 0, 0)
  b.part('tube', p.metal, 0, 0.37, 0, 0.34, 0.07, 0.34, 0, 0, 0, 0, 0)
  // Two cheeks that hold the gun, a shield before it, the rounds behind.
  turret.box(0.62, 0.1, 0.56, p.joint, 0, 0.41, -0.03)
  for (const s of [-1, 1]) turret.plate(0.12, 0.52, 0.46, s * 0.31, 0.46, -0.02), turret.box(0.13, 0.05, 0.47, p.mark, s * 0.31, 0.56, -0.02), turret.b.part('tube', p.metal, s * 0.38, h, 0, 0.09, 0.05, 0.09, 0, 0, Math.PI / 2, 0, 0)
  turret.plate(0.44, 0.3, 0.22, 0, 0.5, -0.32, p.shade)
  turret.box(0.46, 0.05, 0.06, p.joint, 0, 1, -0.16)
  // Its eye over the gun; two barrels, one beside the other.
  guns.plate(0.42, 0.26, 0.5, 0, h - 0.13, -0.04, p.shell)
  guns.box(0.3, 0.13, 0.08, p.face, 0, h + 0.13, 0.14)
  if (!isWorn) guns.light(-0.08, h + 0.195, 0.185, 0.06, 0.05, 0.012)
  guns.light(0.05, h + 0.195, 0.185, 0.12, 0.05, 0.012, 2)
  for (const s of [-1, 1]) {
    barrels.b.beam([s * 0.1, h, 0.16], [s * 0.1, h, out], 0.075, p.metal)
    barrels.box(0.12, 0.12, 0.14, p.joint, s * 0.1, h - 0.06, out - 0.06)
    barrels.box(0.1, 0.1, 0.2, p.shade, s * 0.1, h - 0.05, 0.3)
  }
  lamp.light(0, 1.16, -0.16, 0.13, 0.09, 0.07, 2)
  d.box(0.06, 0.14, 0.06, p.joint, 0, 1.02, -0.16)
  if (isWorn) d.wires(0.2, 0.5, 0.26, 3, 0.24), turret.box(0.13, 0.12, 0.47, RUST, 0.312, 0.7, -0.02)
  if (!isRemade) return
  // Plates of others over its front, and a lit line down each side.
  for (const s of [-1, 1]) turret.slab(0.24, 0.42, 0.04, TAKEN, s * 0.3, 0.66, 0.26, -0.18, s * 0.35, 0), turret.light(s * 0.374, 0.5, -0.17, 0.008, 0.36, 0.03, 1.6)
}

function demolisher(on: On) {
  const [d, turret, boom, stick, breaker] = [on('base'), on('turret'), on('boom'), on('stick'), on('breaker')]
  const { p, isWorn, isRemade } = d
  for (const [track, s] of [['trackR', -1], ['trackL', 1]] as const) {
    d.box(0.2, 0.26, 0.86, '#1e2124', s * 0.32, 0.03, 0)
    d.box(0.21, 0.12, 0.98, '#1e2124', s * 0.32, 0.1, 0)
    for (let i = 0; i < 6; i++) on(track).box(0.225, 0.02, 0.05, '#4a4f54', s * 0.32, 0.29, -0.39 + i * BAR_EVERY)
    for (const z of [-0.33, 0, 0.33]) d.box(0.02, 0.12, 0.12, p.metal, s * 0.425, 0.1, z)
    // Its feet, folded up at its sides.
    for (const z of [-1, 1]) d.b.beam([s * 0.3, 0.42, z * 0.34], [s * 0.6, 0.66, z * 0.45], 0.09, p.shade), d.b.beam([s * 0.6, 0.66, z * 0.45], [s * 0.63, 0.24, z * 0.51], 0.07, p.joint)
  }
  d.box(0.46, 0.16, 0.76, p.joint, 0, 0.26, 0)
  turret.box(0.42, 0.1, 0.42, p.metal, 0, 0.42, -0.03)
  turret.plate(0.6, 0.42, 0.66, 0, 0.51, -0.12)
  turret.plate(0.52, 0.14, 0.44, 0, 0.93, -0.2, p.shade)
  for (const y of [0.62, 0.72]) turret.box(0.4, 0.03, 0.014, p.joint, 0, y, -0.455)
  for (let i = 0; i < 5; i++) turret.box(0.12, 0.06, 0.01, i % 2 ? p.mark : '#f1efe6', -0.24 + i * 0.12, 0.515, 0.214)
  // Where one sat, once: the lamps it works by.
  turret.box(0.34, 0.12, 0.08, p.face, 0, 0.74, 0.21)
  for (const s of [-1, 1]) if (!isWorn || s > 0) turret.light(s * 0.09, 0.8, 0.254, 0.09, 0.05, 0.012, 1.9)
  // The arm: up, over, and down to the breaker.
  const at = [[0, 0.86, 0.1], [0, 1.72, -0.12], [0, 2.02, 0.5], [0, 1.5, 0.86]]
  boom.b.beam(at[0], at[1], 0.2, d.tone(p.shell))
  boom.b.beam([0, 0.98, 0.26], [0, 1.6, 0.06], 0.07, p.metal)
  stick.box(0.26, 0.2, 0.2, p.joint, 0, 1.62, -0.12)
  stick.b.beam(at[1], at[2], 0.17, d.tone(p.shell))
  stick.b.beam([0, 1.95, -0.05], [0, 2.2, 0.42], 0.065, p.metal)
  breaker.box(0.24, 0.18, 0.18, p.joint, 0, 1.93, 0.5)
  breaker.b.beam(at[2], at[3], 0.14, p.shade)
  breaker.b.beam([0, 1.52, 0.86], [0, 1.16, 0.98], 0.18, p.joint)
  breaker.b.beam([0, 1.2, 0.97], [0, 0.78, 1.1], 0.07, '#a9b0b5')
  turret.light(0.2, 1.12, -0.3, 0.08, 0.09, 0.08, 1.5, '#ff9a2a')
  if (isWorn) turret.box(0.62, 0.1, 0.4, SOOT, 0, 0.75, -0.2), turret.box(0.3, 0.2, 0.03, p.joint, 0.12, 0.58, 0.205), turret.wires(0.15, 0.78, 0.23, 4, 0.26), turret.box(0.18, 0.05, 0.67, RUST, 0.22, 0.5, -0.12)
  if (!isRemade) return
  // A second arm, with a claw.
  const [claw, grab] = [on('claw'), on('grab')]
  claw.b.beam([0.26, 0.86, 0.1], [0.62, 1.4, 0.2], 0.13, TAKEN)
  grab.b.beam([0.62, 1.4, 0.2], [0.58, 1.1, 0.78], 0.1, p.metal)
  for (const s of [-1, 0, 1]) grab.b.beam([0.58 + s * 0.05, 1.12, 0.76], [0.58 + s * 0.11, 0.88, 1.08], 0.04, p.metal, 0, 'gem')
  for (const s of [-1, 1]) turret.light(s * 0.302, 0.74, -0.12, 0.008, 0.03, 0.5, 1.5)
  boom.light(0.103, 1.3, -0.01, 0.01, 0.6, 0.03, 1.4)
}

const BUILDS: Record<OwnShape, (on: On) => void> = { courier, hound, charger, sprayer, patrol, sentry, demolisher }
export function shapeOf(kind: OwnShape, style: Style, look: number): T.BufferGeometry {
  const p = paintOf(kind, style, look)
  const names = bonesOf(kind)
  const shells = new Map<string, Shell>()
  BUILDS[kind]((bone) => {
    let s = shells.get(bone)
    if (!s) shells.set(bone, (s = new Shell(new Builder(look * 31 + kind.length + 3 + names.indexOf(bone)), style, p)))
    return s
  })
  return jointed([...shells].map(([bone, s]) => ({ bone: names.indexOf(bone), g: s.b.geometry() })))
}
