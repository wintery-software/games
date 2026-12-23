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
}
