// The models of what the shops sell to eat and to wear (groceries.ts, clothes.ts), of their real sizes (m), the small
// ones a little larger, as gearModel.ts makes the rest.

import { CLOTHES, type ClothingKind } from './clothes'
import type { GROCERIES } from './groceries'
import type { Builder } from './model'

type Make = (b: Builder) => void

const box = (b: Builder, w: number, h: number, d: number, c: string, y = 0, x = 0, z = 0) => b.box(w, h, d, c, x, y, z, 0, 0)
/** A carton with a gable, and a stripe round it. */
const carton = (b: Builder, c: string, stripe: string, cap: string) => {
  box(b, 0.2, 0.36, 0.2, c)
  box(b, 0.205, 0.12, 0.205, stripe, 0.1)
  b.part('box', c, 0, 0.4, 0, 0.145, 0.145, 0.19, 0, 0, Math.PI / 4, 0, 0)
  box(b, 0.03, 0.06, 0.2, c, 0.46)
  b.tube(cap, 0.07, 0.43, 0.02, 0.03, 0.04, 0, -Math.PI / 4)
}
const can = (b: Builder, c: string, band: string, r: number, h: number) => {
  b.tube(c, 0, h / 2, 0, r, h)
  b.tube(band, 0, h / 2, 0, r * 1.02, h * 0.6)
  b.tube('#aeb8c0', 0, h, 0, r * 0.92, 0.02)
}
/** A packet standing up: its own colour, a stripe, and a picture on its front. */
const packet = (b: Builder, c: string, stripe: string, mark: string, w: number, h: number, d: number) => {
  box(b, w, h, d, c)
  box(b, w * 1.01, h * 0.22, d * 1.03, stripe, h * 0.68)
  box(b, w * 0.55, h * 0.36, 0.012, mark, h * 0.18, 0, d / 2)
}
/** Meat on a foam tray. */
const tray = (b: Builder, meat: (b: Builder) => void, c = '#e9ece8') => {
  box(b, 0.5, 0.04, 0.34, c)
  for (const s of [-1, 1]) box(b, 0.5, 0.04, 0.03, c, 0.04, 0, s * 0.155), box(b, 0.03, 0.04, 0.34, c, 0.04, s * 0.235)
  meat(b)
}
const round = (b: Builder, c: string, r: number, h = r, x = 0, z = 0) => b.part('ball', c, x, h, z, r, h, r)

