// What more than one of the shops still open has in it (shops.ts): goods, small and plain, and what they stand on.

import { type Clothing, CLOTHES } from '../clothes'
import { CRATE, crate } from '../gearModel'
import { CLOTHES_MODELS } from '../groceryModel'
import { SIMPLE_GUNS } from '../gunModel'
import type { Builder } from '../model'
import type { Fixture } from '../rooms'
import type { Shelf } from '../shops'
import { shelfIn } from './shops'

export const STEEL = '#aeb8c0'
export const STEEL_DARK = '#6f7b86'
export const BLACK = '#26282b'
export const WOOD = '#a9773f'
export const WOOD_DARK = '#7a5636'
const PLANKS = ['#b08552', '#9c7345', '#c0955f'] as const
export const CARTON = ['#b98d5c', '#a97e4f', '#c79d6c'] as const
const SACK = ['#a89468', '#9a8659', '#b5a277'] as const
export const BLUE = '#2f5f96'
export const PAPER = '#efece2'
export const OLIVE = '#666b45'
export const OLIVE_DARK = '#474c31'
export const PALE_LIGHT = '#eef8ff'

/** A box standing on y, its colour just as told. */
export const box = (b: Builder, w: number, h: number, d: number, c: string, x: number, y: number, z: number) => b.box(w, h, d, c, x, y, z, 0, 0)
/** What shines of itself. */
export const light = (b: Builder, w: number, h: number, d: number, c: string, x: number, y: number, z: number, glow: number) => b.part('box', c, x, y + h / 2, z, w, h, d, 0, 0, 0, glow, 0)
/** Upright bars over `w`, from y to y + h, with a rail along each end of them. */
export function bars(b: Builder, w: number, h: number, x: number, y: number, z: number, every = 0.22, c = STEEL_DARK) {
  const n = Math.max(1, Math.round(w / every))
  for (let i = 0; i <= n; i++) box(b, 0.04, h, 0.04, c, x - w / 2 + (w * i) / n, y, z)
  for (const up of [y, y + h - 0.05]) box(b, w + 0.04, 0.05, 0.06, c, x, up, z)
}
/** So many places in a row over `w`, some of them empty. */
export function row(b: Builder, w: number, every: number, full: number, each: (x: number, i: number) => void) {
  const n = Math.max(1, Math.floor(w / every))
  for (let i = 0; i < n; i++) if (b.rnd() < full) each(-w / 2 + (w * (i + 0.5)) / n, i)
}

// ── Goods, small and plain: many of them stand in a room ──

type Good = (b: Builder, x: number, y: number, z: number) => void
const carton = (tones: readonly string[], bands: readonly string[], w = 0.3, h = 0.34, d = 0.24): Good => (b, x, y, z) => {
  const tall = h * b.span(0.8, 1.05)
  b.box(w, tall, d, b.pick(tones), x, y, z)
  b.box(w * 1.02, tall * 0.35, d * 1.03, b.pick(bands), x, y + tall * 0.3, z)
}
const can = (tones: readonly string[]): Good => (b, x, y, z) => {
  for (const s of [-1, 1]) b.box(0.14, 0.24, 0.14, b.pick(tones), x + s * 0.09, y, z)
}
const bottles = (tones: readonly string[], caps: readonly string[]): Good => (b, x, y, z) => {
  for (const s of [-1, 1]) {
    const c = b.pick(tones)
    box(b, 0.12, 0.27, 0.12, c, x + s * 0.08, y, z)
    box(b, 0.055, 0.09, 0.055, b.pick(caps), x + s * 0.08, y + 0.27, z)
  }
}
const long = (c: string, head: string): Good => (b, x, y, z) => {
  b.beam([x, y, z + 0.1], [x, y + 0.72, z - 0.06], 0.045, c)
  b.beam([x, y + 0.55, z - 0.02], [x, y + 0.75, z - 0.07], 0.12, head)
}

/** A long gun of the racks, stood on its butt. */
const stood = (make: (b: Builder) => void): Good => (b, x, y, z) => b.in(x, y + 0.42, z, 0, () => make(b))

