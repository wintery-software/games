// The models of what a survivor carries (gear.ts), of their real sizes (m), the small ones a little larger, to be told
// apart. A weapon stands on its grip: the hand holds it at the middle of the world, and it goes up from there.

import { DISH_MODELS } from './dishModel'
import { GEAR, type GearKind } from './gear'
import { CLOTHES_MODELS, GROCERY_MODELS } from './groceryModel'
import { AMMO_MODELS, GUN_MODELS, SIMPLE_GUNS } from './gunModel'
import type { GunKind } from './guns'
import { Builder } from './model'
import type { DropKind, HeldKind } from './net'

const WOOD = '#a9773f'
const WOOD_DARK = '#6d4526'
const RUBBER = '#26282b'
const STEEL = '#aeb8c0'
const STEEL_DARK = '#7b868f'
const RED = '#c2352b'

/** A blade from `y`, so long and so wide, its edge to the front (+z), its point drawn in. */
const blade = (b: Builder, y: number, l: number, w: number, tone = STEEL) => {
  b.box(0.018, l * 0.82, w, tone, 0, y, 0, 0, 0)
  b.box(0.024, l * 0.8, w * 0.35, STEEL_DARK, 0, y, -w * 0.38, 0, 0)
  b.part('box', tone, 0, y + l * 0.87, -w * 0.1, 0.018, l * 0.22, w * 0.72, 0.28, 0, 0, 0, 0)
}
const can = (b: Builder, c: string, band: string, r: number, h: number) => {
  b.tube(c, 0, h / 2, 0, r, h)
  b.tube(band, 0, h * 0.5, 0, r * 1.02, h * 0.42)
  b.tube(STEEL, 0, h, 0, r * 0.92, 0.02)
}
const bottle = (b: Builder, c: string, label: string, cap: string) => {
  b.tube(c, 0, 0.17, 0, 0.075, 0.34)
  b.tube(label, 0, 0.17, 0, 0.078, 0.12)
  b.tube(c, 0, 0.36, 0, 0.045, 0.08)
  b.tube(cap, 0, 0.42, 0, 0.034, 0.05)
}
/** A flat packet, lying a little back. */
const packet = (b: Builder, c: string, stripe: string, w: number, h: number, d = 0.06) => {
  b.box(w, h, d, c, 0, 0, 0, 0, 0)
  b.box(w * 1.01, h * 0.3, d * 1.06, stripe, 0, h * 0.4, 0, 0, 0)
}
const cross = (b: Builder, y: number, z: number, s: number, c: string) => {
  b.box(s, s * 0.34, 0.012, c, 0, y - s * 0.17, z, 0, 0)
  b.box(s * 0.34, s, 0.012, c, 0, y - s / 2, z, 0, 0)
}

