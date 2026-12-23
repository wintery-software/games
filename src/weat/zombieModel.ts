// The zombies' models (zombies.ts): a body, a leg and an arm of each kind, in a few looks, each built once and shared by
// all that look so. They stand as a person does (model.ts), and stage.ts moves their limbs.

import type * as T from 'three'

import { Builder, LEG_H } from './model'
import type { ZombieKind } from './zombies'

export const LOOKS = 4
type Parts = { body: T.BufferGeometry; leg: T.BufferGeometry; arm: T.BufferGeometry }

const SKIN = ['#8fa07a', '#7f9474', '#9aa58a', '#86937f']
const SKIN_DARK = ['#6b7a5a', '#5f7057', '#76806a', '#646f5f']
const HAIR = ['#2b2522', '#4a3a2c', '#5e5a55', '#1f1d1f']
const CLOTH: Record<ZombieKind, readonly string[]> = {
  walker: ['#6d7f93', '#8a5f55', '#7b7a62', '#a39a88'],
  crawler: ['#5f5a4e', '#73585a', '#4f6066', '#7a6f5c'],
  runner: ['#c4562f', '#3d4b66', '#b8912f', '#5b5f66'],
  bloater: ['#8d8f6a', '#9a8a78', '#7d8b86', '#a0906c'],
  spitter: ['#5d6b4a', '#4e5f5a', '#6c6648', '#4c5a3d'],
  screamer: ['#d8d3c6', '#c9c3bd', '#d2cbbb', '#bfc4c4'],
  riot: ['#2b3440', '#2b3440', '#2f3a36', '#2f3a36'],
  brute: ['#a88f3f', '#93533f', '#4f6a7d', '#6d6a5c'],
}
const TROUSERS = ['#3c3f47', '#4b4237', '#363f38', '#504a4a']
const BLOOD = '#6e1c1a'
const BONE = '#d9d0b8'

const EYE: Partial<Record<ZombieKind, string>> = { spitter: '#c8f05a', runner: '#ff9a3c', screamer: '#f4f4f0', brute: '#ff6a3a' }

