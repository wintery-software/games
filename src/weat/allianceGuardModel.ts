// Those who keep the alliance's combat centre (allianceGuards.ts), drawn: a field uniform, a helmet, a plate carrier with
// its pouches, pads at the knees, a pack for some; and the alliance's blue on the arm, by which they are known.

import { ANKLE_H, ARM_X, Body, FOREARM_L, SHOULDER_H, THIGH_L, UPPER_ARM_L } from './figure'
import { idHash } from './model'

/** `guard <which of them>`. */
export const isGuard = (id: string) => /^guard \d+$/.test(id)

const SKINS = ['#e8b990', '#a8734b', '#d9a57c', '#7c5136', '#f0c9a6'] as const
const [CLOTH, CLOTH_DARK, KIT, KIT_DARK] = ['#6b7051', '#555a41', '#4a4f38', '#33372a'] as const
const [BLACK, BOOT, BLUE, PALE, LENS, HAIR] = ['#191b1c', '#4b3d2c', '#35608c', '#e2e0d4', '#22292d', '#3a2a20'] as const

export function guardGeometry(id: string) {
  const which = +id.split(' ')[1]
  const skin = SKINS[which % SKINS.length]
  const [hasGoggles, hasPack, isMasked] = [which % 3 === 0, which % 2 === 1, which % 4 === 2]
  const whole = new Body(idHash(id))
  const [hips, chest, head] = (['hips', 'chest', 'head'] as const).map((n) => whole.bone(n))

  hips.box(0.32, 0.14, 0.2, CLOTH, 0, 0.89, 0, 0, 0)
  hips.box(0.345, 0.06, 0.225, KIT_DARK, 0, 0.86, 0, 0, 0)
  hips.box(0.055, 0.19, 0.09, BLACK, -0.195, 0.71, 0.01, 0, 0)
  hips.box(0.06, 0.14, 0.1, KIT, 0.195, 0.79, 0.01, 0, 0)
  chest.box(0.33, 0.42, 0.205, CLOTH, 0, 0.99, 0, 0, 0)
  // The carrier: its plates, what goes round the sides, straps, magazines and a radio.
  chest.box(0.31, 0.34, 0.28, KIT, 0, 1.02, 0, 0, 0)
  chest.box(0.355, 0.12, 0.225, KIT, 0, 1.04, 0, 0, 0)
  for (const s of [-1, 1]) chest.box(0.07, 0.07, 0.205, KIT, s * 0.1, 1.36, 0, 0, 0)
  for (const x of [-0.09, 0, 0.09]) chest.box(0.078, 0.14, 0.045, KIT_DARK, x, 1.04, 0.15, 0, 0)
  chest.box(0.06, 0.12, 0.045, BLACK, 0.11, 1.21, 0.15, 0, 0)
  chest.box(0.11, 0.05, 0.012, BLUE, -0.06, 1.25, 0.144, 0, 0)
  if (hasPack) chest.box(0.27, 0.34, 0.13, CLOTH_DARK, 0, 1.03, -0.2, 0, 0)

  head.box(0.11, 0.09, 0.11, isMasked ? KIT_DARK : skin, 0, 1.39, 0, 0, 0)
  head.box(0.16, 0.2, 0.18, skin, 0, 1.48, 0.01, 0, 0)
  if (isMasked) head.box(0.168, 0.09, 0.188, KIT_DARK, 0, 1.475, 0.012, 0, 0)
  else head.box(0.172, 0.08, 0.08, HAIR, 0, 1.5, -0.055, 0, 0)
  // The helmet: its shell in two steps, its brim, the mount before it, ears and strap.
  head.box(0.225, 0.1, 0.25, KIT, 0, 1.615, 0, 0, 0)
  head.box(0.18, 0.045, 0.2, KIT, 0, 1.712, -0.005, 0, 0)
  head.box(0.2, 0.022, 0.05, KIT_DARK, 0, 1.612, 0.135, 0, 0)
  head.box(0.05, 0.05, 0.022, BLACK, 0, 1.66, 0.132, 0, 0)
  for (const s of [-1, 1]) (head.box(0.045, 0.1, 0.085, KIT_DARK, s * 0.1, 1.53, -0.005, 0, 0), head.box(0.012, 0.1, 0.02, BLACK, s * 0.084, 1.45, 0.06, 0, 0))
  head.box(0.05, 0.05, 0.012, PALE, 0, 1.655, -0.128, 0, 0)
  if (hasGoggles) head.box(0.172, 0.055, 0.03, LENS, 0, 1.55, 0.098, 0, 0)
  else for (const s of [-1, 1]) head.box(0.026, 0.035, 0.01, '#241d22', s * 0.036, 1.565, 0.102, 0, 0)

  whole.both('leg', (b) => (b.box(0.15, THIGH_L + 0.03, 0.165, CLOTH, 0, -THIGH_L - 0.01, 0, 0, 0), b.box(0.03, 0.14, 0.12, CLOTH_DARK, 0, -0.3, 0, 0, 0)))
  whole.both('shin', (b) => (b.box(0.135, 0.38, 0.15, CLOTH, 0, -0.38, 0, 0, 0), b.box(0.12, 0.13, 0.035, KIT_DARK, 0, -0.09, 0.085, 0, 0), b.box(0.13, 0.13, 0.155, BOOT, 0, -0.39, 0, 0, 0)))
  whole.both('foot', (b) => (b.box(0.115, 0.12, 0.26, BOOT, 0, -ANKLE_H, 0.04, 0, 0), b.box(0.12, 0.03, 0.27, BLACK, 0, -ANKLE_H, 0.04, 0, 0)))
  // The alliance's band on either arm, long sleeves and gloves.
  whole.both('arm', (b) => (b.box(0.108, UPPER_ARM_L + 0.02, 0.13, CLOTH, 0, -UPPER_ARM_L - 0.02, 0, 0, 0), b.box(0.116, 0.075, 0.138, BLUE, 0, -0.17, 0, 0, 0), b.box(0.12, 0.03, 0.04, PALE, 0, -0.148, 0, 0, 0)))
  whole.both('fore', (b) => (b.box(0.09, FOREARM_L, 0.105, CLOTH, 0, -FOREARM_L, 0, 0, 0), b.box(0.084, 0.09, 0.1, KIT_DARK, 0, -FOREARM_L - 0.07, 0, 0, 0)))
  whole.bone('foreL').box(0.096, 0.035, 0.112, BLACK, ARM_X, SHOULDER_H - UPPER_ARM_L - 0.2, 0, 0, 0)
  return whole.geometry()
}