const MODELS: Record<GearKind, (b: Builder) => void> = {
  knife: (b) => (b.box(0.035, 0.15, 0.045, RUBBER, 0, -0.07, 0, 0, 0), b.box(0.05, 0.02, 0.075, STEEL_DARK, 0, 0.08, 0, 0, 0), blade(b, 0.1, 0.22, 0.045)),
  kitchenKnife: (b) => (b.box(0.035, 0.15, 0.045, WOOD_DARK, 0, -0.07, 0, 0, 0), blade(b, 0.09, 0.28, 0.085)),
  fryingPan: (b) => {
    b.box(0.04, 0.24, 0.05, RUBBER, 0, -0.1, 0, 0, 0)
    b.part('tube', '#7a838c', 0, 0.285, 0, 0.155, 0.05, 0.155, 0, 0, Math.PI / 2, 0, 0)
    b.part('tube', '#4c535b', 0.012, 0.285, 0, 0.132, 0.05, 0.132, 0, 0, Math.PI / 2, 0, 0)
  },
  baton: (b) => (b.tube('#5a626b', 0, 0.2, 0, 0.022, 0.58), b.tube('#7a838c', 0, -0.03, 0, 0.028, 0.14), b.beam([0, 0.08, 0], [0, 0.08, 0.14], 0.035, '#5a626b')),
  stunBaton: (b) => {
    b.tube('#1d2024', 0, -0.02, 0, 0.032, 0.24)
    b.tube('#e2b93b', 0, 0.12, 0, 0.034, 0.04)
    b.tube(RUBBER, 0, 0.24, 0, 0.025, 0.22)
    for (const z of [-0.02, 0.02]) b.tube(STEEL, 0, 0.375, z, 0.008, 0.05)
    b.box(0.012, 0.012, 0.05, '#7fd4ff', 0, 0.38, 0, 0, 0)
  },
  wrench: (b) => {
    b.box(0.03, 0.36, 0.045, STEEL, 0, -0.08, 0, 0, 0)
    b.box(0.045, 0.07, 0.11, STEEL_DARK, 0, 0.27, 0, 0, 0)
    for (const z of [-0.045, 0.045]) b.box(0.045, 0.08, 0.035, STEEL, 0, 0.33, z, 0, 0)
  },
  bat: (b) => (b.tube(RUBBER, 0, 0, 0, 0.02, 0.22), b.tube(WOOD_DARK, 0, -0.12, 0, 0.032, 0.03), b.tube(WOOD, 0, 0.23, 0, 0.026, 0.28), b.tube(WOOD, 0, 0.52, 0, 0.04, 0.36), b.tube('#c08d50', 0, 0.71, 0, 0.034, 0.04)),
  crowbar: (b) => (b.tube(RED, 0, 0.27, 0, 0.019, 0.78), b.beam([0, 0.65, 0], [0, 0.7, 0.09], 0.036, RED), b.beam([0, 0.7, 0.09], [0, 0.63, 0.15], 0.032, STEEL), b.beam([0, -0.12, 0], [0, -0.18, -0.04], 0.034, STEEL)),
  golfClub: (b) => (b.tube(RUBBER, 0, 0, 0, 0.018, 0.26), b.tube(STEEL, 0, 0.5, 0, 0.011, 0.82), b.box(0.045, 0.06, 0.13, STEEL_DARK, 0, 0.9, 0.045, 0, 0)),
  shovel: (b) => (b.tube(WOOD, 0, 0.36, 0, 0.021, 1.22), b.tube(RUBBER, 0, -0.16, 0, 0.024, 0.18), b.tube(STEEL_DARK, 0, 0.86, 0, 0.027, 0.24), b.box(0.02, 0.2, 0.22, STEEL_DARK, 0, 0.93, 0, 0, 0), b.part('box', STEEL_DARK, 0, 1.11, 0, 0.02, 0.156, 0.156, Math.PI / 4, 0, 0, 0, 0)),
  machete: (b) => (b.box(0.035, 0.16, 0.05, RUBBER, 0, -0.08, 0, 0, 0), blade(b, 0.08, 0.465, 0.075, '#98a3ab')),
  katana: (b) => {
    b.box(0.032, 0.27, 0.04, '#2a2336', 0, -0.13, 0, 0, 0)
    b.part('tube', '#c9a24a', 0, 0.15, 0, 0.055, 0.015, 0.055)
    b.part('box', '#d6dee4', 0, 0.5, -0.02, 0.014, 0.7, 0.036, -0.06, 0, 0, 0, 0)
    b.part('box', '#d6dee4', 0, 0.86, -0.055, 0.014, 0.1, 0.028, -0.25, 0, 0, 0, 0)
  },
  fireAxe: (b) => {
    b.box(0.032, 0.83, 0.045, '#d9b23c', 0, -0.18, 0, 0, 0)
    b.box(0.05, 0.12, 0.12, RED, 0, 0.56, 0.02, 0, 0)
    b.box(0.03, 0.2, 0.07, RED, 0, 0.52, 0.11, 0, 0)
    b.box(0.018, 0.23, 0.035, STEEL, 0, 0.505, 0.155, 0, 0)
    b.part('cone', STEEL_DARK, 0, 0.62, -0.1, 0.03, 0.12, 0.03, -Math.PI / 2)
  },
  sledgehammer: (b) => (b.tube(WOOD, 0, 0.275, 0, 0.023, 0.91), b.box(0.11, 0.12, 0.26, '#565e66', 0, 0.61, 0, 0, 0), b.box(0.115, 0.125, 0.03, STEEL, 0, 0.607, 0.125, 0, 0)),
  ram: (b) => {
    b.tube('#23272c', 0, 0.19, 0, 0.085, 0.5)
    b.tube('#3a4047', 0, 0.465, 0, 0.105, 0.07)
    b.tube('#15181b', 0, -0.07, 0, 0.09, 0.04)
    for (const y of [0.05, 0.33]) b.beam([0, y, -0.08], [0, y, -0.17], 0.03, STEEL_DARK)
    b.beam([0, 0.05, -0.17], [0, 0.33, -0.17], 0.034, RUBBER)
  },

  water: (b) => bottle(b, '#a8d4ea', '#3e7fc4', '#2f64a8'),
  soda: (b) => can(b, '#c23a33', '#f1ece2', 0.085, 0.3),
  sportsDrink: (b) => bottle(b, '#f08a33', '#2b3138', '#e9e6de'),
  energyBar: (b) => packet(b, '#3f8f58', '#f2d35a', 0.14, 0.36),
  chips: (b) => (packet(b, '#e2a93a', '#c8442f', 0.3, 0.4, 0.1), b.box(0.3, 0.03, 0.05, '#c9ced2', 0, 0.4, 0, 0, 0)),
  jerky: (b) => (packet(b, '#6b3527', '#d9b877', 0.27, 0.36, 0.07), b.box(0.27, 0.03, 0.04, '#3f1f17', 0, 0.36, 0, 0, 0)),
  cannedBeans: (b) => can(b, '#b9c0c5', '#4c8a4a', 0.12, 0.28),
  bread: (b) => (b.box(0.46, 0.2, 0.22, '#b5793c', 0, 0, 0, 0, 0), b.box(0.42, 0.06, 0.24, '#c98d4c', 0, 0.18, 0, 0, 0), b.box(0.02, 0.2, 0.2, '#f0dcb4', 0.23, 0.01, 0, 0, 0)),
  apple: (b) => (b.part('ball', '#c8382f', 0, 0.15, 0, 0.16, 0.15, 0.16), b.beam([0, 0.28, 0], [0.03, 0.37, 0], 0.025, WOOD_DARK), b.part('bit', '#5a9440', 0.07, 0.35, 0, 0.06, 0.025, 0.04)),
  sandwich: (b) => {
    for (const [y, h, c] of [[0, 0.07, '#e8c98e'], [0.07, 0.035, '#5f9a45'], [0.105, 0.04, '#d8584a'], [0.145, 0.03, '#f0c652'], [0.175, 0.07, '#dcb878']] as const) b.box(0.4 - (y ? 0 : 0.01), h, 0.34, c, 0, y, 0, 0, 0)
  },

  bandage: (b) => (b.part('tube', '#f0ece2', 0, 0.15, 0, 0.15, 0.17, 0.15, Math.PI / 2, 0, 0, 0, 0), b.part('tube', '#c9c2b4', 0, 0.15, 0.01, 0.06, 0.17, 0.06, Math.PI / 2, 0, 0, 0, 0), b.box(0.26, 0.02, 0.16, '#f0ece2', 0.12, 0, 0, 0, 0)),
  firstAidKit: (b) => (b.box(0.5, 0.32, 0.18, '#cf3a34', 0, 0, 0, 0, 0), b.box(0.16, 0.05, 0.05, '#8d2420', 0, 0.32, 0, 0, 0), cross(b, 0.16, 0.095, 0.2, '#f4f1ea')),
  painkiller: (b) => (b.tube('#e78a35', 0, 0.12, 0, 0.09, 0.24), b.tube('#f2efe8', 0, 0.12, 0, 0.093, 0.1), b.tube('#f2efe8', 0, 0.27, 0, 0.095, 0.07)),
  splint: (b) => {
    for (const x of [-0.08, 0.08]) b.box(0.06, 0.5, 0.04, '#d6ab6c', x, 0, 0, 0, 0)
    for (const y of [0.08, 0.36]) b.box(0.25, 0.07, 0.06, '#f0ece2', 0, y, 0, 0, 0)
  },
  antibiotics: (b) => (b.box(0.36, 0.22, 0.1, '#eef1f3', 0, 0, 0, 0, 0), b.box(0.365, 0.07, 0.105, '#3a83c0', 0, 0.02, 0, 0, 0), cross(b, 0.155, 0.055, 0.09, '#3a83c0')),

  // A toothed wheel, a bolt and its nut.
  parts: (b) => {
    const [x, z] = [-0.06, -0.04]
    for (let i = 0; i < 8; i++) b.box(0.07, 0.07, 0.09, STEEL_DARK, x + Math.sin((i * Math.PI) / 4) * 0.17, 0, z + Math.cos((i * Math.PI) / 4) * 0.17, (i * Math.PI) / 4, 0)
    b.tube(STEEL, x, 0.045, z, 0.155, 0.09)
    b.tube(RUBBER, x, 0.092, z, 0.06, 0.012)
    b.beam([0.06, 0.05, 0.24], [0.27, 0.05, 0.1], 0.055, '#c9a05c')
    b.beam([0.26, 0.055, 0.107], [0.3, 0.055, 0.08], 0.11, '#a9773f')
    b.tube(STEEL, 0.2, 0.04, -0.12, 0.07, 0.08)
    b.tube(RUBBER, 0.2, 0.082, -0.12, 0.032, 0.012)
  },

  // Wound up and tied, its two ends out.
  cable: (b) => {
    const N = 14
    for (const [r, y, tone] of [[0.23, 0.035, RUBBER], [0.17, 0.05, '#33363a'], [0.21, 0.1, RUBBER]] as const)
      for (let i = 0; i < N; i++) {
        const [a, c] = [(i / N) * Math.PI * 2, ((i + 1) / N) * Math.PI * 2]
        b.beam([Math.sin(a) * r, y, Math.cos(a) * r], [Math.sin(c) * r, y, Math.cos(c) * r], 0.062, tone)
      }
    for (const a of [0.5, 2.6, 4.7]) b.box(0.12, 0.15, 0.035, '#c98a2b', Math.sin(a) * 0.2, 0, Math.cos(a) * 0.2, a + Math.PI / 2, 0)
    for (const s of [-1, 1]) b.beam([s * 0.06, 0.05, 0.23], [s * 0.12, 0.05, 0.36], 0.055, RUBBER), b.beam([s * 0.12, 0.05, 0.36], [s * 0.135, 0.05, 0.4], 0.035, '#c77a45')
  },
  // A small sealed one, its two poles on top.
  battery: (b) => {
    b.box(0.44, 0.27, 0.24, '#30353a', 0, 0, 0, 0, 0), b.box(0.46, 0.05, 0.26, '#4a5157', 0, 0.27, 0, 0, 0)
    b.box(0.445, 0.11, 0.245, '#d8b13c', 0, 0.08, 0, 0, 0)
    for (const [x, tone] of [[-0.14, RED], [0.14, '#1b1c1e']] as const) b.tube(tone, x, 0.33, 0, 0.045, 0.03), b.tube(STEEL, x, 0.355, 0, 0.025, 0.04)
  },
  circuitBoard: (b) => {
    b.box(0.5, 0.022, 0.38, '#2f7a4d', 0, 0, 0, 0, 0)
    b.box(0.14, 0.035, 0.14, '#1f2224', -0.07, 0.022, 0.02, 0, 0), b.box(0.1, 0.01, 0.1, STEEL, -0.07, 0.057, 0.02, 0, 0)
    for (const [x, z] of [[0.1, -0.1], [0.1, -0.02], [0.1, 0.06]]) b.box(0.1, 0.028, 0.045, '#1f2224', x, 0.022, z, 0, 0)
    for (const x of [-0.18, -0.1, -0.02]) b.tube('#3f6fa8', x, 0.05, -0.13, 0.024, 0.06)
    b.box(0.34, 0.03, 0.03, '#d3ab46', 0, 0.012, 0.18, 0, 0), b.box(0.06, 0.07, 0.09, STEEL_DARK, 0.21, 0.02, 0.1, 0, 0)
  },
  // Flat on its back: two fans, its bracket at one end, its contacts along the edge.
  gpu: (b) => {
    b.box(0.6, 0.09, 0.27, '#2b2f34', 0, 0.02, 0, 0, 0), b.box(0.6, 0.02, 0.29, '#2f7a4d', 0, 0, 0, 0, 0)
    for (const x of [-0.15, 0.15]) {
      b.tube('#15171a', x, 0.112, 0, 0.115, 0.012), b.tube(STEEL_DARK, x, 0.122, 0, 0.035, 0.014)
      for (let i = 0; i < 6; i++) b.box(0.03, 0.008, 0.085, '#4b5157', x + Math.sin((i * Math.PI) / 3) * 0.07, 0.118, Math.cos((i * Math.PI) / 3) * 0.07, (i * Math.PI) / 3 + 0.35, 0)
    }
    b.box(0.02, 0.16, 0.3, STEEL, -0.31, 0, 0, 0, 0), b.box(0.24, 0.015, 0.04, '#d3ab46', -0.04, 0.002, 0.16, 0, 0), b.box(0.6, 0.02, 0.02, '#8fd14f', 0, 0.07, 0.136, 0, 0)
  },

  ...GROCERY_MODELS,
  ...DISH_MODELS,
  ...CLOTHES_MODELS,
  ...GUN_MODELS,
  ...AMMO_MODELS,
}

