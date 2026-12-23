// The guns' models and their rounds' (guns.ts), of their real sizes (m), the small ones a little larger. A gun is held
// as a weapon is (gearModel.ts): its barrel up from the hand, its sights to the back (−z), its butt and trigger below.
// Their colours are lighter than the real ones, to be told from what is behind them.

import type { AmmoKind, GunKind } from './guns'
import type { Builder } from './model'

const BLACK = '#565e67'
const GREY = '#8a949d'
const BLUED = '#6d7986'
const STEEL = '#aeb8c0'
const BRASS = '#c99a45'
const WALNUT = '#94602f'
const LAMINATE = '#a8552c'
const COYOTE = '#b39468'
const COYOTE_DARK = '#8f7450'
const TORNADO = '#7c8a94'
const LENS = '#7fa6c9'

const box = (b: Builder, w: number, h: number, d: number, c: string, y: number, z = 0, x = 0) => b.box(w, h, d, c, x, y, z, 0, 0)
/** A long gun: its stock behind the hand, its fore-end and barrel before it. */
const long = (b: Builder, stock: string, metal: string, barrel: number, fore: number) => {
  b.beam([0, -0.05, 0.03], [0, -0.34, 0.09], 0.07, stock)
  box(b, 0.045, 0.07, 0.15, BLACK, -0.4, 0.1)
  b.beam([0, -0.03, 0.02], [0, -0.07, 0.11], 0.045, stock)
  box(b, 0.05, 0.26, 0.075, metal, -0.02)
  box(b, 0.055, fore, 0.06, stock, 0.24, 0.012)
  b.tube(metal, 0, 0.24 + barrel / 2, -0.018, 0.015, barrel)
}
/** A magazine down from the gun, `l` long, bent so far to the front (m), in three pieces. */
const magazine = (b: Builder, y: number, z: number, l: number, bend: number, w: number, c: string) => {
  const at = (k: number) => [0, y + bend * k * k, z + l * k] as const
  for (const k of [0, 1, 2]) b.part('box', c, 0, (at(k / 3)[1] + at((k + 1) / 3)[1]) / 2, z + (l * (k + 0.5)) / 3, w, 0.075, l / 3 + 0.012, Math.atan2(at(k / 3)[1] - at((k + 1) / 3)[1], l / 3), 0, 0)
}
/** The hand's grip and the guard about the trigger. */
const grip = (b: Builder, c: string) => {
  b.beam([0, -0.035, 0.03], [0, -0.085, 0.15], 0.044, c)
  b.beam([0, 0.055, 0.05], [0, 0.02, 0.085], 0.012, BLACK)
  b.beam([0, 0.02, 0.085], [0, -0.045, 0.08], 0.012, BLACK)
}
/** A rifle of the AR's kind, up to its handguard: the receiver in two halves, the tube behind it, and the stock that slides on that. */
const receiver = (b: Builder, upper: string, lower: string, stock: string) => {
  box(b, 0.048, 0.23, 0.05, upper, -0.04, -0.022)
  box(b, 0.044, 0.19, 0.045, lower, -0.05, 0.022)
  // (What the magazine goes into, and the handle that is drawn to load.)
  box(b, 0.048, 0.085, 0.05, lower, 0.07, 0.045)
  b.beam([-0.03, -0.045, -0.04], [0.03, -0.045, -0.04], 0.016, BLACK)
  grip(b, stock)
  b.tube(BLACK, 0, -0.15, -0.005, 0.019, 0.22)
  b.beam([0, -0.2, 0.018], [0, -0.37, 0.036], 0.066, stock)
  box(b, 0.046, 0.045, 0.15, stock, -0.385, 0.035)
}
/** A small sight with a red dot in it, on the rail. */
const dot = (b: Builder, y: number, z: number) => {
  box(b, 0.036, 0.07, 0.022, BLACK, y, z + 0.022)
  b.tube(BLACK, 0, y + 0.035, z, 0.03, 0.07)
  b.tube(LENS, 0, y + 0.035, z, 0.022, 0.076)
}
export const GUN_MODELS: Record<GunKind, (b: Builder) => void> = {
  rimfireRifle: (b) => {
    long(b, WALNUT, BLUED, 0.5, 0.24)
    box(b, 0.035, 0.05, 0.09, BLACK, 0.12, 0.07)
    box(b, 0.012, 0.012, 0.03, BLACK, 0.71, -0.035)
  },
  huntingRifle: (b) => {
    long(b, WALNUT, GREY, 0.58, 0.3)
    b.tube(BLACK, 0, 0.13, -0.085, 0.024, 0.3)
    for (const y of [-0.01, 0.27]) b.tube(BLACK, 0, y, -0.085, 0.034, 0.06)
    b.beam([0.02, 0.05, -0.01], [0.09, 0.03, 0.02], 0.02, STEEL)
  },
  shotgun: (b) => {
    long(b, BLACK, BLUED, 0.52, 0)
    b.tube(BLUED, 0, 0.44, 0.025, 0.017, 0.4)
    box(b, 0.065, 0.19, 0.075, BLACK, 0.36, 0.022)
  },
  // (An M4's shape: a round, ribbed handguard, the front sight a triangle, and the handle over the receiver.)
  ar15: (b) => {
    receiver(b, BLUED, BLACK, BLACK)
    magazine(b, 0.112, 0.08, 0.13, 0.02, 0.032, GREY)
    for (const y of [-0.02, 0.15]) box(b, 0.022, 0.025, 0.05, BLUED, y, -0.065)
    b.beam([0, -0.05, -0.1], [0, 0.18, -0.1], 0.026, BLUED)
    b.tube(BLACK, 0, 0.312, -0.012, 0.037, 0.256)
    for (let y = 0.23; y < 0.43; y += 0.045) b.tube(BLUED, 0, y, -0.012, 0.041, 0.014)
    b.tube(BLUED, 0, 0.6, -0.015, 0.013, 0.36)
    b.beam([0, 0.45, -0.02], [0, 0.505, -0.1], 0.016, BLUED)
    b.beam([0, 0.56, -0.02], [0, 0.51, -0.1], 0.016, BLUED)
    b.tube(BLACK, 0, 0.79, -0.015, 0.019, 0.05)
  },
  // (Its wood red, its magazine bent like a sickle, a tube for the gas over the barrel, and a tall front sight.)
  ak47: (b) => {
    b.beam([0, -0.07, 0.02], [0, -0.35, 0.085], 0.056, LAMINATE)
    box(b, 0.044, 0.05, 0.13, LAMINATE, -0.375, 0.085)
    box(b, 0.046, 0.012, 0.13, BLUED, -0.388, 0.085)
    grip(b, LAMINATE)
    box(b, 0.046, 0.29, 0.055, BLUED, -0.08, 0.012)
    b.tube(BLUED, 0, 0.055, -0.02, 0.026, 0.26)
    magazine(b, 0.1, 0.04, 0.2, 0.1, 0.034, GREY)
    box(b, 0.05, 0.225, 0.046, LAMINATE, 0.205, 0.014)
    b.tube(LAMINATE, 0, 0.31, -0.035, 0.024, 0.15)
    b.tube(BLUED, 0, 0.44, -0.035, 0.015, 0.12)
    box(b, 0.024, 0.045, 0.03, BLUED, 0.2, -0.055)
    b.tube(BLUED, 0, 0.57, 0, 0.014, 0.32)
    b.beam([0, 0.5, 0], [0, 0.47, -0.04], 0.02, BLUED)
    b.beam([0, 0.65, 0], [0, 0.65, -0.085], 0.018, BLUED)
    b.part('tube', BLACK, 0, 0.75, 0, 0.02, 0.05, 0.02, 0.25)
    b.beam([0.02, 0.09, -0.012], [0.06, 0.09, -0.012], 0.014, STEEL)
  },
  // (Two tones, a short thick muzzle, a stock that folds with a hole through it, and glass on top.)
  mcx: (b) => {
    box(b, 0.05, 0.25, 0.058, COYOTE, -0.05, -0.024)
    box(b, 0.046, 0.19, 0.045, COYOTE, -0.05, 0.024)
    box(b, 0.05, 0.085, 0.055, COYOTE, 0.07, 0.048)
    grip(b, BLACK)
    magazine(b, 0.112, 0.085, 0.14, 0.03, 0.034, BLACK)
    box(b, 0.044, 0.035, 0.05, BLACK, -0.085, -0.01)
    b.beam([0, -0.09, -0.022], [0, -0.33, -0.022], 0.026, BLACK)
    b.beam([0, -0.075, 0.004], [0, -0.335, 0.085], 0.024, BLACK)
    box(b, 0.042, 0.03, 0.16, BLACK, -0.355, 0.035)
    box(b, 0.054, 0.3, 0.06, COYOTE, 0.2, -0.014)
    for (let y = 0.25; y < 0.47; y += 0.065) box(b, 0.058, 0.04, 0.016, COYOTE_DARK, y, -0.002)
    box(b, 0.03, 0.54, 0.014, BLACK, -0.045, -0.058)
    b.tube(BLACK, 0, 0.53, -0.012, 0.014, 0.08)
    b.tube(BLACK, 0, 0.64, -0.012, 0.03, 0.17)
    b.tube(BLACK, 0, 0.07, -0.105, 0.026, 0.2)
    b.tube(BLACK, 0, 0.18, -0.105, 0.034, 0.05)
    b.tube(LENS, 0, 0.207, -0.105, 0.027, 0.006)
    for (const y of [0.02, 0.12]) box(b, 0.03, 0.025, 0.04, BLACK, y, -0.077)
    b.beam([-0.024, 0.0, -0.05], [-0.024, -0.03, -0.05], 0.014, BLACK)
  },
  // (Long and slim: a handguard with its row of slots nearly to the muzzle, one rail over all of it, a dot to aim by.)
  ddm4: (b) => {
    receiver(b, TORNADO, TORNADO, BLACK)
    magazine(b, 0.112, 0.08, 0.14, 0.035, 0.032, BLACK)
    box(b, 0.046, 0.42, 0.054, TORNADO, 0.19, -0.014)
    for (let y = 0.23; y < 0.58; y += 0.075) box(b, 0.05, 0.05, 0.014, BLACK, y, -0.006), box(b, 0.018, 0.05, 0.057, BLACK, y, -0.013)
    box(b, 0.026, 0.63, 0.014, BLACK, -0.02, -0.052)
    b.tube(BLUED, 0, 0.67, -0.014, 0.013, 0.14)
    b.tube(BLACK, 0, 0.75, -0.014, 0.02, 0.055)
    dot(b, 0.06, -0.098)
    for (const y of [-0.02, 0.56]) box(b, 0.022, 0.02, 0.04, BLACK, y, -0.075)
    b.beam([0, 0.4, 0.015], [0, 0.375, 0.09], 0.036, BLACK)
  },
  // (All black and bright steel: a slim stock with no wood, a free barrel, a large glass over it.)
  t3x: (b) => {
    b.beam([0, -0.05, 0.03], [0, -0.33, 0.07], 0.058, BLACK)
    box(b, 0.046, 0.07, 0.13, BLACK, -0.39, 0.075)
    box(b, 0.048, 0.025, 0.134, '#30353a', -0.4, 0.075)
    b.beam([0, -0.03, 0.03], [0, -0.085, 0.105], 0.046, BLACK)
    b.beam([0, 0.055, 0.05], [0, 0.02, 0.085], 0.012, STEEL)
    b.beam([0, 0.02, 0.085], [0, -0.045, 0.08], 0.012, STEEL)
    box(b, 0.048, 0.4, 0.046, BLACK, -0.05, 0.028)
    b.tube(STEEL, 0, 0.09, -0.012, 0.024, 0.27)
    b.tube(STEEL, 0, 0.51, -0.012, 0.015, 0.6)
    box(b, 0.034, 0.075, 0.04, '#30353a', 0.09, 0.065)
    b.beam([0.018, -0.02, -0.012], [0.085, -0.045, 0.03], 0.016, STEEL)
    b.part('ball', BLACK, 0.09, -0.048, 0.034, 0.02)
    b.tube(BLACK, 0, 0.1, -0.088, 0.02, 0.3)
    b.part('tube', BLACK, 0, 0.27, -0.088, 0.036, 0.1, 0.036)
    b.tube(LENS, 0, 0.322, -0.088, 0.03, 0.006)
    b.tube(BLACK, 0, -0.06, -0.088, 0.028, 0.06)
    b.tube(BLACK, 0, 0.1, -0.12, 0.014, 0.035, Math.PI / 2)
    for (const y of [0.03, 0.17]) box(b, 0.03, 0.03, 0.05, STEEL, y, -0.05)
  },
  // (Short: a thin bent magazine, a round handguard, the tube over the barrel, and a ring about its front sight.)
  mp5: (b) => {
    box(b, 0.05, 0.25, 0.05, BLUED, -0.07, -0.022)
    b.tube(BLUED, 0, 0.05, -0.044, 0.024, 0.25)
    box(b, 0.044, 0.15, 0.04, BLACK, -0.07, 0.022)
    grip(b, BLACK)
    box(b, 0.046, 0.085, 0.05, BLUED, 0.06, 0.02)
    magazine(b, 0.1, 0.03, 0.18, 0.045, 0.028, GREY)
    b.beam([0, -0.06, -0.018], [0, -0.3, 0.004], 0.05, BLACK)
    b.beam([0, -0.15, 0.02], [0, -0.3, 0.075], 0.044, BLACK)
    box(b, 0.044, 0.035, 0.14, BLACK, -0.32, 0.035)
    b.tube(BLACK, 0, 0.27, 0.004, 0.036, 0.18)
    b.tube(BLUED, 0, 0.29, -0.046, 0.017, 0.24)
    b.beam([-0.02, 0.31, -0.05], [-0.06, 0.31, -0.065], 0.014, BLACK)
    b.tube(BLUED, 0, 0.42, -0.004, 0.013, 0.14)
    b.tube(BLACK, 0, 0.475, -0.004, 0.018, 0.03)
    for (const x of [-0.022, 0.022]) b.beam([x, 0.4, -0.05], [x, 0.4, -0.1], 0.012, BLACK)
    b.beam([-0.026, 0.4, -0.104], [0.026, 0.4, -0.104], 0.012, BLACK)
    box(b, 0.01, 0.012, 0.045, BLACK, 0.394, -0.07)
    b.tube(BLACK, 0, -0.03, -0.082, 0.02, 0.035)
  },
  pistol: (b) => {
    box(b, 0.045, 0.27, 0.06, GREY, -0.03, -0.01)
    box(b, 0.042, 0.2, 0.03, BLACK, 0.02, 0.03)
    b.beam([0, 0.0, 0.03], [0, -0.05, 0.19], 0.055, BLACK)
    b.beam([0, 0.09, 0.05], [0, 0.03, 0.08], 0.014, BLACK)
  },
  revolver: (b) => {
    b.tube(STEEL, 0, 0.2, -0.015, 0.02, 0.2)
    b.tube(STEEL, 0, 0.06, 0.005, 0.045, 0.09)
    box(b, 0.035, 0.18, 0.07, STEEL, -0.03, 0)
    b.beam([0, -0.01, 0.03], [0, -0.09, 0.17], 0.055, WALNUT)
    box(b, 0.012, 0.03, 0.02, BLACK, 0.27, -0.04)
  },
}
/** A box of rounds, open, and some of them stood before it. */
const rounds = (b: Builder, c: string, w: number, r: number, h: number, tip: string, hull = BRASS) => {
  b.box(w, 0.2, 0.18, c, 0, 0, -0.03, 0, 0)
  b.box(w * 1.01, 0.05, 0.185, '#f1ece2', 0, 0.09, -0.03, 0, 0)
  for (let i = 0; i < 3; i++) {
    const x = (i - 1) * r * 2.6
    b.tube(hull, x, h * 0.35, 0.11, r, h * 0.7)
    b.part('cone', tip, x, h * 0.85, 0.11, r * 0.95, h * 0.32, r * 0.95)
  }
}
export const AMMO_MODELS: Record<AmmoKind, (b: Builder) => void> = {
  rimfireRounds: (b) => rounds(b, '#3b7a57', 0.2, 0.017, 0.11, '#8d9399'),
  pistolRounds: (b) => rounds(b, '#3b62a8', 0.24, 0.026, 0.12, '#b8733f'),
  magnumRounds: (b) => rounds(b, '#7d3a8a', 0.24, 0.026, 0.16, '#8d9399'),
  shells: (b) => {
    rounds(b, '#2b2f33', 0.3, 0.036, 0.0001, BRASS)
    for (let i = 0; i < 3; i++) b.tube(BRASS, (i - 1) * 0.09, 0.025, 0.12, 0.038, 0.05), b.tube('#c2352b', (i - 1) * 0.09, 0.12, 0.12, 0.036, 0.15)
  },
  rifleRounds: (b) => rounds(b, '#b5342c', 0.26, 0.024, 0.24, '#b8733f'),
  carbineRounds: (b) => rounds(b, '#4f7f3a', 0.22, 0.019, 0.21, '#b8733f'),
  shortRifleRounds: (b) => rounds(b, '#c07a2c', 0.24, 0.024, 0.18, '#b8733f', '#8d8a62'),
  blackoutRounds: (b) => rounds(b, '#3d4348', 0.24, 0.022, 0.17, '#2b2f33'),
}
