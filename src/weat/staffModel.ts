// The armed staff of a gun shop (staff.ts), drawn: a T-shirt and jeans, a holster at the belt, and what each likes best
// over it: a plate carrier, a rig across the chest or nothing; muffs or plugs for the ears, glasses, a cap, a beard. No
// two of one crew are dressed the same.

import { ANKLE_H, ARM_X, Body, FOREARM_L, SHOULDER_H, THIGH_L, UPPER_ARM_L } from './figure'
import { idHash } from './model'

/** `staff <room> <shift>-<which of them>`. */
const ID = /^staff (.+)-(\d+)$/
export const isStaff = (id: string) => ID.test(id)

const SKINS = ['#e8b990', '#d9a57c', '#f0c9a6', '#a8734b', '#7c5136'] as const
const HAIRS = ['#2a211c', '#5a3d28', '#8a5a34', '#c9a063', '#1b1a1c', '#8d8a86', '#a2482c'] as const
const TEES = ['#26292d', '#5b6248', '#b39a72', '#2f4468', '#8f9499', '#6e2f33', '#d9d4c7', '#3f5f5a'] as const
const JEANS = ['#3b5578', '#2b3c57', '#5b7694', '#25282d', '#46505c'] as const
const WEBBING = ['#1d1f22', '#8c7a55', '#4f5640', '#5d6167'] as const
const BOOTS = ['#8a6a43', '#26282b', '#5d4a35'] as const
const MUFFS = ['#4f5640', '#1d1f22', '#8c7a55', '#b5342c'] as const
const PLUGS = ['#e2672b', '#e5d23c', '#4fae5f'] as const
const LENSES = ['#e3a93a', '#22262a', '#a9c9c0'] as const
const OVER = ['plates', 'rig', 'belt', 'plates', 'rig'] as const
const EARS = ['muffs', 'plugs', 'neck', 'muffs', 'plugs'] as const
const HEADS = ['short', 'cap', 'tied', 'shaved', 'capBack'] as const
const [BLACK, METAL, CLOTH_MARK] = ['#17191b', '#7b868f', '#e6e2d6']

/** (Two ids that differ by their last letter differ only in the least of their hash: spread over all of it.) */
function mixed(h: number) {
  const spread = Math.imul(h ^ (h >>> 13), 0x5bd1e995)
  return (spread ^ (spread >>> 15)) >>> 0
}

/** What the crew has, each the next one of these. */
function nextOf(id: string) {
  const [, crew, which] = ID.exec(id)!
  const ofCrew = mixed(idHash(crew))
  return <X>(a: readonly X[], from: number) => a[((ofCrew >>> from) + +which) % a.length]
}
/** With their hair tied back: a woman, to who hears her. */
export const isTied = (id: string) => nextOf(id)(HEADS, 9) === 'tied'