export const GOODS: Record<Shelf, readonly Good[]> = {
  // (Sold nowhere.)
  material: [],
  food: [
    carton(['#d8a13a', '#b5342c', '#e9e2d0', '#3b62a8'], ['#f4e7c0', '#c2352b', '#2f5fa0']),
    carton(['#efece2', '#dcd7c8'], ['#c2352b', '#4c8a4a'], 0.34, 0.3),
    can(['#c2352b', '#d3d7d9', '#2f6fae', '#e2b23a']),
    carton(['#5a8f46', '#d9762e', '#7d3a8a'], ['#f1ece2', '#e2b23a'], 0.26, 0.38, 0.14),
    carton(CARTON, ['#e9e2d0'], 0.38, 0.3, 0.3),
  ],
  drink: [
    bottles(['#8cc4e0', '#a9d8e4'], ['#f1f2ee', '#2f6fae']),
    bottles(['#5a2f22', '#c2352b', '#4c8a4a'], ['#f1f2ee', '#c2352b']),
    bottles(['#f0a035', '#e8c33a', '#4fb3a4'], ['#d9762e', '#f1f2ee']),
    can(['#c2352b', '#2f6fae', '#4c8a4a', '#2a211d']),
  ],
  fresh: [
    carton(['#f1f2ee'], ['#3a74b8', '#4c8a4a'], 0.17, 0.34, 0.17),
    carton(['#eebc48', '#f4cf6d'], ['#c9922f'], 0.28, 0.14),
    carton(['#e9ece8'], ['#b03c38', '#ea8258', '#eec0a6'], 0.34, 0.12, 0.26),
    carton(['#a9aaa2', '#e9ece8'], ['#e8d3b4'], 0.36, 0.12, 0.22),
    carton(['#b5342c', '#2f5fa0'], ['#e0b45a'], 0.32, 0.32, 0.08),
  ],
  medicine: [
    carton(['#f4f5f3'], ['#c2352b'], 0.22, 0.2, 0.14),
    carton(['#f4f5f3'], ['#3a83c0', '#4c8a4a'], 0.18, 0.26, 0.12),
    bottles(['#d9762e', '#e8e6df'], ['#f4f5f3']),
    (b, x, y, z) => {
      box(b, 0.36, 0.26, 0.18, '#c2352b', x, y, z)
      box(b, 0.16, 0.055, 0.19, PAPER, x, y + 0.1, z)
      box(b, 0.055, 0.16, 0.19, PAPER, x, y + 0.05, z)
    },
  ],
  gun: [stood(SIMPLE_GUNS.shotgun), stood(SIMPLE_GUNS.huntingRifle), stood(SIMPLE_GUNS.rimfireRifle), stood(SIMPLE_GUNS.t3x), stood(SIMPLE_GUNS.ar15), stood(SIMPLE_GUNS.ak47), stood(SIMPLE_GUNS.sr25), stood(SIMPLE_GUNS.m14), stood(SIMPLE_GUNS.svd), stood(SIMPLE_GUNS.garand), stood(SIMPLE_GUNS.mosin), stood(SIMPLE_GUNS.kar98k), stood(SIMPLE_GUNS.sks)],
  ammo: [carton(['#3b7a57', '#3b62a8', '#7d3a8a', '#b5342c'], ['#f1ece2'], 0.2, 0.13, 0.15), carton(['#2b2f33', '#4a5a48'], ['#c2352b', '#e2b23a'], 0.24, 0.16, 0.17)],
  weapon: [long(WOOD, STEEL), long('#d9b23c', '#c2352b'), long(BLACK, STEEL), long('#c2352b', '#c2352b'), carton(['#4a5a48', '#5b6470'], ['#e2b23a'], 0.34, 0.26, 0.3)],
  clothing: [
    (b, x, y, z) => {
      for (let i = 0, n = 2 + Math.floor(b.rnd() * 3); i < n; i++) b.box(0.36, 0.085, 0.3, b.pick(CLOTH), x, y + i * 0.09, z)
    },
    (b, x, y, z) => {
      const { tone, trim } = CLOTHES[b.pick(BAGS)]
      b.box(0.32, 0.4, 0.2, tone, x, y, z)
      b.box(0.24, 0.16, 0.08, trim, x, y + 0.04, z + 0.12)
    },
    carton(CARTON, PLANKS, 0.4, 0.24, 0.3),
  ],
}
const BAGS = ['daypack', 'hikingPack'] as const
export const CLOTH = Object.values(CLOTHES).map((c: Clothing) => c.tone)