/** Coins, a few on a small heap. */
const coins = (b: Builder) => {
  for (const [x, z, n] of [[0, 0, 5], [0.17, 0.05, 3], [-0.1, 0.15, 2], [-0.06, -0.17, 3]]) for (let i = 0; i < n; i++) b.tube(i % 2 ? '#d9a32e' : '#f0c24a', x + (i % 3) * 0.012, 0.02 + i * 0.04, z, 0.09, 0.036)
}

/** A crate of relief goods, as it is moved (work.ts): of cardboard, taped over, held by its sides. */
export const CRATE = { w: 0.42, h: 0.3, d: 0.32 }
export const crate = (b: Builder, c = '#b98d5b') => {
  const { w, h, d } = CRATE
  b.box(w, h, d, c, 0, 0, 0)
  b.box(0.07, h + 0.006, d + 0.008, '#d9c08f', 0, 0, 0)
  b.box(0.16, 0.1, 0.006, '#ece6d6', 0.11, h * 0.45, d / 2)
}

export const isGun = (kind: DropKind | HeldKind | null): kind is GunKind => !!kind && Object.hasOwn(SIMPLE_GUNS, kind)
/** A thing by itself, for the hand and the ground; a gun as simply as it is made for all but a player's hands (`SIMPLE_GUNS`), if so asked. */
export function gearModel(kind: DropKind | HeldKind, isSimple = false) {
  const b = new Builder(kind.length)
  if (isSimple && isGun(kind)) SIMPLE_GUNS[kind](b)
  else if (kind === 'coins') coins(b)
  else if (kind === 'crate') crate(b)
  else MODELS[kind](b)
  return b.geometry()
}
/** How long it is, and how far under the hand it begins: what its picture is taken by. */
export const isLong = (kind: DropKind) => kind !== 'coins' && (GEAR[kind].is === 'weapon' || GEAR[kind].is === 'gun')