export function staffGeometry(id: string) {
  const h = mixed(idHash(id))
  const next = nextOf(id)
  /** One of them of their own. */
  const own = <X>(a: readonly X[], from: number) => a[(h >>> from) % a.length]
  const [tee, over, ears, on] = [next(TEES, 0), next(OVER, 3), next(EARS, 6), next(HEADS, 9)]
  const [skin, hair, jeans, webbing, boots, lens] = [own(SKINS, 0), own(HAIRS, 3), own(JEANS, 6), own(WEBBING, 9), own(BOOTS, 12), own(LENSES, 15)]
  const [hasBeard, hasGlasses, hasMark] = [((h >>> 17) & 3) > 1 && on !== 'tied', !!((h >>> 19) & 1), !!((h >>> 20) & 1)]
  const whole = new Body(h)
  const [hips, chest, head, foreL] = (['hips', 'chest', 'head', 'foreL'] as const).map((n) => whole.bone(n))

  hips.box(0.31, 0.13, 0.195, tee, 0, 0.9, 0, 0, 0)
  chest.box(0.32, 0.42, 0.2, tee, 0, 0.99, 0, 0, 0)
  if (hasMark) chest.box(0.17, 0.12, 0.012, CLOTH_MARK, 0, 1.2, -0.1, 0, 0)
  // The belt: two pouches at the left, and the pistol at the right hip.
  hips.box(0.335, 0.055, 0.215, webbing, 0, 0.855, 0, 0, 0)
  hips.box(0.05, 0.04, 0.012, METAL, 0, 0.862, 0.11, 0, 0)
  for (const z of [0.06, -0.025]) hips.box(0.045, 0.12, 0.065, webbing, 0.185, 0.82, z, 0, 0)
  hips.box(0.05, 0.2, 0.085, BLACK, -0.19, 0.72, 0.01, 0, 0)
  hips.box(0.034, 0.08, 0.045, METAL, -0.19, 0.91, -0.02, 0, 0)

  if (over === 'plates') {
    chest.box(0.3, 0.32, 0.27, webbing, 0, 1.03, 0, 0, 0)
    chest.box(0.345, 0.1, 0.22, webbing, 0, 1.05, 0, 0, 0)
    for (const s of [-1, 1]) chest.box(0.06, 0.06, 0.2, webbing, s * 0.1, 1.36, 0, 0, 0)
    for (const x of [-0.09, 0, 0.09]) chest.box(0.075, 0.13, 0.035, BLACK, x, 1.05, 0.145, 0, 0)
    chest.box(0.13, 0.045, 0.015, CLOTH_MARK, -0.05, 1.27, 0.138, 0, 0)
  } else if (over === 'rig') {
    chest.box(0.33, 0.13, 0.25, webbing, 0, 1.07, 0, 0, 0)
    for (const x of [-0.1, -0.035, 0.035, 0.1]) chest.box(0.055, 0.14, 0.03, BLACK, x, 1.075, 0.135, 0, 0)
    for (const s of [-1, 1]) chest.box(0.04, 0.24, 0.215, webbing, s * 0.11, 1.18, 0, 0, 0)
  }
  // (A radio, on what there is to hang it on.)
  if (over !== 'belt') chest.box(0.05, 0.11, 0.04, BLACK, 0.12, 1.2, 0.14, 0, 0), chest.box(0.012, 0.13, 0.012, BLACK, 0.135, 1.3, 0.14, 0, 0)

  head.box(0.11, 0.09, 0.11, skin, 0, 1.39, 0, 0, 0)
  head.box(0.16, 0.2, 0.18, skin, 0, 1.48, 0.01, 0, 0)
  if (on !== 'shaved') head.box(0.18, 0.15, 0.07, hair, 0, 1.5, -0.07, 0, 0)
  if (on === 'short' || on === 'tied') head.box(0.18, 0.06, 0.21, hair, 0, 1.64, 0, 0, 0)
  else if (on === 'shaved') head.box(0.163, 0.02, 0.183, hair, 0, 1.675, 0.01, 0, 0)
  else {
    const way = on === 'cap' ? 1 : -1
    head.box(0.2, 0.08, 0.22, webbing, 0, 1.64, 0, 0, 0)
    head.box(0.16, 0.02, 0.11, webbing, 0, 1.64, way * 0.155, 0, 0)
    if (on === 'cap') head.box(0.08, 0.04, 0.01, CLOTH_MARK, 0, 1.665, 0.112, 0, 0)
  }
  if (on === 'tied') head.box(0.075, 0.2, 0.06, hair, 0, 1.45, -0.125, 0, 0)
  if (hasBeard) head.box(0.165, 0.07, 0.19, hair, 0, 1.475, 0.012, 0, 0)
  if (hasGlasses) head.box(0.168, 0.04, 0.19, lens, 0, 1.568, 0.014, 0, 0)
  else for (const s of [-1, 1]) head.box(0.026, 0.035, 0.01, '#241d22', s * 0.036, 1.575, 0.102, 0, 0)
  if (ears === 'plugs') {
    const plug = own(PLUGS, 21)
    for (const s of [-1, 1]) head.box(0.03, 0.03, 0.03, plug, s * 0.09, 1.56, 0, 0, 0)
    chest.box(0.17, 0.018, 0.15, plug, 0, 1.4, 0, 0, 0)
  } else {
    const cup = own(MUFFS, 21)
    const isOn = ears === 'muffs'
    // (Over the head, or let down about the neck.)
    const [b, y] = isOn ? [head, 1.52] : [chest, 1.385]
    const x = isOn ? 0.105 : 0.095
    for (const s of [-1, 1]) b.box(0.05, isOn ? 0.1 : 0.075, 0.08, cup, s * x, y, isOn ? 0 : 0.05, 0, 0)
    if (isOn) {
      const top = on === 'cap' || on === 'capBack' ? 1.72 : 1.7
      for (const s of [-1, 1]) head.box(0.016, top - 1.6, 0.03, BLACK, s * 0.107, 1.6, 0, 0, 0)
      head.box(0.23, 0.018, 0.03, BLACK, 0, top, 0, 0, 0)
    } else chest.box(0.17, 0.03, 0.03, BLACK, 0, 1.4, -0.09, 0, 0)
  }

  whole.both('leg', (b) => b.box(0.145, THIGH_L + 0.03, 0.16, jeans, 0, -THIGH_L - 0.01, 0, 0, 0))
  whole.both('shin', (b) => b.box(0.13, 0.38, 0.145, jeans, 0, -0.38, 0, 0, 0))
  whole.both('foot', (b) => (b.box(0.115, 0.12, 0.26, boots, 0, -ANKLE_H, 0.04, 0, 0), b.box(0.12, 0.03, 0.27, BLACK, 0, -ANKLE_H, 0.04, 0, 0)))
  // Short sleeves, and arms bare below them.
  whole.both('arm', (b) => (b.box(0.105, 0.2, 0.125, tee, 0, -0.16, 0, 0, 0), b.box(0.08, UPPER_ARM_L - 0.12, 0.098, skin, 0, -UPPER_ARM_L - 0.02, 0, 0, 0)))
  whole.both('fore', (b) => b.box(0.074, FOREARM_L + 0.08, 0.09, skin, 0, -FOREARM_L - 0.06, 0, 0, 0))
  foreL.box(0.084, 0.035, 0.1, BLACK, ARM_X, SHOULDER_H - UPPER_ARM_L - 0.2, 0, 0, 0)
  return whole.geometry()
}