function build(kind: ZombieKind, look: number): Parts {
  const [skin, dark, hair, cloth, trousers] = [SKIN[look], SKIN_DARK[look], HAIR[(look * 3 + kind.length) % 4], CLOTH[kind][look], TROUSERS[(look + kind.length) % 4]]
  const body = new Builder(look * 7 + kind.length)
  const leg = new Builder(look + 3)
  const arm = new Builder(look + 5)
  const isWide = kind === 'brute'
  const [w, d] = isWide ? [0.56, 0.34] : kind === 'bloater' ? [0.44, 0.34] : kind === 'screamer' || kind === 'spitter' ? [0.28, 0.18] : [0.32, 0.2]

  // The trunk, its clothes torn open on one side.
  const side = look % 2 ? 1 : -1
  body.box(w, 0.53, d, cloth, 0, 0.88, 0)
  body.box(w * 0.36, 0.2, d * 1.03, dark, side * w * 0.2, 0.98, 0)
  body.box(w * 0.3, 0.12, d * 1.05, BLOOD, -side * w * 0.12, 1.16, 0)
  body.box(w * 1.02, 0.06, d * 1.04, '#2c2622', 0, 0.85, 0)
  for (const y of kind === 'crawler' || look === 2 ? [1, 1.06, 1.12] : []) body.box(w * 0.28, 0.02, d * 1.08, BONE, side * w * 0.2, y, 0, 0, 0)

  // The head hangs a little forward, its jaw open.
  const [hx, hy, hz] = [side * 0.015, isWide ? 1.44 : 1.46, 0.05]
  body.box(0.11, 0.09, 0.11, dark, 0, 1.4, 0.02, 0, 0)
  body.box(0.165, 0.19, 0.18, skin, hx, hy + 0.02, hz, 0, 0)
  body.box(0.12, 0.05, 0.14, dark, hx, hy - 0.035, hz + 0.02, 0, 0)
  body.box(0.09, 0.035, 0.012, '#2a1012', hx, hy + 0.02, hz + 0.092, 0, 0)
  for (const s of [-1, 1]) body.part('box', EYE[kind] ?? '#e8e4b8', hx + s * 0.038, hy + 0.115, hz + 0.092, 0.03, 0.026, 0.012, 0, 0, 0, EYE[kind] ? 1.1 : 0.25, 0)
  if (kind === 'riot') {
    body.box(0.24, 0.15, 0.26, '#20262e', hx, hy + 0.11, hz - 0.01, 0, 0)
    body.box(0.2, 0.09, 0.03, '#4c5a66', hx, hy + 0.05, hz + 0.115, 0, 0)
    body.box(0.4, 0.42, 0.28, '#1f262e', 0, 0.96, 0, 0, 0)
    body.box(0.22, 0.07, 0.29, '#c9ced2', 0, 1.2, 0, 0, 0)
    for (const s of [-1, 1]) body.box(0.12, 0.1, 0.2, '#1f262e', s * 0.22, 1.33, 0, 0, 0)
  } else if (kind === 'runner' && look % 2 === 0) {
    body.box(0.22, 0.2, 0.17, cloth, hx, hy + 0.04, hz - 0.05, 0, 0)
  } else if (kind === 'screamer') {
    body.box(0.2, 0.05, 0.2, hair, hx, hy + 0.2, hz - 0.01, 0, 0)
    for (const s of [-1, 0, 1]) body.box(0.07, 0.42, 0.05, hair, hx + s * 0.07, hy - 0.2, hz - 0.1)
    body.box(0.1, 0.09, 0.02, '#1c0a0c', hx, hy - 0.02, hz + 0.095, 0, 0)
    // A long torn gown.
    body.box(0.36, 0.5, 0.26, cloth, 0, 0.4, 0)
  } else if (kind !== 'brute' && look !== 3) {
    body.box(0.18, 0.05, 0.19, hair, hx, hy + 0.2, hz - 0.01)
    body.box(0.18, 0.12, 0.06, hair, hx, hy + 0.08, hz - 0.08)
  }
  if (kind === 'bloater') {
    // Swollen till its shirt no longer meets.
    body.part('ball', skin, 0, 1.06, 0.1, 0.33, 0.34, 0.31)
    for (const [x, y, z, r] of [[0.16, 1.2, 0.32, 0.07], [-0.14, 1.02, 0.38, 0.09], [0.08, 0.88, 0.34, 0.06], [-0.22, 1.22, 0.18, 0.06], [0.24, 0.98, 0.16, 0.07]]) body.part('ball', '#c9c85a', x, y, z, r, r, r, 0, 0, 0, 0.35)
  } else if (kind === 'spitter') {
    body.part('ball', '#a9cf4a', 0, 1.4, 0.1, 0.1, 0.1, 0.09, 0, 0, 0, 0.6)
    body.box(0.07, 0.22, 0.012, '#b6d957', hx, 1.2, d / 2 + 0.006, 0, 0)
    body.part('ball', '#8fb43f', side * 0.1, 1.3, -0.1, 0.1, 0.12, 0.08, 0, 0, 0, 0.3)
  } else if (isWide) {
    body.box(0.62, 0.2, 0.36, skin, 0, 1.27, -0.02)
    body.box(0.3, 0.12, 0.2, dark, 0, 1.42, -0.08)
    body.box(0.03, 0.5, 0.37, '#3a322c', -0.16, 0.9, 0, 0, 0)
    body.box(0.03, 0.5, 0.37, '#3a322c', 0.16, 0.9, 0, 0, 0)
  }

  const [lw, ld] = isWide ? [0.2, 0.22] : [0.145, 0.16]
  leg.box(lw, 0.78, ld, trousers, 0, -0.76, 0)
  leg.box(lw * 1.02, 0.1, ld * 1.03, dark, 0, -0.45, 0)
  leg.box(lw * 0.8, 0.1, ld + 0.1, look % 2 ? '#2a2522' : dark, 0, -LEG_H, 0.04)
  const aw = isWide ? 0.17 : 0.085
  arm.box(aw * 1.1, 0.26, aw * 1.25, kind === 'riot' ? '#1f262e' : cloth, 0, -0.25, 0)
  arm.box(aw * 0.95, 0.3, aw * 1.05, skin, 0, -0.53, 0)
  arm.box(aw * 0.98, 0.08, aw * 1.08, BLOOD, 0, -0.5, 0)
  arm.box(aw * 0.9, 0.13, aw * 0.9, dark, 0, -0.66, 0)
  for (const s of [-1, 0, 1]) arm.box(0.016, 0.06, 0.016, BONE, s * aw * 0.3, -0.71, aw * 0.3, 0, 0)
  return { body: body.geometry(), leg: leg.geometry(), arm: arm.geometry() }
}

const made = new Map<string, Parts>()
export function zombieParts(kind: ZombieKind, id: number): Parts {
  const look = id % LOOKS
  const key = `${kind}${look}`
  let parts = made.get(key)
  if (!parts) made.set(key, (parts = build(kind, look)))
  return parts
}
export const isShared = (g: T.BufferGeometry) => [...made.values()].some((p) => p.body === g || p.leg === g || p.arm === g)
