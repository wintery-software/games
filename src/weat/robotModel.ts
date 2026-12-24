// The robots' models (robots.ts): a body of each kind, in a few looks, each built once and shared by all that look so.
// They stand as a person does (personModel.ts), on the same bones (figure.ts); motion.ts moves them.

import type * as T from 'three'

import { ANKLE_H, ARM_X, Body, FOREARM_L, LEG_X, THIGH_L, UPPER_ARM_L, type Build } from './figure'
import type { RobotKind } from './robots'

export const LOOKS = 4

const SKIN = ['#8fa07a', '#7f9474', '#9aa58a', '#86937f']
const SKIN_DARK = ['#6b7a5a', '#5f7057', '#76806a', '#646f5f']
const HAIR = ['#2b2522', '#4a3a2c', '#5e5a55', '#1f1d1f']
const CLOTH: Record<RobotKind, readonly string[]> = {
  humanoid: ['#6d7f93', '#8a5f55', '#7b7a62', '#a39a88'],
  courier: ['#5f5a4e', '#73585a', '#4f6066', '#7a6f5c'],
  hound: ['#c4562f', '#3d4b66', '#b8912f', '#5b5f66'],
  charger: ['#8d8f6a', '#9a8a78', '#7d8b86', '#a0906c'],
  sprayer: ['#5d6b4a', '#4e5f5a', '#6c6648', '#4c5a3d'],
  patrol: ['#d8d3c6', '#c9c3bd', '#d2cbbb', '#bfc4c4'],
  riot: ['#2b3440', '#2b3440', '#2f3a36', '#2f3a36'],
  demolisher: ['#a88f3f', '#93533f', '#4f6a7d', '#6d6a5c'],
}
const TROUSERS = ['#3c3f47', '#4b4237', '#363f38', '#504a4a']
const BLOOD = '#6e1c1a'
const BONE = '#d9d0b8'

const EYE: Partial<Record<RobotKind, string>> = { sprayer: '#c8f05a', hound: '#ff9a3c', patrol: '#f4f4f0', demolisher: '#ff6a3a' }

/** How they are built: a brute is broad. */
export const buildOf = (kind: RobotKind): Build => (kind === 'demolisher' ? { legX: 0.15, armX: 0.37 } : { legX: LEG_X, armX: kind === 'charger' ? 0.27 : ARM_X })

