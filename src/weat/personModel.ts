// A person's body, on its bones (figure.ts): what they came in, and over it what they have on (clothes.ts).

import { CLOTHES, type WearPlace, type Worn } from './clothes'
import { ANKLE_H, Body, FOREARM_L, THIGH_L, UPPER_ARM_L } from './figure'
import { idHash, tonesOf } from './model'
import { isStaff, staffGeometry } from './staffModel'

export function personGeometry(id: string, worn: Worn = {}) {
  if (isStaff(id)) return staffGeometry(id)
  const h = idHash(id)
  const [hair, ownCloth, ownTrousers] = tonesOf(id)
  const on = (place: WearPlace) => (worn[place] ? CLOTHES[worn[place]] : null)
  const [hat, top, vest, legs, feet, back] = (['head', 'body', 'vest', 'legs', 'feet', 'back'] as const).map(on)
  const cloth = top?.tone ?? ownCloth
  const trousers = legs?.tone ?? ownTrousers
  const whole = new Body(h)
  const [hips, chest, head, loose] = (['hips', 'chest', 'head', 'loose'] as const).map((n) => whole.bone(n))
  hips.box(0.31, 0.14, 0.195, cloth, 0, 0.88, 0, 0, 0)
  chest.box(0.32, 0.42, 0.2, cloth, 0, 0.99, 0, 0, 0)
  if (top) hips.box(0.03, 0.1, 0.2, top.trim, 0, 0.9, 0, 0, 0), chest.box(0.03, 0.4, 0.205, top.trim, 0, 1, 0, 0, 0)
  hips.box(0.33, 0.06, 0.21, legs?.trim ?? '#4b3424', 0, 0.85, 0)
  if (vest) chest.box(0.35, 0.4, 0.25, vest.tone, 0, 0.98, 0), [1.04, 1.16, 1.28].forEach((y) => chest.box(0.3, 0.035, 0.265, vest.trim, 0, y, 0))
  head.box(0.11, 0.09, 0.11, '#d9a57c', 0, 1.39, 0, 0, 0)
  head.box(0.16, 0.2, 0.18, '#e8b990', 0, 1.48, 0.01, 0, 0)
  head.box(0.18, 0.06, 0.21, hair, 0, 1.64, 0)
  head.box(0.18, 0.15, 0.07, hair, 0, 1.5, -0.07)
  if (worn.head === 'motorHelmet') head.box(0.25, 0.27, 0.27, hat!.tone, 0, 1.45, 0), head.box(0.2, 0.09, 0.03, '#7fb0c8', 0, 1.55, 0.135)
  else if (hat) {
    head.box(0.21, 0.09, 0.23, hat.tone, 0, 1.64, 0)
    if (worn.head === 'cap') head.box(0.17, 0.02, 0.12, hat.trim, 0, 1.64, 0.16)
    else head.box(0.215, 0.03, 0.235, hat.trim, 0, 1.635, 0)
  }
  if (worn.head !== 'motorHelmet') for (const s of [-1, 1]) head.box(0.026, 0.035, 0.01, '#241d22', s * 0.036, 1.575, 0.102, 0, 0)
  if (back) {
    const isLarge = worn.back === 'hikingPack'
    loose.box(0.3, isLarge ? 0.56 : 0.42, isLarge ? 0.22 : 0.16, back.tone, 0, isLarge ? 0.92 : 0.96, isLarge ? -0.23 : -0.19)
    loose.box(0.22, 0.16, 0.06, back.trim, 0, 0.99, isLarge ? -0.35 : -0.28)
    if (isLarge) loose.part('tube', '#4a5a48', 0, 1.53, -0.23, 0.07, 0.34, 0.07, 0, 0, Math.PI / 2)
  } else if (h & 1) loose.box(0.28, 0.42, 0.14, '#8b5f38', 0, 0.96, -0.165)
  whole.both('leg', (b) => b.box(0.145, THIGH_L + 0.03, 0.16, trousers, 0, -THIGH_L - 0.01, 0, 0, 0))
  whole.both('shin', (b) => b.box(0.13, 0.38, 0.145, trousers, 0, -0.38, 0, 0, 0))
  whole.both('foot', (b) => {
    b.box(0.11, 0.1, 0.26, feet?.tone ?? '#33281f', 0, -ANKLE_H, 0.04)
    if (feet) b.box(0.12, 0.03, 0.27, feet.trim, 0, -ANKLE_H, 0.04)
  })
  whole.both('arm', (b) => b.box(0.09, UPPER_ARM_L + 0.05, 0.11, cloth, 0, -UPPER_ARM_L - 0.02, 0, 0, 0))
  whole.both('fore', (b) => (b.box(0.085, 0.24, 0.1, cloth, 0, -0.21, 0, 0, 0), b.box(0.07, 0.15, 0.09, '#e5b48c', 0, -FOREARM_L - 0.06, 0)))
  return whole.geometry()
}