export const GROCERY_MODELS: Record<keyof typeof GROCERIES, Make> = {
  milk: (b) => carton(b, '#f1f2ee', '#3a74b8', '#c2352b'),
  orangeJuice: (b) => carton(b, '#f0a035', '#f7f1e2', '#4c8a4a'),
  coldBrew: (b) => can(b, '#2a211d', '#b98a52', 0.075, 0.32),
  banana: (b) => {
    for (const [z, t] of [[-0.06, 0.12], [0, 0], [0.06, -0.12]] as const) {
      const at = [[-0.22, 0.16], [-0.12, 0.07], [0.02, 0.04], [0.15, 0.08], [0.22, 0.17]] as const
      at.slice(1).forEach(([x, y], i) => b.beam([at[i][0], at[i][1], z + t * at[i][0]], [x, y, z + t * x], 0.062, '#e8c33a'))
    }
    b.beam([0.22, 0.17, 0], [0.26, 0.23, 0], 0.05, '#7a6a2c')
  },
  orange: (b) => (round(b, '#e8852a', 0.15), b.part('bit', '#5a9440', 0, 0.3, 0, 0.04, 0.02, 0.04)),
  lettuce: (b) => {
    round(b, '#7fb04a', 0.17, 0.15)
    for (let i = 0; i < 9; i++) b.part('clump', b.pick(['#8fc257', '#6da03e', '#a4cf6c']), Math.cos(i * 0.7) * 0.12, 0.1 + (i % 3) * 0.06, Math.sin(i * 0.7) * 0.12, 0.09, 0.08, 0.09, i, i)
  },
  tomato: (b) => (round(b, '#cf3d2c', 0.15, 0.125), b.part('gem', '#4f8a3c', 0, 0.25, 0, 0.08, 0.02, 0.08)),
  cheese: (b) => {
    b.part('tube', '#eebc48', 0, 0.1, 0, 0.24, 0.2, 0.17)
    box(b, 0.3, 0.202, 0.2, '#f4cf6d', 0, 0.1, 0.06)
    for (const [x, y] of [[0.05, 0.06], [0.16, 0.12]] as const) box(b, 0.05, 0.05, 0.01, '#c9922f', y, x, 0.158)
  },
  peanutButter: (b) => (b.tube('#b87a3a', 0, 0.14, 0, 0.13, 0.28), b.tube('#e8dcc0', 0, 0.14, 0, 0.133, 0.14), b.tube('#c2352b', 0, 0.31, 0, 0.135, 0.07)),
  chocolate: (b) => (box(b, 0.24, 0.4, 0.05, '#4a2a1c'), box(b, 0.245, 0.24, 0.055, '#7d3a8a'), box(b, 0.246, 0.03, 0.056, '#d9b04a', 0.24)),
  cookies: (b) => {
    packet(b, '#3b62a8', '#f1ece2', '#d9a860', 0.36, 0.26, 0.12)
    for (const x of [-0.08, 0.06]) b.part('tube', '#b27a3e', x, 0.1, 0.07, 0.05, 0.02, 0.05, Math.PI / 2)
  },
  cereal: (b) => packet(b, '#d8a13a', '#b5342c', '#f4e7c0', 0.32, 0.46, 0.12),
  tunaCan: (b) => can(b, '#b9c0c5', '#2f6fae', 0.16, 0.12),
  soupCan: (b) => can(b, '#d3d7d9', '#c2352b', 0.115, 0.3),
  hotDogs: (b) => {
    box(b, 0.42, 0.03, 0.34, '#dfe5ea')
    for (let i = 0; i < 5; i++) b.part('tube', '#b8533c', 0, 0.065, -0.12 + i * 0.06, 0.031, 0.36, 0.031, 0, 0, Math.PI / 2)
    box(b, 0.12, 0.075, 0.345, '#e2b23a', 0.025)
  },
  duckNeck: (b) => tray(b, (b) => {
    // (Chopped, each piece bone in the middle, dark with the sauce.)
    for (const [x, z, turn] of [[-0.16, -0.07, 0.3], [-0.05, 0.05, 1.2], [0.05, -0.07, -0.4], [0.15, 0.06, 0.7], [-0.15, 0.08, -0.9]] as const) {
      const [dx, dz] = [Math.cos(turn) * 0.055, Math.sin(turn) * 0.055]
      b.beam([x - dx, 0.085, z - dz], [x + dx, 0.085, z + dz], 0.085, b.pick(['#7a3018', '#8c3a1c', '#6a2814']))
      b.beam([x - dx * 1.12, 0.085, z - dz * 1.12], [x + dx * 1.12, 0.085, z + dz * 1.12], 0.034, '#e2c39c')
    }
    for (const [x, z] of [[-0.09, -0.02], [0.1, 0], [0.01, 0.1]] as const) b.part('bit', '#d8362a', x, 0.12, z, 0.022)
  }, '#2b2f33'),
  eggs: (b) => {
    box(b, 0.44, 0.08, 0.2, '#a9aaa2')
    for (let i = 0; i < 6; i++) for (const z of [-0.045, 0.045]) b.part('ball', i % 2 ? '#e8d3b4' : '#f0e2cb', -0.175 + i * 0.07, 0.1, z, 0.034, 0.045, 0.034)
  },
  potato: (b) => (b.part('ball', '#b08a52', 0, 0.12, 0, 0.2, 0.12, 0.14), b.part('bit', '#8a6a3c', 0.08, 0.2, 0.05, 0.02), b.part('bit', '#8a6a3c', -0.07, 0.19, 0.07, 0.02)),
  onion: (b) => (round(b, '#c98a3e', 0.15, 0.13), b.part('cone', '#a9702c', 0, 0.3, 0, 0.04, 0.1, 0.04), b.tube('#e3b26a', 0, 0.12, 0, 0.152, 0.02)),
  rice: (b) => (box(b, 0.34, 0.42, 0.16, '#efece2'), box(b, 0.345, 0.16, 0.165, '#c2352b', 0.12), box(b, 0.3, 0.05, 0.05, '#dcd7c8', 0.42)),
  pasta: (b) => (box(b, 0.16, 0.5, 0.07, '#2f5fa0'), box(b, 0.09, 0.3, 0.075, '#e6c56c', 0.12)),
  groundBeef: (b) => tray(b, (b) => { for (let i = 0; i < 14; i++) b.part('clump', b.pick(['#b03c38', '#c25048', '#9a302e']), b.span(-0.17, 0.17), b.span(0.07, 0.11), b.span(-0.1, 0.1), 0.06) }),
  steak: (b) => tray(b, (b) => { b.part('ball', '#a8322f', -0.02, 0.07, 0, 0.2, 0.05, 0.12); b.beam([0.16, 0.08, -0.08], [0.14, 0.08, 0.09], 0.05, '#f0dfcf'); b.beam([-0.05, 0.115, -0.05], [0.06, 0.115, 0.05], 0.02, '#e6b9ac') }, '#2b2f33'),
  chicken: (b) => tray(b, (b) => { for (const s of [-1, 1]) b.part('ball', s > 0 ? '#eec0a6' : '#e8b498', s * 0.09, 0.08, s * 0.02, 0.12, 0.055, 0.1) }),
  salmon: (b) => tray(b, (b) => { box(b, 0.38, 0.07, 0.17, '#ea8258', 0.04); for (const x of [-0.12, -0.03, 0.06, 0.14]) box(b, 0.014, 0.072, 0.172, '#f6b896', 0.041, x) }, '#2b2f33'),
  bacon: (b) => { box(b, 0.42, 0.03, 0.26, '#e4e7e6'); for (let i = 0; i < 5; i++) box(b, 0.38, 0.035, 0.046, i % 2 ? '#e9c3ab' : '#b5463c', 0.03, 0, -0.095 + i * 0.047) },
  frozenPizza: (b) => {
    box(b, 0.5, 0.5, 0.06, '#b5342c')
    b.part('tube', '#e0b45a', 0, 0.25, 0.03, 0.19, 0.02, 0.19, Math.PI / 2)
    for (const [x, y] of [[-0.07, 0.3], [0.08, 0.27], [0, 0.17], [0.05, 0.36]] as const) b.part('tube', '#a8332b', x, y, 0.045, 0.035, 0.01, 0.035, Math.PI / 2)
  },
}