/** A row of a shelf's goods, each `s` times as large. */
export const stock = (b: Builder, of: Shelf, w: number, y: number, z: number, full: number, every = 0.44, s = 1) => row(b, w, every, full, (x) => b.in(x, y, z, 0, () => b.pick(GOODS[of])(b, 0, 0, 0), s))

// ── What stands in more than one of the shops ──

export type Make = (b: Builder, w: number, d: number, of: Shelf | null, f: Fixture) => void

/** Doors of glass, with what is cold behind them, lit. */
const cooler: Make = (b, w, d, of) => {
  const [H, T] = [2.1, 0.08]
  box(b, w, 0.22, d * 0.96, '#3c444c', 0, 0, 0)
  box(b, w, H, T, '#dfe6ea', 0, 0, -d / 2 + T / 2)
  box(b, w, 0.3, d * 0.96, '#e9edef', 0, H, 0)
  light(b, w - 0.2, 0.09, 0.03, '#8fd0f0', 0, H + 0.11, d * 0.48, 1.2)
  for (const s of [-1, 1]) box(b, T, H, d * 0.94, '#dfe6ea', s * (w / 2 - T / 2), 0, 0)
  light(b, w - 0.2, 0.05, 0.05, PALE_LIGHT, 0, H - 0.08, d * 0.2, 1.6)
  for (const y of [0.24, 0.85, 1.46]) {
    if (y > 0.3) box(b, w - 0.16, 0.035, d * 0.7, STEEL, 0, y - 0.035, -d * 0.08)
    stock(b, of ?? 'drink', w - 0.3, y, d * 0.06, 0.75, 0.55, 1.25)
  }
  const doors = Math.round(w)
  for (let i = 0; i <= doors; i++) box(b, 0.055, H - 0.22, 0.05, STEEL_DARK, -w / 2 + 0.03 + ((w - 0.06) * i) / doors, 0.22, d * 0.47)
  for (let i = 0; i < doors; i++) box(b, 0.035, 0.5, 0.05, BLACK, -w / 2 + ((i + 0.86) * w) / doors, 0.9, d * 0.5)
}
/** The till: a counter, all of it caged, with a gap to pay and be served through. */
const till: Make = (b, w, d) => {
  const [front, H] = [d / 2 - 0.08, 2.3]
  box(b, w, 0.95, d * 0.55, '#56616b', 0, 0, d * 0.2)
  box(b, w, 0.06, d * 0.62, WOOD, 0, 0.95, d * 0.18)
  box(b, w * 0.94, 0.5, 0.03, STEEL_DARK, 0, 0.2, d * 0.475)
  // (The gap in its middle.)
  const gap = Math.min(0.9, w * 0.4)
  for (const s of [-1, 1]) bars(b, (w - gap) / 2 - 0.02, H - 1.01, s * (w + gap) / 4, 1.01, front, 0.2)
  bars(b, gap, H - 1.55, 0, 1.55, front, 0.2)
  for (const s of [-1, 1]) {
    box(b, 0.08, H, 0.08, STEEL_DARK, s * (w / 2 - 0.04), 0, front)
    box(b, 0.08, H, 0.08, STEEL_DARK, s * (w / 2 - 0.04), 0, -d / 2 + 0.06)
    box(b, 0.05, 0.06, d - 0.12, STEEL_DARK, s * (w / 2 - 0.04), H - 0.06, 0)
  }
  b.in(-w * 0.28, 1.01, d * 0.05, 0, () => {
    box(b, 0.36, 0.13, 0.32, BLACK, 0, 0, 0)
    b.part('box', '#3c444c', 0, 0.3, 0.04, 0.3, 0.24, 0.04, -0.3)
    b.part('box', '#7fd6c0', 0, 0.3, 0.066, 0.24, 0.17, 0.02, -0.3, 0, 0, 1, 0)
  })
  box(b, 0.3, 0.12, 0.24, '#4c8a4a', w * 0.24, 1.01, d * 0.05)
}
/** A window boarded up: planks across it, not all straight, what is outside between them. */
const boards: Make = (b, w, d) => {
  const z = -d / 2 + 0.08
  for (const s of [-1, 1]) box(b, 0.1, 2.25, 0.08, WOOD_DARK, s * (w / 2 - 0.12), 0.05, z)
  box(b, w - 0.1, 1.7, 0.03, '#5d7280', 0, 0.35, z - 0.04)
  b.pane(w - 0.1, 1.7, 0, 0.35, z - 0.02, 0.15)
  for (let i = 0; i < 7; i++) b.part('box', b.pick(PLANKS), b.span(-0.03, 0.03), 0.3 + i * 0.3, z + 0.07, w - b.span(0.08, 0.24), 0.22, 0.05, 0, 0, b.span(-0.05, 0.05))
  b.part('box', b.pick(PLANKS), 0, 1.25, z + 0.12, Math.hypot(w, 1.5) * 0.86, 0.2, 0.05, 0, 0, Math.atan2(1.5, w))
}
const sandbags: Make = (b, w, d) => {
  for (let up = 0; up < 4; up++) row(b, w - (up % 2) * 0.5 - 0.06, 0.5, 1, (x) => {
    for (const s of d > 0.7 && up < 3 ? [-1, 1] : [0]) b.part('rock', b.pick(SACK), x, 0.12 + up * 0.2, s * d * 0.24, 0.28, 0.14, 0.21, 0, b.span(-0.1, 0.1))
  })
}
/** Crossed beams and wire before a way in. */
const barricade: Make = (b, w, d) => {
  for (const x of [-w / 2 + 0.3, 0, w / 2 - 0.3]) for (const s of [-1, 1]) b.beam([x - 0.2, 0.03, s * d * 0.36], [x + 0.2, 1.15, -s * d * 0.36], 0.1, b.pick(PLANKS))
  b.beam([-w / 2 + 0.05, 0.6, 0], [w / 2 - 0.05, 0.6, 0], 0.12, WOOD_DARK)
  for (let i = 0; i < w * 5; i++) b.part('tube', STEEL, -w / 2 + 0.15 + i * 0.19, 0.93, 0, 0.15, 0.022, 0.15, 0, 0, Math.PI / 2 + (i % 2 ? 0.3 : -0.3))
}
const stand: Make = (b, w, d, of) => {
  const isWorn = of === 'clothing'
  box(b, w * 0.8, 0.1, d * 0.8, BLACK, 0, 0, 0)
  if (isWorn) {
    row(b, w, 1, 1, (x) => {
      b.tube(STEEL_DARK, x, 0.55, 0, 0.035, 0.95)
      b.in(x, 0.85, 0, 0, () => CLOTHES_MODELS.stabVest(b), 1.25)
    })
    return
  }
  box(b, w * 0.7, 1.7, 0.06, STEEL_DARK, 0, 0.1, -d * 0.2)
  for (const y of [0.35, 0.85, 1.35]) {
    box(b, w * 0.78, 0.03, d * 0.5, STEEL, 0, y, 0)
    stock(b, of ?? 'medicine', w * 0.76, y + 0.03, 0.02, 0.9, 0.26)
  }
  box(b, w * 0.7, 0.22, 0.08, '#c2352b', 0, 1.8, -d * 0.2)
}

