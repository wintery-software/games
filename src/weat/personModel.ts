// A person's body, on its bones (figure.ts): what they came in, and over it what they have on (clothes.ts).

import { guardGeometry, isGuard } from './allianceGuardModel'
import { drawHelmet, drawPlates } from './armourModel'
import { CLOTHES, type WearPlace, type Worn } from './clothes'
import { ANKLE_H, Body, FOREARM_L, THIGH_L, UPPER_ARM_L } from './figure'
import { isStaff, staffGeometry } from './staffModel'
import type { Gender } from './gender'
import { genderOf, lookOf, tonesOf, type As, type Cut } from './look'
import { idHash, type Builder } from './model'

/** How wide each part is (m). The bones are where they are for everyone: `armIn`, how much nearer the trunk an arm hangs. */
const SHAPES: Record<Gender, { chest: number; waist: number; hips: number; arm: number; fore: number; hand: number; armIn: number; thigh: number; shin: number; foot: number }> = {
  female: { chest: 0.27, waist: 0.225, hips: 0.3, arm: 0.075, fore: 0.068, hand: 0.06, armIn: 0.022, thigh: 0.13, shin: 0.105, foot: 0.095 },
  male: { chest: 0.32, waist: 0.32, hips: 0.31, arm: 0.09, fore: 0.085, hand: 0.07, armIn: 0, thigh: 0.145, shin: 0.13, foot: 0.11 },
}

/** Hair, beside what lies over the head and is all of it cropped. `isCovered`: under a helmet that hides the head, only what hangs out of it. */
function longHair(head: Builder, hair: string, cut: Cut, isCovered: boolean) {
  if (cut === 'long') {
    head.box(0.2, isCovered ? 0.24 : 0.46, 0.06, hair, 0, 1.22, -0.095)
    for (const s of [-1, 1]) head.box(0.035, isCovered ? 0.16 : 0.36, 0.1, hair, s * 0.092, 1.3, -0.03)
  } else if (cut === 'tail') {
    if (!isCovered) head.box(0.075, 0.075, 0.07, hair, 0, 1.585, -0.13)
    head.part('box', hair, 0, isCovered ? 1.36 : 1.45, -0.165, 0.065, isCovered ? 0.2 : 0.3, 0.06, 0.16)
  } else if (cut === 'bob' && !isCovered) {
    head.box(0.205, 0.2, 0.09, hair, 0, 1.45, -0.075)
    for (const s of [-1, 1]) head.box(0.035, 0.21, 0.13, hair, s * 0.093, 1.44, -0.01)
  }
}

