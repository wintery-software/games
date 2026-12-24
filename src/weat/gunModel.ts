// The guns' models and their rounds' (guns.ts), of their real sizes (m), the small ones a little larger. A gun is held
// as a weapon is (gearModel.ts): its barrel up from the hand, its sights to the back (−z), its butt and trigger below.
// Their colours are lighter than the real ones, to be told from what is behind them.

import type { AmmoKind, GunKind } from './guns'
import type { Builder } from './model'
import { MUZZLE_OUT } from './shot'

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
const DESERT = '#a98f68'
const OLIVE = '#7d8560'
const OLIVE_DARK = '#646c4c'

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
/** A glass to aim by, over the gun: its middle at `y`, `l` long, its far end the wider. */
const scope = (b: Builder, y: number, z: number, l: number, r = 0.02) => {
  b.tube(BLACK, 0, y, z, r, l * 0.7)
  b.tube(BLACK, 0, y + l * 0.4, z, r * 1.8, l * 0.3)
  b.tube(LENS, 0, y + l * 0.55 + 0.002, z, r * 1.5, 0.006)
  b.tube(BLACK, 0, y - l * 0.42, z, r * 1.45, l * 0.2)
  b.tube(BLACK, 0, y, z - r * 1.4, r * 0.75, r * 1.6, Math.PI / 2)
  for (const s of [-1, 1]) box(b, 0.028, 0.028, 0.05, BLACK, y + s * l * 0.2 - 0.014, z + 0.03)
}
/** Two legs folded back along the barrel, from `y`. */
const legs = (b: Builder, y: number, z: number, l: number) => {
  box(b, 0.05, 0.03, 0.03, BLACK, y - 0.015, z)
  for (const s of [-1, 1]) b.beam([s * 0.024, y, z + 0.012], [s * 0.034, y - l, z + 0.03], 0.016, BLACK), box(b, 0.022, 0.02, 0.024, GREY, y - l - 0.01, z + 0.03, s * 0.034)
}
/** A pistol's slide, frame and grip, `l` its slide's length and `h` its grip's; cut across at the back of the slide, to be drawn. */
const handgun = (b: Builder, slide: string, frame: string, l: number, h: number, cut = BLACK) => {
  box(b, 0.043, l, 0.052, slide, -0.03, -0.014)
  for (let i = 0; i < 4; i++) box(b, 0.046, 0.007, 0.04, cut, -0.018 + i * 0.015, -0.014)
  b.tube(BLACK, 0, l - 0.026, -0.018, 0.012, 0.014)
  box(b, 0.04, l * 0.78, 0.028, frame, -0.02, 0.026)
  b.beam([0, 0.0, 0.03], [0, -0.05 * (h / 0.16), 0.03 + h], 0.052, frame)
  b.beam([0, 0.088, 0.045], [0, 0.078, 0.082], 0.012, frame)
  b.beam([0, 0.078, 0.082], [0, 0.015, 0.082], 0.012, frame)
  box(b, 0.01, 0.01, 0.012, BLACK, l - 0.055, -0.046)
  box(b, 0.026, 0.01, 0.012, BLACK, -0.022, -0.046)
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
  // (All of one sandy colour, with a rail under its nose.)
  p320: (b) => {
    handgun(b, DESERT, COYOTE, 0.27, 0.165, COYOTE_DARK)
    for (let i = 0; i < 3; i++) box(b, 0.044, 0.008, 0.012, COYOTE_DARK, 0.115 + i * 0.022, 0.04)
    box(b, 0.05, 0.026, 0.02, BLACK, 0.03, 0.018)
    b.beam([0, -0.045, 0.186], [0, -0.052, 0.2], 0.056, BLACK)
  },
  // (Short all round, hardly longer than the hand.)
  p365: (b) => {
    handgun(b, GREY, BLACK, 0.205, 0.115)
    b.beam([0, -0.034, 0.136], [0, -0.038, 0.15], 0.056, GREY)
  },
  // (Deep cuts down the slide, before and behind, and a dot to aim by.)
  pdp: (b) => {
    handgun(b, BLUED, BLACK, 0.28, 0.165, STEEL)
    for (let i = 0; i < 4; i++) box(b, 0.046, 0.007, 0.04, STEEL, 0.165 + i * 0.015, -0.014)
    box(b, 0.036, 0.045, 0.012, BLACK, 0.045, -0.046)
    box(b, 0.038, 0.012, 0.036, BLACK, 0.07, -0.066)
    box(b, 0.026, 0.004, 0.024, LENS, 0.082, -0.066)
    for (let i = 0; i < 3; i++) box(b, 0.054, 0.02, 0.008, GREY, -0.032 - i * 0.012, 0.075 + i * 0.036)
  },
  // (Its barrel longer than its slide, open above to hold it down, and the lever for all of it behind.)
  glock18: (b) => {
    handgun(b, GREY, BLACK, 0.27, 0.16)
    b.tube(BLUED, 0, 0.275, -0.018, 0.018, 0.075)
    for (let i = 0; i < 3; i++) box(b, 0.026, 0.009, 0.01, BLACK, 0.248 + i * 0.019, -0.036)
    b.tube('#d2453c', -0.026, 0.0, -0.02, 0.011, 0.012, 0, Math.PI / 2)
    b.beam([0, -0.047, 0.182], [0, -0.055, 0.206], 0.058, GREY)
  },
  // (Bright steel over black, a hammer, a barrel of gold, and a mouth to its grip that finds the magazine.)
  staccato: (b) => {
    handgun(b, STEEL, BLACK, 0.285, 0.165)
    b.tube(BRASS, 0, 0.262, -0.018, 0.015, 0.02)
    box(b, 0.042, 0.23, 0.02, STEEL, 0.025, 0.018)
    b.beam([0, -0.032, -0.02], [0, -0.058, -0.042], 0.018, BLACK)
    b.beam([0, -0.05, 0.18], [0, -0.054, 0.2], 0.068, STEEL)
    box(b, 0.036, 0.04, 0.012, BLACK, 0.035, -0.046)
    box(b, 0.038, 0.012, 0.034, BLACK, 0.058, -0.064)
    box(b, 0.026, 0.004, 0.022, LENS, 0.07, -0.064)
  },
  // (Its barrel low, in a line with the hand; the body tall over it, and down before the trigger where its bolt goes.)
  vector: (b) => {
    box(b, 0.056, 0.31, 0.085, BLACK, -0.06, -0.042)
    box(b, 0.05, 0.36, 0.014, GREY, -0.07, -0.09)
    b.part('box', BLACK, 0, 0.16, 0.05, 0.054, 0.1, 0.17, -0.2, 0, 0)
    b.part('box', GREY, 0, 0.163, 0.05, 0.058, 0.05, 0.1, -0.2, 0, 0)
    b.beam([0, 0.17, 0.11], [0, 0.198, 0.25], 0.036, STEEL)
    b.beam([0, -0.03, 0.0], [0, -0.075, 0.135], 0.046, BLACK)
    b.beam([0, 0.1, 0.075], [0, -0.05, 0.075], 0.013, BLACK)
    box(b, 0.05, 0.13, 0.05, BLACK, 0.2, 0.01)
    b.tube(BLUED, 0, 0.37, 0.01, 0.016, 0.1)
    b.tube(BLACK, 0, 0.42, 0.01, 0.024, 0.06)
    b.beam([0, 0.255, 0.03], [0, 0.245, 0.105], 0.032, BLACK)
    b.beam([0, -0.06, -0.045], [0, -0.3, -0.035], 0.028, BLACK)
    b.beam([0, -0.06, -0.01], [0, -0.3, 0.075], 0.022, BLACK)
    box(b, 0.044, 0.03, 0.15, BLACK, -0.325, 0.02)
    dot(b, 0.05, -0.125)
  },
  // (An AR grown to a full rifle's round: its magazine straight and deep, its barrel long, a glass and two legs.)
  sr25: (b) => {
    receiver(b, DESERT, DESERT, BLACK)
    box(b, 0.05, 0.095, 0.075, DESERT, 0.07, 0.05)
    b.beam([0, 0.117, 0.085], [0, 0.128, 0.19], 0.05, BLACK)
    box(b, 0.05, 0.4, 0.058, DESERT, 0.19, -0.014)
    for (let y = 0.23; y < 0.56; y += 0.08) box(b, 0.054, 0.052, 0.015, COYOTE_DARK, y, -0.008)
    box(b, 0.028, 0.6, 0.014, BLACK, -0.02, -0.052)
    b.tube(BLUED, 0, 0.68, -0.014, 0.015, 0.2)
    b.tube(BLACK, 0, 0.81, -0.014, 0.023, 0.08)
    scope(b, 0.08, -0.108, 0.3)
    legs(b, 0.56, 0.03, 0.2)
  },
  // (Walnut from end to end, the barrel bare before it, a lean muzzle and an old soldier's sights.)
  m14: (b) => {
    b.beam([0, -0.06, 0.03], [0, -0.36, 0.08], 0.062, WALNUT)
    box(b, 0.046, 0.06, 0.135, WALNUT, -0.4, 0.08)
    box(b, 0.048, 0.012, 0.137, BLUED, -0.412, 0.08)
    b.beam([0, -0.02, 0.025], [0, -0.095, 0.085], 0.05, WALNUT)
    box(b, 0.054, 0.52, 0.05, WALNUT, -0.07, 0.016)
    b.beam([0, 0.06, 0.045], [0, 0.03, 0.085], 0.012, BLUED)
    b.beam([0, 0.03, 0.085], [0, -0.03, 0.07], 0.012, BLUED)
    box(b, 0.044, 0.2, 0.04, BLUED, -0.03, -0.024)
    box(b, 0.036, 0.034, 0.03, BLUED, -0.03, -0.052)
    b.beam([0, 0.115, 0.04], [0, 0.128, 0.165], 0.04, GREY)
    box(b, 0.044, 0.25, 0.026, '#6b4423', 0.19, -0.02)
    b.beam([0.026, 0.09, -0.02], [0.062, 0.09, -0.02], 0.016, STEEL)
    b.tube(BLUED, 0, 0.6, -0.012, 0.014, 0.34)
    b.tube(BLUED, 0, 0.52, 0.016, 0.013, 0.16)
    b.tube(BLACK, 0, 0.8, -0.012, 0.02, 0.09)
    b.beam([0, 0.75, -0.012], [0, 0.75, -0.056], 0.014, BLACK)
  },
  // (Long and thin: a stock of red wood with a hole through it, wood with slots about the barrel, a small glass at its side.)
  svd: (b) => {
    b.beam([0, -0.06, -0.002], [0, -0.37, 0.036], 0.04, LAMINATE)
    b.beam([0, -0.045, 0.03], [0, -0.1, 0.13], 0.044, LAMINATE)
    b.beam([0, -0.1, 0.125], [0, -0.37, 0.12], 0.034, LAMINATE)
    box(b, 0.044, 0.04, 0.14, LAMINATE, -0.4, 0.075)
    box(b, 0.046, 0.012, 0.14, BLACK, -0.412, 0.075)
    b.beam([0, -0.17, -0.02], [0, -0.29, -0.006], 0.036, BLACK)
    box(b, 0.044, 0.28, 0.056, BLUED, -0.07, 0.008)
    b.tube(BLUED, 0, 0.05, -0.018, 0.024, 0.24)
    b.beam([0, 0.06, 0.045], [0, 0.03, 0.085], 0.012, BLUED)
    b.beam([0, 0.03, 0.085], [0, -0.04, 0.075], 0.012, BLUED)
    b.beam([0, 0.115, 0.03], [0, 0.145, 0.125], 0.04, BLUED)
    box(b, 0.05, 0.25, 0.052, LAMINATE, 0.21, -0.002)
    for (let y = 0.24; y < 0.43; y += 0.055) box(b, 0.054, 0.03, 0.01, BLACK, y, -0.006)
    b.tube(BLUED, 0, 0.51, -0.03, 0.012, 0.12)
    b.tube(BLUED, 0, 0.65, -0.004, 0.012, 0.42)
    b.beam([0, 0.6, -0.004], [0, 0.6, -0.055], 0.018, BLUED)
    b.tube(BLACK, 0, 0.89, -0.004, 0.019, 0.08)
    b.in(-0.022, 0, 0, 0, () => scope(b, 0.0, -0.085, 0.24, 0.017))
  },
  // (A frame of olive with a stock that folds, a thick fluted barrel, a brake at its end, and a very large glass.)
  axmc: (b) => {
    box(b, 0.05, 0.5, 0.05, OLIVE, -0.07, 0.022)
    b.beam([0, -0.04, 0.03], [0, -0.09, 0.15], 0.046, BLACK)
    b.beam([0, 0.055, 0.05], [0, 0.02, 0.085], 0.012, BLACK)
    b.beam([0, 0.02, 0.085], [0, -0.045, 0.08], 0.012, BLACK)
    box(b, 0.046, 0.04, 0.07, BLACK, -0.1, 0.012)
    b.beam([0, -0.1, 0.012], [0, -0.36, 0.012], 0.05, OLIVE)
    b.beam([0, -0.16, 0.05], [0, -0.36, 0.1], 0.036, OLIVE_DARK)
    box(b, 0.05, 0.13, 0.03, OLIVE_DARK, -0.29, -0.03)
    box(b, 0.05, 0.04, 0.16, BLACK, -0.4, 0.045)
    b.tube(GREY, 0, 0.06, -0.018, 0.027, 0.3)
    box(b, 0.044, 0.09, 0.09, BLACK, 0.1, 0.075)
    box(b, 0.054, 0.26, 0.056, OLIVE, 0.24, -0.004)
    for (let y = 0.27; y < 0.48; y += 0.06) box(b, 0.058, 0.036, 0.016, OLIVE_DARK, y, 0)
    b.tube(BLUED, 0, 0.68, -0.018, 0.019, 0.42)
    for (const x of [-1, 1]) box(b, 0.004, 0.28, 0.012, BLACK, 0.54, -0.018, x * 0.018)
    box(b, 0.05, 0.085, 0.038, BLACK, 0.88, -0.018)
    for (const y of [0.9, 0.93]) box(b, 0.054, 0.012, 0.026, GREY, y, -0.018)
    b.beam([0.02, -0.03, -0.018], [0.09, -0.05, 0.025], 0.017, STEEL)
    b.part('ball', BLACK, 0.096, -0.053, 0.03, 0.023)
    scope(b, 0.1, -0.105, 0.38, 0.024)
    legs(b, 0.5, 0.036, 0.22)
  },
  // (A long box of steel, a barrel as thick as a pipe that slides in it, a brake like an arrow's head, a handle to carry it by. A fifth shorter than the real one, to be carried at all.)
  m82: (b) => {
    box(b, 0.062, 0.62, 0.05, GREY, -0.22, -0.032)
    box(b, 0.058, 0.5, 0.05, BLUED, -0.22, 0.018)
    for (let y = 0.24; y < 0.38; y += 0.05) b.tube(BLACK, 0, y, -0.032, 0.014, 0.066, 0, Math.PI / 2)
    b.beam([0, -0.04, 0.03], [0, -0.085, 0.155], 0.05, BLACK)
    b.beam([0, 0.055, 0.05], [0, 0.02, 0.085], 0.012, BLACK)
    b.beam([0, 0.02, 0.085], [0, -0.045, 0.08], 0.012, BLACK)
    box(b, 0.05, 0.13, 0.14, BLACK, 0.09, 0.105)
    box(b, 0.058, 0.17, 0.05, BLUED, -0.38, 0.0)
    box(b, 0.062, 0.05, 0.17, BLACK, -0.42, 0.03)
    b.beam([0, -0.36, 0.09], [0, -0.23, 0.03], 0.03, BLUED)
    b.tube(BLUED, 0, 0.6, -0.028, 0.024, 0.42)
    for (let y = 0.46; y < 0.74; y += 0.05) b.tube(BLACK, 0, y, -0.028, 0.027, 0.014)
    box(b, 0.05, 0.13, 0.05, BLACK, 0.8, -0.028)
    for (const s of [-1, 1]) b.beam([s * 0.03, 0.91, -0.028], [s * 0.075, 0.845, -0.028], 0.036, BLACK), b.beam([s * 0.03, 0.86, -0.028], [s * 0.075, 0.795, -0.028], 0.036, BLACK)
    box(b, 0.024, 0.5, 0.016, BLACK, -0.14, -0.064)
    scope(b, 0.03, -0.125, 0.36, 0.025)
    b.beam([0, 0.21, -0.06], [0, 0.23, -0.115], 0.016, BLACK)
    b.beam([0, 0.23, -0.115], [0, 0.33, -0.115], 0.024, BLACK)
    b.beam([0, 0.33, -0.115], [0, 0.35, -0.06], 0.016, BLACK)
    legs(b, 0.38, 0.03, 0.24)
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
/** How far before whoever holds it a gun's muzzle is (m): any pistol's, any long one's, and those longer or shorter. */
const MUZZLES: Partial<Record<GunKind, number>> = { vector: 1, m14: 1.35, sr25: 1.35, svd: 1.42, axmc: 1.45, m82: 1.45 }
export const muzzleOf = (kind: GunKind, isLong: boolean) => MUZZLES[kind] ?? MUZZLE_OUT[isLong ? 'long' : 'short']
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
  heavyPistolRounds: (b) => rounds(b, '#b8892b', 0.26, 0.032, 0.13, '#b8733f'),
  longRifleRounds: (b) => rounds(b, '#7a4a2f', 0.26, 0.025, 0.25, '#b8733f', '#8d8a62'),
  sniperRounds: (b) => rounds(b, '#4b5a3a', 0.28, 0.03, 0.32, '#8d9399'),
  heavyRounds: (b) => rounds(b, '#5b6470', 0.32, 0.038, 0.4, '#3a6a9a'),
}