/** A board on its feet, with what is asked for pinned to it. */
const errandBoard: Make = (b, w, d) => {
  const z = -d * 0.2
  for (const s of [-1, 1]) {
    box(b, 0.07, 2, 0.07, WOOD_DARK, s * (w / 2 - 0.1), 0, z)
    b.beam([s * (w / 2 - 0.1), 0.04, z - 0.2], [s * (w / 2 - 0.1), 0.04, z + 0.36], 0.07, WOOD_DARK)
  }
  box(b, w - 0.2, 1.16, 0.05, WOOD, 0, 0.8, z)
  for (const y of [0.78, 1.94]) box(b, w - 0.14, 0.07, 0.09, WOOD_DARK, 0, y, z)
  // (Sheets, not all straight, a pin in each; and one torn off.)
  for (const [i, y] of [1.42, 0.9].entries())
    row(b, w - 0.34, 0.4, i ? 0.75 : 1, (x, n) => {
      const [h, tilt] = [b.span(0.36, 0.44), b.span(-0.07, 0.07)]
      b.part('box', b.pick([PAPER, PAPER, '#e9dfb8', '#d5e0e4']), x, y + h / 2, z + 0.034, 0.3, h, 0.012, 0, 0, tilt)
      for (let l = 0; l < 3; l++) b.part('box', '#8b8f8c', x - 0.02, y + h * 0.64 - l * 0.08, z + 0.042, 0.2 - l * 0.03, 0.02, 0.006, 0, 0, tilt)
      b.part('box', (n + i) % 2 ? '#c2352b' : BLUE, x, y + h - 0.03, z + 0.05, 0.04, 0.04, 0.03)
    })
}
/** Slats on their blocks, to stand goods on: how high. */
const slats = (b: Builder, w: number, d: number) => {
  for (const s of [-1, 0, 1]) box(b, w * 0.92, 0.09, 0.09, WOOD_DARK, 0, 0, s * (d / 2 - 0.1))
  row(b, w - 0.04, 0.2, 1, (x) => box(b, 0.15, 0.03, d * 0.94, b.pick(PLANKS), x, 0.09, 0))
  return 0.12
}
/** Crates one on another, as many as go there, `up` high; not all straight. */
const stacked = (b: Builder, w: number, d: number, y: number, up: number, isLoose: number) => {
  const deep = Math.max(1, Math.floor((d - 0.04) / (CRATE.d + 0.04)))
  for (let l = 0; l < up; l++) for (let j = 0; j < deep; j++) row(b, w - 0.04, CRATE.w + 0.04, l === up - 1 ? 1 - isLoose : 1, (x) => b.in(x, y + l * CRATE.h, (j - (deep - 1) / 2) * (CRATE.d + 0.04), b.span(-0.05, 0.05), () => crate(b, b.pick(['#b98d5b', '#c19764', '#ad8252']))))
}
const crates: Make = (b, w, d) => stacked(b, w, d, slats(b, w, d), 3, 0.4)
const pallet: Make = (b, w, d) => stacked(b, w, d, slats(b, w, d), 1, 0.5)
const SHARED: Record<string, Make> = { cooler, till, boards, sandbags, barricade, stand, errandBoard, crates, pallet }