/** Clothes as they lie folded, or stand, each by its place and its own colours. */
const folded: Record<(typeof CLOTHES)[ClothingKind]['place'], (b: Builder, tone: string, trim: string) => void> = {
  head: (b, tone, trim) => (b.part('ball', tone, 0, 0.1, 0, 0.17, 0.16, 0.19), box(b, 0.36, 0.07, 0.4, trim, 0)),
  body: (b, tone, trim) => {
    box(b, 0.4, 0.5, 0.13, tone)
    for (const s of [-1, 1]) b.beam([s * 0.2, 0.46, 0], [s * 0.34, 0.12, 0.02], 0.13, tone)
    box(b, 0.12, 0.05, 0.14, trim, 0.46)
    box(b, 0.02, 0.44, 0.14, trim, 0)
  },
  vest: (b, tone, trim) => {
    box(b, 0.42, 0.42, 0.16, tone)
    for (const s of [-1, 1]) box(b, 0.1, 0.12, 0.15, tone, 0.42, s * 0.13)
    for (const y of [0.08, 0.2, 0.32]) box(b, 0.38, 0.04, 0.17, trim, y)
  },
  legs: (b, tone, trim) => {
    for (const s of [-1, 1]) box(b, 0.15, 0.52, 0.13, tone, 0, s * 0.09)
    box(b, 0.34, 0.12, 0.14, tone, 0.5)
    box(b, 0.345, 0.035, 0.145, trim, 0.59)
  },
  feet: (b, tone, trim) => {
    for (const s of [-1, 1]) box(b, 0.12, 0.1, 0.34, tone, 0.03, s * 0.09, 0.03), box(b, 0.12, 0.14, 0.15, tone, 0.1, s * 0.09, -0.06), box(b, 0.13, 0.035, 0.36, trim, 0, s * 0.09, 0.03)
  },
  back: (b, tone, trim) => {
    box(b, 0.36, 0.48, 0.2, tone)
    box(b, 0.28, 0.2, 0.08, trim, 0.06, 0, 0.13)
    box(b, 0.3, 0.06, 0.22, trim, 0.46)
    for (const s of [-1, 1]) box(b, 0.05, 0.4, 0.05, trim, 0.05, s * 0.1, -0.12)
  },
}
const HATS: Partial<Record<ClothingKind, Make>> = {
  cap: (b) => (b.part('ball', '#2f4d78', 0, 0.06, 0, 0.17, 0.14, 0.18), box(b, 0.24, 0.02, 0.17, '#e9e6de', 0.05, 0, 0.22)),
  motorHelmet: (b) => (b.part('ball', '#26292d', 0, 0.18, 0, 0.19, 0.19, 0.21), box(b, 0.3, 0.1, 0.1, '#7fb0c8', 0.15, 0, 0.14), box(b, 0.24, 0.08, 0.14, '#33373c', 0, 0, 0.12)),
  ballisticHelmet: (b) => {
    box(b, 0.34, 0.16, 0.38, '#8c7a55', 0.12), box(b, 0.27, 0.05, 0.3, '#8c7a55', 0.28), box(b, 0.34, 0.14, 0.12, '#8c7a55', 0, 0, -0.13)
    box(b, 0.36, 0.04, 0.2, '#17191b', 0.15), box(b, 0.08, 0.08, 0.03, '#17191b', 0.18, 0, 0.2)
  },
  plateCarrier: (b) => {
    box(b, 0.4, 0.44, 0.2, '#8c7a55'), box(b, 0.5, 0.2, 0.16, '#8c7a55', 0.02)
    for (const s of [-1, 1]) box(b, 0.1, 0.12, 0.18, '#8c7a55', 0.44, s * 0.13)
    for (const x of [-0.12, 0, 0.12]) box(b, 0.1, 0.17, 0.05, '#17191b', 0.05, x, 0.12)
    box(b, 0.18, 0.06, 0.02, '#e6e2d6', 0.32, -0.06, 0.11)
  },
  hikingPack: (b) => (folded.back(b, '#c2662b', '#26282b'), b.part('tube', '#4a5a48', 0, 0.62, 0, 0.09, 0.42, 0.09, 0, 0, Math.PI / 2)),
}
export const CLOTHES_MODELS = Object.fromEntries(Object.entries(CLOTHES).map(([kind, c]) => [kind, HATS[kind as ClothingKind] ?? ((b: Builder) => folded[c.place](b, c.tone, c.trim))])) as Record<ClothingKind, Make>
