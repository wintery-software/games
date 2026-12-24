// The best armour there is, drawn on whoever wears it (staffModel.ts, personModel.ts).

import type { Builder } from './model'

const [BLACK, CLOTH_MARK] = ['#17191b', '#e6e2d6']

/** The plate carrier: a plate before and one behind, one at each side, and what holds them over the shoulders; three magazines on it, or a pouch. */
export function drawPlates(chest: Builder, webbing: string, hasPouch = false) {
  chest.box(0.3, 0.36, 0.28, webbing, 0, 1.02, 0, 0, 0)
  chest.box(0.355, 0.2, 0.2, webbing, 0, 1.03, 0, 0, 0)
  for (const s of [-1, 1]) chest.box(0.075, 0.07, 0.23, webbing, s * 0.105, 1.36, 0, 0, 0)
  if (hasPouch) {
    chest.box(0.22, 0.12, 0.05, webbing, 0, 1.04, 0.155, 0, 0)
    chest.box(0.22, 0.02, 0.054, BLACK, 0, 1.13, 0.155, 0, 0)
  } else for (const x of [-0.09, 0, 0.09]) chest.box(0.075, 0.13, 0.035, BLACK, x, 1.05, 0.15, 0, 0)
  chest.box(0.13, 0.045, 0.015, CLOTH_MARK, -0.05, 1.27, 0.143, 0, 0)
  chest.box(0.17, 0.05, 0.015, CLOTH_MARK, 0, 1.27, -0.143, 0, 0)
}
/** The helmet, cut high over the ears: its shell, lower behind, a rail at each side, and the mount at its brow. */
export function drawHelmet(head: Builder, webbing: string) {
  head.box(0.2, 0.095, 0.225, webbing, 0, 1.63, 0, 0, 0)
  head.box(0.155, 0.025, 0.175, webbing, 0, 1.725, 0, 0, 0)
  head.box(0.2, 0.1, 0.06, webbing, 0, 1.53, -0.083, 0, 0)
  head.box(0.212, 0.024, 0.12, BLACK, 0, 1.645, 0, 0, 0)
  head.box(0.045, 0.05, 0.016, BLACK, 0, 1.665, 0.117, 0, 0)
  // (Its strap, down before the ears and under the chin.)
  for (const s of [-1, 1]) head.box(0.008, 0.15, 0.022, BLACK, s * 0.082, 1.48, 0.045, 0, 0)
  head.box(0.168, 0.018, 0.022, BLACK, 0, 1.472, 0.045, 0, 0)
}