export function personGeometry(id: string, worn: Worn = {}, as: As = {}) {
  if (isStaff(id)) return staffGeometry(id)
  if (isGuard(id)) return guardGeometry(id)
  const h = idHash(id)
  const gender = as.gender ?? genderOf(id)
  const look = as.look ?? lookOf(id, gender)
  const { hair, skin, cloth: ownCloth, trousers: ownTrousers } = tonesOf(look)
  const on = (place: WearPlace) => (worn[place] ? CLOTHES[worn[place]] : null)
  const [hat, top, vest, legs, feet, back] = (['head', 'body', 'vest', 'legs', 'feet', 'back'] as const).map(on)
  const cloth = top?.tone ?? ownCloth
  const trousers = legs?.tone ?? ownTrousers
  const isWoman = gender === 'female'
  const wide = SHAPES[gender]
  const isHidden = worn.head === 'motorHelmet'
  const whole = new Body(h)
  const [hips, chest, head, loose] = (['hips', 'chest', 'head', 'loose'] as const).map((n) => whole.bone(n))
  hips.box(wide.hips, isWoman ? 0.08 : 0.14, 0.195, isWoman ? trousers : cloth, 0, 0.88, 0, 0, 0)
  if (isWoman) {
    chest.box(wide.waist, 0.22, 0.17, cloth, 0, 0.94, 0, 0, 0)
    chest.box(wide.chest, 0.26, 0.185, cloth, 0, 1.15, 0, 0, 0)
    chest.box(0.235, 0.1, 0.05, cloth, 0, 1.2, 0.085, 0, 0)
    // What they came in is a tunic, belted, its hem over the hips.
    if (!top) hips.box(0.325, 0.17, 0.225, cloth, 0, 0.79, 0, 0, 0), hips.box(0.25, 0.045, 0.2, '#4b3424', 0, 0.97, 0)
    else hips.box(0.31, 0.06, 0.2, cloth, 0, 0.97, 0, 0, 0)
  } else chest.box(wide.chest, 0.42, 0.2, cloth, 0, 0.99, 0, 0, 0)
  if (top) {
    if (!isWoman) hips.box(0.03, 0.1, 0.2, top.trim, 0, 0.9, 0, 0, 0)
    chest.box(0.03, 0.4, isWoman ? 0.19 : 0.205, top.trim, 0, 1, 0, 0, 0)
    if (isWoman) chest.box(0.03, 0.105, 0.052, top.trim, 0, 1.2, 0.086, 0, 0)
  }
  if (!isWoman || top) hips.box(wide.hips + 0.02, 0.06, 0.21, legs?.trim ?? '#4b3424', 0, isWoman ? 0.91 : 0.85, 0)
  if (worn.vest === 'plateCarrier') drawPlates(chest, vest!.tone)
  else if (vest) chest.box(isWoman ? 0.3 : 0.35, 0.4, 0.25, vest.tone, 0, 0.98, 0), [1.04, 1.16, 1.28].forEach((y) => chest.box(isWoman ? 0.26 : 0.3, 0.035, 0.265, vest.trim, 0, y, 0))
  head.box(isWoman ? 0.09 : 0.11, 0.09, isWoman ? 0.09 : 0.11, skin.neck, 0, 1.39, 0, 0, 0)
  head.box(0.16, 0.2, 0.18, skin.face, 0, 1.48, 0.01, 0, 0)
  head.box(0.18, 0.06, 0.21, hair, 0, 1.64, 0)
  head.box(0.18, 0.15, 0.07, hair, 0, 1.5, -0.07)
  longHair(head, hair, look.cut, isHidden)
  if (isHidden) head.box(0.25, 0.27, 0.27, hat!.tone, 0, 1.45, 0), head.box(0.2, 0.09, 0.03, '#7fb0c8', 0, 1.55, 0.135)
  else if (worn.head === 'ballisticHelmet') drawHelmet(head, hat!.tone)
  else if (hat) {
    head.box(isWoman ? 0.225 : 0.21, 0.09, 0.23, hat.tone, 0, 1.64, 0)
    if (worn.head === 'cap') head.box(0.17, 0.02, 0.12, hat.trim, 0, 1.64, 0.16)
    else head.box(isWoman ? 0.23 : 0.215, 0.03, 0.235, hat.trim, 0, 1.635, 0)
  }
  if (!isHidden) for (const s of [-1, 1]) head.box(0.026, 0.035, 0.01, '#241d22', s * 0.036, 1.575, 0.102, 0, 0)
  if (back) {
    const isLarge = worn.back === 'hikingPack'
    loose.box(0.3, isLarge ? 0.56 : 0.42, isLarge ? 0.22 : 0.16, back.tone, 0, isLarge ? 0.92 : 0.96, isLarge ? -0.23 : -0.19)
    loose.box(0.22, 0.16, 0.06, back.trim, 0, 0.99, isLarge ? -0.35 : -0.28)
    if (isLarge) loose.part('tube', '#4a5a48', 0, 1.53, -0.23, 0.07, 0.34, 0.07, 0, 0, Math.PI / 2)
    // (Who chose their look has on what they chose and no more.)
  } else if (!as.look && h & 1) loose.box(isWoman ? 0.24 : 0.28, isWoman ? 0.3 : 0.42, 0.14, '#8b5f38', 0, 0.96, -0.165)
  whole.both('leg', (b) => b.box(wide.thigh, THIGH_L + 0.03, 0.16, trousers, 0, -THIGH_L - 0.01, 0, 0, 0))
  whole.both('shin', (b) => b.box(wide.shin, 0.38, isWoman ? 0.125 : 0.145, trousers, 0, -0.38, 0, 0, 0))
  whole.both('foot', (b) => {
    b.box(wide.foot, 0.1, isWoman ? 0.235 : 0.26, feet?.tone ?? '#33281f', 0, -ANKLE_H, isWoman ? 0.035 : 0.04)
    if (feet) b.box(wide.foot + 0.01, 0.03, isWoman ? 0.245 : 0.27, feet.trim, 0, -ANKLE_H, isWoman ? 0.035 : 0.04)
  })
  whole.both('arm', (b, side) => b.box(wide.arm, UPPER_ARM_L + 0.05, isWoman ? 0.095 : 0.11, cloth, -side * wide.armIn, -UPPER_ARM_L - 0.02, 0, 0, 0))
  whole.both('fore', (b, side) => {
    // (The tunic's sleeves end at the elbow.)
    b.box(wide.fore, 0.24, isWoman ? 0.085 : 0.1, isWoman && !top ? skin.hand : cloth, -side * wide.armIn, -0.21, 0, 0, 0)
    b.box(wide.hand, 0.15, isWoman ? 0.078 : 0.09, skin.hand, -side * wide.armIn, -FOREARM_L - 0.06, 0)
  })
  return whole.geometry()
}