/** A long gun, lying along x, its muzzle toward +x. */
export const rifle = (b: Builder, x: number, y: number, z: number, isWooden: boolean) => {
  const c = isWooden ? WOOD : BLACK
  box(b, 0.62, 0.05, 0.045, '#33383d', x + 0.2, y, z)
  box(b, 0.3, 0.035, 0.035, '#4c535b', x + 0.62, y + 0.01, z)
  box(b, 0.3, 0.07, 0.05, c, x + 0.24, y - 0.045, z)
  b.part('box', c, x - 0.25, y - 0.035, z, 0.36, 0.12, 0.05, 0, 0, 0.16)
  b.part('box', c, x - 0.03, y - 0.09, z, 0.06, 0.14, 0.045, 0, 0, -0.3)
  if (!isWooden) box(b, 0.07, 0.19, 0.045, '#3c444c', x + 0.1, y - 0.18, z)
  if (b.rnd() < 0.4) b.part('tube', '#33383d', x + 0.08, y + 0.09, z, 0.035, 0.24, 0.035, 0, 0, Math.PI / 2)
}
export const pistol = (b: Builder, x: number, y: number, z: number, ry: number) => b.in(x, y, z, ry, () => {
  const c = b.pick([BLACK, '#33383d', STEEL])
  box(b, 0.26, 0.05, 0.07, c, 0.03, 0, 0)
  b.part('box', b.pick([BLACK, WOOD_DARK]), -0.07, 0.025, 0.08, 0.07, 0.045, 0.14, 0, 0.25)
})

/** Each kind's model, of those told here or of what the shops share; one there is none for stands as a plain crate. */
export const looksOf = (own: Record<string, Make>) => (b: Builder, f: Fixture, w: number, d: number) => (own[f.kind] ?? SHARED[f.kind] ?? ((c: Builder) => c.box(w * 0.8, 0.8, d * 0.8, CARTON[0], 0, 0, 0)))(b, w, d, shelfIn(f.id), f)
/** A line painted on the floor, from (x, z), so long. */
export const line = (b: Builder, c: string, x: number, z: number, w: number, d: number) => b.part('flat', c, x + w / 2, 0.012, z + d / 2, w, 1, d, 0, 0, 0, 0, 0)