function build(kind: RobotKind, look: number) {
  const [skin, dark, hair, cloth, trousers] = [SKIN[look], SKIN_DARK[look], HAIR[(look * 3 + kind.length) % 4], CLOTH[kind][look], TROUSERS[(look + kind.length) % 4]]
  const whole = new Body(look * 7 + kind.length, buildOf(kind))
  const [hips, body, head, loose] = (['hips', 'chest', 'head', 'loose'] as const).map((n) => whole.bone(n))
  const isWide = kind === 'demolisher'
  const [w, d] = isWide ? [0.56, 0.34] : kind === 'charger' ? [0.44, 0.34] : kind === 'patrol' || kind === 'sprayer' ? [0.28, 0.18] : [0.32, 0.2]

  // The trunk, its clothes torn open on one side.
  const side = look % 2 ? 1 : -1
  hips.box(w * 0.98, 0.14, d * 0.98, cloth, 0, 0.88, 0, 0, 0)
  body.box(w, 0.42, d, cloth, 0, 0.99, 0, 0, 0)
  body.box(w * 0.36, 0.2, d * 1.03, dark, side * w * 0.2, 0.98, 0)
  body.box(w * 0.3, 0.12, d * 1.05, BLOOD, -side * w * 0.12, 1.16, 0)
  hips.box(w * 1.02, 0.06, d * 1.04, '#2c2622', 0, 0.85, 0)
  for (const y of kind === 'courier' || look === 2 ? [1, 1.06, 1.12] : []) body.box(w * 0.28, 0.02, d * 1.08, BONE, side * w * 0.2, y, 0, 0, 0)

  // The head hangs a little forward, its jaw open.
  const [hx, hy, hz] = [side * 0.015, isWide ? 1.44 : 1.46, 0.05]
  head.box(0.11, 0.09, 0.11, dark, 0, 1.4, 0.02, 0, 0)
  head.box(0.165, 0.19, 0.18, skin, hx, hy + 0.02, hz, 0, 0)
  head.box(0.12, 0.05, 0.14, dark, hx, hy - 0.035, hz + 0.02, 0, 0)
  head.box(0.09, 0.035, 0.012, '#2a1012', hx, hy + 0.02, hz + 0.092, 0, 0)
  for (const s of [-1, 1]) head.part('box', EYE[kind] ?? '#e8e4b8', hx + s * 0.038, hy + 0.115, hz + 0.092, 0.03, 0.026, 0.012, 0, 0, 0, EYE[kind] ? 1.1 : 0.25, 0)
  if (kind === 'riot') {
    head.box(0.24, 0.15, 0.26, '#20262e', hx, hy + 0.11, hz - 0.01, 0, 0)
    head.box(0.2, 0.09, 0.03, '#4c5a66', hx, hy + 0.05, hz + 0.115, 0, 0)
    body.box(0.4, 0.42, 0.28, '#1f262e', 0, 0.96, 0, 0, 0)
    body.box(0.22, 0.07, 0.29, '#c9ced2', 0, 1.2, 0, 0, 0)
    for (const s of [-1, 1]) body.box(0.12, 0.1, 0.2, '#1f262e', s * 0.22, 1.33, 0, 0, 0)
  } else if (kind === 'hound' && look % 2 === 0) {
    head.box(0.22, 0.2, 0.17, cloth, hx, hy + 0.04, hz - 0.05, 0, 0)
  } else if (kind === 'patrol') {
    head.box(0.2, 0.05, 0.2, hair, hx, hy + 0.2, hz - 0.01, 0, 0)
    for (const s of [-1, 0, 1]) head.box(0.07, 0.42, 0.05, hair, hx + s * 0.07, hy - 0.2, hz - 0.1)
    head.box(0.1, 0.09, 0.02, '#1c0a0c', hx, hy - 0.02, hz + 0.095, 0, 0)
    // A long torn gown.
    hips.box(0.36, 0.5, 0.26, cloth, 0, 0.4, 0)
  } else if (kind !== 'demolisher' && look !== 3) {
    head.box(0.18, 0.05, 0.19, hair, hx, hy + 0.2, hz - 0.01)
    head.box(0.18, 0.12, 0.06, hair, hx, hy + 0.08, hz - 0.08)
  }
  if (kind === 'charger') {
    // Swollen till its shirt no longer meets.
    loose.part('ball', skin, 0, 1.06, 0.1, 0.33, 0.34, 0.31)
    for (const [x, y, z, r] of [[0.16, 1.2, 0.32, 0.07], [-0.14, 1.02, 0.38, 0.09], [0.08, 0.88, 0.34, 0.06], [-0.22, 1.22, 0.18, 0.06], [0.24, 0.98, 0.16, 0.07]]) loose.part('ball', '#c9c85a', x, y, z, r, r, r, 0, 0, 0, 0.35)
  } else if (kind === 'sprayer') {
    loose.part('ball', '#a9cf4a', 0, 1.4, 0.1, 0.1, 0.1, 0.09, 0, 0, 0, 0.6)
    body.box(0.07, 0.22, 0.012, '#b6d957', hx, 1.2, d / 2 + 0.006, 0, 0)
    body.part('ball', '#8fb43f', side * 0.1, 1.3, -0.1, 0.1, 0.12, 0.08, 0, 0, 0, 0.3)
  } else if (isWide) {
    body.box(0.62, 0.2, 0.36, skin, 0, 1.27, -0.02)
    body.box(0.3, 0.12, 0.2, dark, 0, 1.42, -0.08)
    for (const x of [-0.16, 0.16]) body.box(0.03, 0.42, 0.37, '#3a322c', x, 0.98, 0, 0, 0), hips.box(0.03, 0.1, 0.37, '#3a322c', x, 0.9, 0, 0, 0)
  }

  const [lw, ld] = isWide ? [0.2, 0.22] : [0.145, 0.16]
  whole.both('leg', (b) => (b.box(lw, THIGH_L + 0.03, ld, trousers, 0, -THIGH_L - 0.01, 0), b.box(lw * 1.02, 0.09, ld * 1.03, dark, 0, -THIGH_L - 0.02, 0)))
  whole.both('shin', (b) => b.box(lw * 0.94, 0.38, ld * 0.92, trousers, 0, -0.38, 0))
  whole.both('foot', (b) => b.box(lw * 0.8, 0.1, ld + 0.1, look % 2 ? '#2a2522' : dark, 0, -ANKLE_H, 0.04))
  const aw = isWide ? 0.17 : 0.085
  whole.both('arm', (b) => (b.box(aw * 1.1, 0.26, aw * 1.25, kind === 'riot' ? '#1f262e' : cloth, 0, -0.25, 0), b.box(aw * 0.97, 0.1, aw * 1.07, skin, 0, -UPPER_ARM_L - 0.03, 0)))
  whole.both('fore', (b) => {
    b.box(aw * 0.95, 0.24, aw * 1.05, skin, 0, -0.23, 0)
    b.box(aw * 0.98, 0.08, aw * 1.08, BLOOD, 0, -0.2, 0)
    b.box(aw * 0.9, 0.13, aw * 0.9, dark, 0, -FOREARM_L - 0.06, 0)
    for (const s of [-1, 0, 1]) b.box(0.016, 0.06, 0.016, BONE, s * aw * 0.3, -FOREARM_L - 0.11, aw * 0.3, 0, 0)
  })
  return whole.geometry()
}

const made = new Map<string, T.BufferGeometry>()
export function robotGeometry(kind: RobotKind, id: number) {
  const look = id % LOOKS
  const key = `${kind}${look}`
  let g = made.get(key)
  if (!g) made.set(key, (g = build(kind, look)))
  return g
}
export const isShared = (g: T.BufferGeometry) => [...made.values()].includes(g)
