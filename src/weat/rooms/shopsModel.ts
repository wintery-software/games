// How the shops still open look inside (shops.ts): boarded up and barred, their shelves half full.

import { type Clothing, CLOTHES, type ClothingKind } from '../clothes'
import { CLOTHES_MODELS } from '../groceryModel'
import { GUN_MODELS } from '../gunModel'
import type { Builder } from '../model'
import type { RoomLook } from '../roomModel'
import type { Fixture } from '../rooms'
import type { Shelf } from '../shops'
import { shelfIn } from './shops'

const STEEL = '#aeb8c0'
const STEEL_DARK = '#6f7b86'
const BLACK = '#26282b'
const WOOD = '#a9773f'
const WOOD_DARK = '#7a5636'
const PLANKS = ['#b08552', '#9c7345', '#c0955f'] as const
const CARTON = ['#b98d5c', '#a97e4f', '#c79d6c'] as const
const SACK = ['#a89468', '#9a8659', '#b5a277'] as const
const ORANGE = '#d9762e'
const BLUE = '#2f5f96'
const PAPER = '#efece2'
const PALE_LIGHT = '#eef8ff'

/** A box standing on y, its colour just as told. */
const box = (b: Builder, w: number, h: number, d: number, c: string, x: number, y: number, z: number) => b.box(w, h, d, c, x, y, z, 0, 0)
/** What shines of itself. */
const light = (b: Builder, w: number, h: number, d: number, c: string, x: number, y: number, z: number, glow: number) => b.part('box', c, x, y + h / 2, z, w, h, d, 0, 0, 0, glow, 0)
/** Upright bars over `w`, from y to y + h, with a rail along each end of them. */
function bars(b: Builder, w: number, h: number, x: number, y: number, z: number, every = 0.22, c = STEEL_DARK) {
  const n = Math.max(1, Math.round(w / every))
  for (let i = 0; i <= n; i++) box(b, 0.04, h, 0.04, c, x - w / 2 + (w * i) / n, y, z)
  for (const up of [y, y + h - 0.05]) box(b, w + 0.04, 0.05, 0.06, c, x, up, z)
}
/** So many places in a row over `w`, some of them empty. */
function row(b: Builder, w: number, every: number, full: number, each: (x: number, i: number) => void) {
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
const heap = (tones: readonly string[], r: number): Good => (b, x, y, z) => {
  for (let i = 0; i < 3; i++) b.part('clump', b.pick(tones), x + (i - 1) * r * 1.3, y + r * 0.9, z + b.span(-0.05, 0.05), r)
}
const long = (c: string, head: string): Good => (b, x, y, z) => {
  b.beam([x, y, z + 0.1], [x, y + 0.72, z - 0.06], 0.045, c)
  b.beam([x, y + 0.55, z - 0.02], [x, y + 0.75, z - 0.07], 0.12, head)
}

/** A long gun of the racks, stood on its butt. */
const stood = (make: (b: Builder) => void): Good => (b, x, y, z) => b.in(x, y + 0.42, z, 0, () => make(b))

const GOODS: Record<Shelf, readonly Good[]> = {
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
  gun: [stood(GUN_MODELS.shotgun), stood(GUN_MODELS.huntingRifle), stood(GUN_MODELS.rimfireRifle)],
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
const CLOTH = Object.values(CLOTHES).map((c: Clothing) => c.tone)

/** A row of a shelf's goods, each `s` times as large. */
const stock = (b: Builder, of: Shelf, w: number, y: number, z: number, full: number, every = 0.44, s = 1) => row(b, w, every, full, (x) => b.in(x, y, z, 0, () => b.pick(GOODS[of])(b, 0, 0, 0), s))

// ── What stands in more than one of the shops ──

const FACES = ['#c2352b', '#2f6fae', '#4c8a4a', '#e2b23a']
type Make = (b: Builder, w: number, d: number, of: Shelf | null) => void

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

const SHARED: Record<string, Make> = { cooler, till, boards, sandbags, barricade, stand }

// ── The warehouse ──

/** Steel racks, blue posts and orange beams: goods to take below, cartons on pallets above; the same from either side. */
const rack: Make = (b, w, d, of) => {
  const bays = Math.max(1, Math.round(w / 2.4))
  for (let i = 0; i <= bays; i++) for (const s of [-1, 1]) box(b, 0.09, 2.9, 0.09, BLUE, -w / 2 + 0.06 + ((w - 0.12) * i) / bays, 0, s * (d / 2 - 0.08))
  for (const x of [-w / 2 + 0.06, w / 2 - 0.06]) b.beam([x, 0.3, -(d / 2 - 0.08)], [x, 2.6, d / 2 - 0.08], 0.05, BLUE)
  for (const [i, y] of [0.14, 0.95, 1.8].entries()) {
    for (const s of [-1, 1]) box(b, w - 0.1, 0.1, 0.07, ORANGE, 0, y - 0.06, s * (d / 2 - 0.07))
    box(b, w - 0.14, 0.035, d - 0.16, i ? '#9aa2a8' : WOOD, 0, y, 0)
    if (i < 2) for (const s of [-1, 1]) b.in(0, y + 0.035, 0, s > 0 ? 0 : Math.PI, () => {
      stock(b, of ?? 'food', w - 0.4, 0, d / 2 - 0.29, 0.85, 0.66, 1.35)
      row(b, w - 0.4, 1.3, 0.8, (x) => b.box(1.05, b.span(0.3, 0.6), 0.4, b.pick(CARTON), x, 0, d / 2 - 0.72))
    })
    else row(b, w - 0.4, 1.15, 0.75, (x) => {
      const h = b.span(0.45, 0.95)
      box(b, 1, 0.09, d * 0.72, WOOD_DARK, x, y + 0.035, 0)
      for (const q of [-1, 1]) b.box(0.95, h * b.span(0.85, 1), d * 0.33, b.pick(CARTON), x, y + 0.125, q * d * 0.175)
      b.box(0.97, 0.1, d * 0.7, b.pick(FACES), x, y + 0.125 + h * 0.4, 0)
    })
  }
}
const pallet = (b: Builder, w: number, d: number) => {
  for (const x of [-1, 0, 1]) box(b, 0.1, 0.09, d, WOOD_DARK, x * (w / 2 - 0.05), 0, 0)
  for (let i = 0; i < 6; i++) b.box(w, 0.035, d / 7.5, b.pick(PLANKS), 0, 0.09, -d / 2 + d / 15 + (i * (d - d / 7.5)) / 5)
}
const PRODUCE: readonly Good[] = [heap(['#c43b34', '#b5342c', '#d6574a'], 0.09), heap(['#e8852a', '#f09a3c'], 0.095), heap(['#7fb04a', '#8fc257', '#a4cf6c'], 0.12), heap(['#cf3d2c', '#e0523e'], 0.085), heap(['#b08a52', '#9c7843'], 0.1), heap(['#e8c33a', '#f0d158'], 0.09)]
const WAREHOUSE: Record<string, Make> = {
  rack,
  bin: (b, w, d) => {
    b.in(0, 0, 0, 0, () => pallet(b, w * 0.94, d * 0.94))
    // (Four crates of a kind each, each its own.)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const [x, z] = [sx * w * 0.235, sz * d * 0.235]
      const each = b.pick(PRODUCE)
      box(b, w * 0.44, 0.5, d * 0.44, b.pick(CARTON), x, 0.125, z)
      box(b, w * 0.46, 0.07, d * 0.46, '#4c8a4a', x, 0.58, z)
      for (const k of [-1, 1]) each(b, x, 0.63, z + k * 0.17)
    }
  },
  pallet: (b, w, d) => {
    pallet(b, w * 0.94, d * 0.94)
    const c = b.pick(['#8cc4e0', '#e9e2d0', '#b98d5c'])
    for (let up = 0; up < 3; up++) for (let i = 0; i < 3; i++) for (let k = 0; k < 3; k++) if (up < 2 || b.rnd() < 0.5) b.box(w * 0.29, 0.36, d * 0.29, c, (i - 1) * w * 0.3, 0.13 + up * 0.37, (k - 1) * d * 0.3)
    if (c === '#8cc4e0') for (const y of [0.28, 0.65]) box(b, w * 0.91, 0.09, d * 0.91, '#f1f2ee', 0, y, 0)
  },
  tires: (b, w, d) => {
    for (const s of [-1, 1]) for (let i = 0, n = 4 + Math.floor(b.rnd() * 3); i < n; i++) {
      const x = s * w * 0.24
      b.tube(BLACK, x, 0.13 + i * 0.235, 0, Math.min(0.42, d * 0.42), 0.21)
      if (i === n - 1) b.tube(STEEL, x, 0.14 + i * 0.235, 0, 0.2, 0.212)
    }
    box(b, w * 0.9, 0.04, 0.05, ORANGE, 0, 1.75, -d / 2 + 0.05)
    for (const s of [-1, 1]) box(b, 0.05, 1.8, 0.05, STEEL_DARK, s * w * 0.45, 0, -d / 2 + 0.05)
  },
  // (A car up on it, its nose along x, a wheel off.)
  lift: (b, w, d) => {
    const [UP, L] = [1.05, Math.min(3.8, w - 0.2)]
    for (const s of [-1, 1]) {
      box(b, 0.24, 2.5, 0.2, '#c2352b', 0, 0, s * (d / 2 - 0.1))
      box(b, 0.5, 0.08, 0.24, '#7d2a24', 0, 0, s * (d / 2 - 0.12))
      for (const x of [-0.75, 0.75]) b.beam([0, UP - 0.05, s * (d / 2 - 0.18)], [x, UP - 0.05, s * 0.45], 0.09, STEEL_DARK)
    }
    box(b, 0.16, 0.12, d - 0.1, '#c2352b', 0, 2.5, 0)
    box(b, L, 0.42, 1.45, '#c9cdd0', 0, UP, 0)
    box(b, L * 0.52, 0.42, 1.3, '#3f5563', -L * 0.04, UP + 0.42, 0)
    box(b, L * 0.46, 0.06, 1.24, '#c9cdd0', -L * 0.04, UP + 0.84, 0)
    for (const s of [-1, 1]) {
      box(b, 0.07, 0.42, 1.32, '#c9cdd0', s * L * 0.1 - L * 0.04, UP + 0.42, 0)
      box(b, 0.05, 0.12, 0.3, '#f2e8c4', L / 2, UP + 0.2, s * 0.5)
      box(b, 0.05, 0.12, 0.26, '#b5342c', -L / 2, UP + 0.2, s * 0.52)
      for (const x of [-L * 0.31, L * 0.31]) {
        const isOff = s > 0 && x > 0
        b.part('tube', isOff ? STEEL_DARK : BLACK, x, UP, s * 0.68, isOff ? 0.14 : 0.32, isOff ? 0.12 : 0.2, isOff ? 0.14 : 0.32, Math.PI / 2)
        if (!isOff) b.part('tube', STEEL, x, UP, s * 0.7, 0.17, 0.2, 0.17, Math.PI / 2)
      }
    }
    b.tube(BLACK, L * 0.36, 0.11, 0.55, 0.32, 0.2)
    b.tube(STEEL, L * 0.36, 0.12, 0.55, 0.16, 0.202)
  },
  carts: (b, w, d) => row(b, w - 0.4, 0.5, 1, (x) => {
    // (Pushed one into another, along x.)
    const D = d * 0.62
    for (const s of [-1, 1]) {
      for (const y of [0.5, 0.72, 0.94]) box(b, 0.62, 0.03, 0.03, STEEL, x, y, s * D * 0.5)
      box(b, 0.7, 0.04, 0.04, STEEL_DARK, x, 0.16, s * D * 0.42)
      box(b, 0.09, 0.12, 0.05, BLACK, x + 0.25, 0.02, s * D * 0.42)
    }
    for (const y of [0.5, 0.94]) box(b, 0.03, 0.03, D, STEEL, x + 0.31, y, 0)
    box(b, 0.62, 0.02, D, STEEL_DARK, x, 0.48, 0)
    box(b, 0.05, 0.05, D * 1.05, '#c2352b', x - 0.31, 1, 0)
    for (const s of [-1, 1]) b.beam([x - 0.31, 1, s * D * 0.46], [x - 0.2, 0.18, s * D * 0.42], 0.035, STEEL_DARK)
  }),
  // (A table with its four seats on arms.)
  bench: (b, w, d) => {
    b.tube(STEEL_DARK, 0, 0.36, 0, 0.07, 0.72)
    box(b, w * 0.5, 0.07, d * 0.5, '#e9e6de', 0, 0.72, 0)
    box(b, w * 0.52, 0.035, d * 0.52, '#c2352b', 0, 0.71, 0)
    for (let i = 0; i < 4; i++) b.in(0, 0, 0, (i * Math.PI) / 2, () => {
      box(b, 0.07, 0.07, w * 0.3, STEEL_DARK, 0, 0.2, w * 0.2)
      b.tube(STEEL_DARK, 0, 0.32, w * 0.36, 0.05, 0.28)
      b.tube('#c2352b', 0, 0.47, w * 0.36, 0.2, 0.06)
    })
    if (b.rnd() < 0.7) b.tube(PAPER, 0.15, 0.88, 0.1, 0.06, 0.18)
  },
  grill: (b, w, d) => {
    box(b, w, 0.95, d * 0.7, STEEL, 0, 0, d * 0.1)
    box(b, w, 0.06, d * 0.8, '#d6dbde', 0, 0.95, d * 0.08)
    box(b, w, 0.28, 0.03, '#c2352b', 0, 0.55, d * 0.46)
    // Sausages on their rollers, under a hood of glass; a tower of cups; the till.
    b.in(-w * 0.28, 1.01, 0, 0, () => {
      box(b, 1, 0.1, 0.5, STEEL_DARK, 0, 0, 0)
      for (let i = 0; i < 5; i++) b.part('tube', b.pick(['#a8483a', '#b8533c']), 0, 0.14, -0.18 + i * 0.09, 0.04, 0.8, 0.04, 0, 0, Math.PI / 2)
      box(b, 1, 0.03, 0.5, STEEL, 0, 0.42, 0)
      for (const s of [-1, 1]) box(b, 0.03, 0.42, 0.5, STEEL, s * 0.48, 0, 0)
    })
    for (let i = 0; i < 4; i++) b.tube(i % 2 ? PAPER : '#c2352b', w * 0.02 + (i % 2) * 0.2, 1.15, -0.1 + Math.floor(i / 2) * 0.2, 0.07, 0.28)
    b.in(w * 0.27, 1.01, 0, 0, () => {
      box(b, 0.7, 0.8, 0.4, '#3c444c', 0, 0, -0.05)
      for (const [i, c] of FACES.entries()) box(b, 0.13, 0.2, 0.04, c, -0.24 + i * 0.16, 0.5, 0.16)
      box(b, 0.64, 0.05, 0.2, STEEL, 0, 0.05, 0.2)
    })
    for (const s of [-1, 1]) box(b, 0.07, 2.2, 0.07, STEEL_DARK, s * (w / 2 - 0.05), 0, -d * 0.4)
    for (let i = 0; i < 5; i++) light(b, w / 5 - 0.12, 0.36, 0.05, ['#f0c987', '#e8a87a', '#f3dfb0'][i % 3], -w / 2 + (w * (i + 0.5)) / 5, 1.85, -d * 0.4, 0.8)
  },
  generator: (b, w, d) => {
    box(b, w * 0.8, 0.1, d * 0.62, BLACK, 0, 0.05, 0)
    box(b, w * 0.5, 0.62, d * 0.44, '#d9a532', -w * 0.1, 0.18, 0)
    box(b, w * 0.24, 0.5, d * 0.4, '#3c444c', w * 0.25, 0.18, 0)
    for (let i = 0; i < 4; i++) box(b, w * 0.2, 0.03, d * 0.42, STEEL_DARK, w * 0.25, 0.26 + i * 0.1, 0)
    b.part('tube', STEEL_DARK, w * 0.24, 0.92, -d * 0.12, 0.05, 0.5, 0.05)
    for (const s of [-1, 1]) {
      b.beam([-w * 0.4, 0.15, s * d * 0.3], [-w * 0.4, 0.92, s * d * 0.3], 0.05, BLACK)
      b.beam([w * 0.4, 0.15, s * d * 0.3], [w * 0.4, 0.92, s * d * 0.3], 0.05, BLACK)
      b.beam([-w * 0.4, 0.92, s * d * 0.3], [w * 0.4, 0.92, s * d * 0.3], 0.05, BLACK)
    }
    light(b, 0.07, 0.07, 0.03, '#66e08a', -w * 0.25, 0.6, d * 0.23, 2)
    // Its cans of petrol, and its lead.
    for (const x of [-0.3, 0.1]) box(b, 0.3, 0.38, 0.16, '#b5342c', x, 0, d * 0.42)
    b.beam([w * 0.3, 0.03, d * 0.2], [w * 0.48, 0.03, d * 0.46], 0.05, ORANGE)
  },
}

// ── The petrol station's shop ──

const STATION: Record<string, Make> = {
  // (A gondola, from either side.)
  shelf: (b, w, d, of) => {
    box(b, w, 0.16, d * 0.94, '#56616b', 0, 0, 0)
    box(b, w, 1.35, 0.06, '#d6dbde', 0, 0.1, 0)
    for (const s of [-1, 1]) box(b, 0.05, 1.45, d * 0.9, '#d6dbde', s * (w / 2 - 0.025), 0, 0)
    for (const y of [0.16, 0.58, 1]) for (const s of [0, Math.PI]) b.in(0, y, 0, s, () => {
      box(b, w - 0.1, 0.035, d * 0.45, '#c3c9cd', 0, 0, d * 0.24)
      box(b, w - 0.1, 0.06, 0.02, '#e2b23a', 0, -0.01, d * 0.47)
      stock(b, of ?? 'food', w - 0.2, 0.035, d * 0.27, 0.7, 0.36)
    })
  },
  coffee: (b, w, d) => {
    box(b, w, 0.9, d * 0.9, '#5a4334', 0, 0, 0)
    box(b, w, 0.06, d * 0.96, '#d6d0c4', 0, 0.9, 0)
    for (const s of [-1, 1]) b.in(s * w * 0.24, 0.96, -d * 0.1, 0, () => {
      box(b, 0.5, 0.62, 0.42, BLACK, 0, 0, 0)
      box(b, 0.42, 0.24, 0.03, STEEL, 0, 0.34, 0.21)
      light(b, 0.16, 0.08, 0.03, '#7fd6c0', 0, 0.42, 0.225, 1.2)
      b.tube('#3a2418', 0, 0.11, 0.24, 0.09, 0.18)
    })
    for (let i = 0; i < 3; i++) b.tube(PAPER, -0.12 + i * 0.12, 1.06 + i * 0.03, d * 0.34, 0.05, 0.2 + i * 0.06)
  },
  ice: (b, w, d) => {
    box(b, w * 0.96, 1.15, d * 0.9, '#e4ebef', 0, 0, 0)
    box(b, w * 0.98, 0.1, d * 0.94, BLUE, 0, 0.85, 0)
    b.part('box', '#c9d6de', 0, 1.24, d * 0.02, w * 0.92, 0.07, d * 0.86, 0.12)
    box(b, 0.4, 0.05, 0.05, STEEL_DARK, 0, 1.12, d * 0.46)
    for (const [x, y] of [[-0.3, 0.5], [0.25, 0.42], [0, 0.6]]) b.part('gem', '#8fd0f0', x, y, d * 0.455, 0.12, 0.14, 0.03)
  },
}

// ── The gun shop, and its range ──

/** A long gun, lying along x, its muzzle toward +x. */
const rifle = (b: Builder, x: number, y: number, z: number, isWooden: boolean) => {
  const c = isWooden ? WOOD : BLACK
  box(b, 0.62, 0.05, 0.045, '#33383d', x + 0.2, y, z)
  box(b, 0.3, 0.035, 0.035, '#4c535b', x + 0.62, y + 0.01, z)
  box(b, 0.3, 0.07, 0.05, c, x + 0.24, y - 0.045, z)
  b.part('box', c, x - 0.25, y - 0.035, z, 0.36, 0.12, 0.05, 0, 0, 0.16)
  b.part('box', c, x - 0.03, y - 0.09, z, 0.06, 0.14, 0.045, 0, 0, -0.3)
  if (!isWooden) box(b, 0.07, 0.19, 0.045, '#3c444c', x + 0.1, y - 0.18, z)
  if (b.rnd() < 0.4) b.part('tube', '#33383d', x + 0.08, y + 0.09, z, 0.035, 0.24, 0.035, 0, 0, Math.PI / 2)
}
const pistol = (b: Builder, x: number, y: number, z: number, ry: number) => b.in(x, y, z, ry, () => {
  const c = b.pick([BLACK, '#33383d', STEEL])
  box(b, 0.26, 0.05, 0.07, c, 0.03, 0, 0)
  b.part('box', b.pick([BLACK, WOOD_DARK]), -0.07, 0.025, 0.08, 0.07, 0.045, 0.14, 0, 0.25)
})
const GUNS: Record<string, Make> = {
  gunwall: (b, w, d, of) => {
    const z = -d / 2 + 0.06
    box(b, w - 0.04, 2.5, 0.1, '#8a6a48', 0, 0, z)
    for (let y = 0.95; y < 2.45; y += 0.3) box(b, w - 0.06, 0.02, 0.11, WOOD_DARK, 0, y, z)
    box(b, w - 0.04, 0.8, d * 0.5, WOOD_DARK, 0, 0, z + d * 0.2)
    box(b, w, 0.05, d * 0.54, WOOD, 0, 0.8, z + d * 0.2)
    // Drawers below, boxes of rounds on them, and the rest hung up.
    row(b, w, 0.7, 1, (x) => (box(b, 0.6, 0.28, 0.03, WOOD, x, 0.42, z + d * 0.46), box(b, 0.6, 0.28, 0.03, WOOD, x, 0.08, z + d * 0.46), box(b, 0.14, 0.03, 0.04, STEEL, x, 0.56, z + d * 0.48)))
    stock(b, 'ammo', w - 0.2, 0.85, z + d * 0.24, 0.6, 0.27)
    const each = w / Math.max(1, Math.floor(w / 1.45))
    for (const [i, y] of [1.25, 1.62, 1.99].entries()) if (of === 'gun') row(b, w, each, 0.85, (x) => rifle(b, x - 0.15, y, z + 0.1, b.rnd() < 0.45 + i * 0.1))
    // (Clubs, axes and long blades, head up.)
    if (of !== 'gun') row(b, w - 0.3, 0.26, 0.9, (x) => {
      const [c, head, isBlade] = b.pick([[WOOD, STEEL, false], ['#d9b23c', '#c2352b', false], [BLACK, STEEL, true], [WOOD, WOOD, false], [WOOD_DARK, STEEL, true]] as const)
      box(b, 0.045, isBlade ? 0.2 : 0.75, 0.045, c, x, 1.2, z + 0.1)
      if (isBlade) box(b, 0.075, 0.6, 0.02, head, x, 1.4, z + 0.1)
      else box(b, head === WOOD ? 0.08 : 0.19, head === WOOD ? 0.36 : 0.14, 0.07, head, x + (head === WOOD ? 0 : 0.03), head === WOOD ? 1.66 : 1.88, z + 0.1)
    })
    row(b, w - 0.3, 0.55, 0.75, (x) => {
      box(b, 0.13, 0.05, 0.04, WOOD_DARK, x - 0.17, 2.25, z + 0.09)
      box(b, 0.32, 0.075, 0.02, STEEL, x + 0.05, 2.24, z + 0.09)
    })
    bars(b, w - 0.06, 1.65, 0, 0.85, d * 0.3, 0.28, '#4c535b')
  },
  showcase: (b, w, d, of) => {
    box(b, w - 0.02, 0.5, d * 0.8, WOOD_DARK, 0, 0, 0)
    box(b, w - 0.08, 0.03, d * 0.76, '#3a5a46', 0, 0.5, 0)
    light(b, w - 0.16, 0.03, 0.03, '#fff2d2', 0, 0.9, -d * 0.36, 1.6)
    for (const s of [-1, 1]) {
      box(b, w, 0.05, 0.04, STEEL, 0, 0.93, s * d * 0.39)
      for (let i = 0; i <= Math.round(w); i++) box(b, 0.035, 0.45, 0.035, STEEL, -w / 2 + 0.03 + ((w - 0.06) * i) / Math.round(w), 0.5, s * d * 0.39)
    }
    for (const s of [-1, 1]) box(b, 0.04, 0.05, d * 0.8, STEEL, s * (w / 2 - 0.02), 0.93, 0)
    // (Its glass is what is not there: seen into from above.)
    for (const z of [-0.17, 0.14]) if (of === 'ammo') stock(b, of, w - 0.2, 0.53, z, 0.85, 0.27)
    else row(b, w - 0.2, 0.42, 0.8, (x) => pistol(b, x, 0.54, z, b.span(-0.3, 0.3)))
  },
  safe: (b, w, d) => {
    box(b, w * 0.9, 1.6, d * 0.84, '#3f4a44', 0, 0.04, -d * 0.04)
    box(b, w * 0.78, 1.44, 0.05, '#4f5c55', 0, 0.12, d * 0.4)
    b.part('tube', STEEL, 0, 1.02, d * 0.45, 0.12, 0.05, 0.12, Math.PI / 2)
    for (let i = 0; i < 3; i++) b.part('box', STEEL, 0, 0.72, d * 0.46, 0.34, 0.035, 0.035, 0, 0, (i * Math.PI) / 3)
    for (const y of [0.35, 1.35]) box(b, 0.06, 0.16, 0.06, STEEL_DARK, -w * 0.4, y, d * 0.41)
  },
  workbench: (b, w, d) => {
    box(b, w, 0.09, d * 0.84, WOOD, 0, 0.84, 0)
    for (const x of [-1, 1]) for (const z of [-1, 1]) box(b, 0.1, 0.84, 0.1, WOOD_DARK, x * (w / 2 - 0.08), 0, z * d * 0.34)
    box(b, w - 0.2, 0.05, d * 0.7, WOOD_DARK, 0, 0.25, 0)
    b.in(-w * 0.12, 0.99, 0.05, 0.1, () => rifle(b, 0, 0.09, 0, true))
    b.in(w * 0.36, 0.93, 0.1, 0, () => (box(b, 0.24, 0.14, 0.2, '#2f5f96', 0, 0, 0), box(b, 0.1, 0.1, 0.26, STEEL, -0.06, 0.12, 0), box(b, 0.1, 0.1, 0.26, STEEL, 0.08, 0.12, 0)))
    for (let i = 0; i < 4; i++) box(b, 0.34, 0.2, 0.3, b.pick(['#4a5a48', '#5b6a55']), -w * 0.36 + i * 0.52, 0.3, 0)
    b.tube('#c2352b', -w * 0.42, 1.06, -0.15, 0.06, 0.26)
    b.beam([w * 0.15, 0.93, -d * 0.3], [w * 0.15, 1.45, -d * 0.3], 0.04, STEEL_DARK)
    b.beam([w * 0.15, 1.45, -d * 0.3], [w * 0.05, 1.5, 0], 0.04, STEEL_DARK)
    light(b, 0.2, 0.06, 0.14, '#fff2d2', w * 0.04, 1.42, 0.03, 1.8)
  },
  target: (b, w, d) => {
    const z = -d * 0.1
    box(b, 0.05, 2.6, 0.05, STEEL_DARK, 0, 0, z - 0.1)
    box(b, w * 0.7, 0.05, 0.05, STEEL_DARK, 0, 2.15, z)
    for (const s of [-1, 1]) box(b, 0.03, 0.14, 0.03, STEEL, s * 0.24, 2.02, z)
    box(b, 0.7, 1.2, 0.025, PAPER, 0, 0.84, z)
    b.part('tube', BLACK, 0, 1.74, z + 0.02, 0.13, 0.02, 0.13, Math.PI / 2)
    box(b, 0.1, 0.1, 0.02, BLACK, 0, 1.55, z + 0.02)
    box(b, 0.48, 0.58, 0.02, BLACK, 0, 0.98, z + 0.02)
    b.part('tube', PAPER, 0, 1.3, z + 0.03, 0.12, 0.02, 0.12, Math.PI / 2)
    b.part('tube', '#c2352b', 0, 1.3, z + 0.04, 0.06, 0.02, 0.06, Math.PI / 2)
    for (let i = 0; i < 7; i++) box(b, 0.035, 0.035, 0.02, '#8a7a5c', b.span(-0.2, 0.2), b.span(1.02, 1.55), z + 0.045)
  },
  booth: (b, w, d) => {
    for (const s of [-1, 1]) {
      box(b, 0.09, 1.95, d * 0.96, '#5b6470', s * (w / 2 - 0.05), 0, 0)
      box(b, 0.11, 0.06, d * 0.98, '#e2b23a', s * (w / 2 - 0.05), 1.95, 0)
    }
    // (The shooter stands before its front, and the shelf is between them and the lane.)
    box(b, w - 0.2, 0.07, d * 0.5, WOOD, 0, 0.98, -d * 0.15)
    box(b, w - 0.2, 0.98, 0.06, '#434b55', 0, 0, -d * 0.3)
    b.box(0.2, 0.11, 0.15, '#c2352b', -w * 0.22, 1.05, -d * 0.12)
    pistol(b, w * 0.05, 1.07, -d * 0.12, 1.3)
    for (const s of [-1, 1]) b.part('ball', '#e2b23a', w * 0.24 + s * 0.09, 1.13, -d * 0.12, 0.06, 0.08, 0.06)
    b.beam([w * 0.24 - 0.09, 1.15, -d * 0.12], [w * 0.24 + 0.09, 1.15, -d * 0.12], 0.03, BLACK)
  },
}

// ── The clothes shop ──

/** Of a place, some of the clothes there are. */
const clothesOf = (...places: Clothing['place'][]) => (Object.keys(CLOTHES) as ClothingKind[]).filter((k) => places.includes(CLOTHES[k].place))
const [TOPS, TROUSERS, SHOES, HATS] = [clothesOf('body'), clothesOf('legs'), clothesOf('feet'), clothesOf('head')]
const CLOTHES_SHOP: Record<string, Make> = {
  // (What hangs on it is seen from its side: sleeve to sleeve.)
  rail: (b, w, d) => {
    for (const s of [-1, 1]) {
      box(b, 0.05, 1.55, 0.05, STEEL_DARK, s * (w / 2 - 0.08), 0, 0)
      box(b, 0.06, 0.05, d * 0.8, STEEL_DARK, s * (w / 2 - 0.08), 0, 0)
    }
    b.part('tube', STEEL, 0, 1.55, 0, 0.03, w - 0.1, 0.03, 0, 0, Math.PI / 2)
    row(b, w - 0.3, 0.17, 0.88, (x) => {
      const isTop = b.rnd() < 0.7
      const { tone, trim } = CLOTHES[b.pick(isTop ? TOPS : TROUSERS)]
      const h = isTop ? 0.72 : 0.95
      box(b, 0.02, 0.1, 0.02, STEEL_DARK, x, 1.46, 0)
      b.box(0.1, h, isTop ? 0.44 : 0.3, tone, x, 1.46 - h, 0)
      if (isTop) for (const s of [-1, 1]) b.part('box', tone, x, 1.2, s * 0.27, 0.09, 0.56, 0.12, -s * 0.16)
      box(b, 0.105, 0.06, isTop ? 0.2 : 0.31, trim, x, 1.41, 0)
    })
    row(b, w - 0.4, 0.8, 0.6, (x) => b.in(x, 0, 0.04, 0, () => CLOTHES_MODELS[b.pick(SHOES)](b), 0.9))
  },
  folded: (b, w, d) => {
    box(b, w * 0.92, 0.08, d * 0.92, WOOD, 0, 0.72, 0)
    box(b, w * 0.6, 0.72, d * 0.6, WOOD_DARK, 0, 0, 0)
    for (const x of [-1, 0, 1]) for (const z of [-1, 1]) for (let i = 0, n = 1 + Math.floor(b.rnd() * 4), c = b.pick(CLOTH); i < n; i++) b.box(0.42, 0.08, 0.36, i % 3 ? c : b.pick(CLOTH), x * w * 0.29, 0.8 + i * 0.085, z * d * 0.22)
    b.in(0, 0.8, 0, 0, () => CLOTHES_MODELS[b.pick(HATS)](b), 0.9)
  },
  shoes: (b, w, d) => {
    box(b, w - 0.04, 2, 0.07, '#e6dfd0', 0, 0, -d / 2 + 0.05)
    for (const s of [-1, 1]) box(b, 0.06, 2, d * 0.7, WOOD, s * (w / 2 - 0.03), 0, -d * 0.12)
    for (const y of [0.1, 0.6, 1.1, 1.6]) {
      box(b, w - 0.1, 0.05, d * 0.66, WOOD, 0, y, -d * 0.12)
      row(b, w - 0.2, 0.42, 0.85, (x) => b.in(x, y + 0.05, -0.08, b.span(-0.2, 0.2), () => CLOTHES_MODELS[b.pick(SHOES)](b), 1.05))
    }
  },
  // (Its curtain is half drawn.)
  fitting: (b, w, d) => {
    const H = 2.15
    for (const s of [-1, 1]) box(b, 0.07, H, d - 0.1, '#e6dfd0', s * (w / 2 - 0.04), 0, -0.03)
    box(b, w, H, 0.07, '#e6dfd0', 0, 0, -d / 2 + 0.05)
    b.part('tube', STEEL, 0, H - 0.08, d / 2 - 0.08, 0.03, w - 0.1, 0.03, 0, 0, Math.PI / 2)
    for (let i = 0; i < 7; i++) b.box(0.15, H - 0.3, 0.08, i % 2 ? '#8f3b46' : '#a3485a', -w / 2 + 0.17 + i * 0.15, 0.16, d / 2 - (i % 2 ? 0.1 : 0.06))
    box(b, w * 0.6, 0.08, 0.36, WOOD, w * 0.12, 0.45, -d / 2 + 0.28)
    box(b, 0.5, 1.4, 0.03, '#b9d6e2', w * 0.2, 0.6, -d / 2 + 0.1)
    box(b, w * 0.86, 0.02, d * 0.8, '#6b7a86', 0, 0, 0)
  },
  mirror: (b, w, d) => {
    const z = -d * 0.25
    b.part('box', WOOD, 0, 0.98, z, w * 0.72, 1.86, 0.06, -0.1)
    b.part('box', '#b9d6e2', 0, 0.98, z + 0.03, w * 0.6, 1.72, 0.05, -0.1)
    b.part('box', '#e2f0f5', 0.06, 1.2, z + 0.052, 0.07, 1, 0.02, -0.1, 0, 0.35)
    for (const s of [-1, 1]) b.beam([s * w * 0.3, 0.02, z + 0.3], [s * w * 0.3, 0.6, z], 0.05, WOOD_DARK)
  },
  mannequin: (b, w) => {
    const top = CLOTHES[b.pick(TOPS)]
    const legs = CLOTHES[b.pick(TROUSERS)]
    const skin = '#e4d9c6'
    b.tube(STEEL_DARK, 0, 0.03, 0, w * 0.36, 0.06)
    for (const s of [-1, 1]) {
      box(b, 0.14, 0.8, 0.17, legs.tone, s * 0.085, 0.08, 0)
      b.beam([s * 0.21, 1.4, 0], [s * 0.3, 0.88, 0.05], 0.1, top.tone)
      b.part('ball', skin, s * 0.31, 0.84, 0.05, 0.055)
    }
    box(b, 0.36, 0.56, 0.21, top.tone, 0, 0.88, 0)
    box(b, 0.04, 0.5, 0.215, top.trim, 0, 0.92, 0)
    box(b, 0.37, 0.05, 0.22, legs.trim, 0, 0.86, 0)
    b.tube(skin, 0, 1.48, 0, 0.05, 0.1)
    b.part('ball', skin, 0, 1.63, 0, 0.11, 0.14, 0.12)
  },
}

/** Each kind's model; one there is none for stands as a plain crate. */
const looksOf = (own: Record<string, Make>) => (b: Builder, f: Fixture, w: number, d: number) => (own[f.kind] ?? SHARED[f.kind] ?? ((c: Builder) => c.box(w * 0.8, 0.8, d * 0.8, CARTON[0], 0, 0, 0)))(b, w, d, shelfIn(f.id))

/** A line painted on the floor, from (x, z), so long. */
const line = (b: Builder, c: string, x: number, z: number, w: number, d: number) => b.part('flat', c, x + w / 2, 0.012, z + d / 2, w, 1, d, 0, 0, 0, 0, 0)
/** Marks set aslant between two lines: keep clear. */
function hatched(b: Builder, x: number, z: number, w: number, d: number) {
  for (const k of [0, d - 0.1]) line(b, '#e2b23a', x, z + k, w, 0.1)
  for (let i = 0; i < w - d * 0.5; i += 0.6) b.part('flat', '#e2b23a', x + d * 0.35 + i, 0.011, z + d / 2, 0.12, 1, d * 1.05, 0, 0.6, 0, 0, 0)
}
/** A board of a shop's colours, with nothing on it, on two chains. */
const board = (b: Builder, c: string, trim: string, x: number, y: number, z: number, w: number) => {
  box(b, w, 0.4, 0.05, c, x, y, z)
  box(b, w, 0.07, 0.06, trim, x, y, z)
}

export const SHOP_LOOKS: Record<'market' | 'station' | 'guns' | 'clothes', RoomLook> = {
  market: {
    floor: '#b3aea4',
    wall: '#c9ced1',
    trim: '#7b858d',
    laid: 2,
    fixture: looksOf(WAREHOUSE),
    more: (b, { w, d }) => {
      // The aisles' edges; before the tyres and the tills; and stripes along the walls' foot, as warehouses have.
      for (const x of [3.6, 11.3, 13.6, 21.3, 23.6, 31.3]) line(b, '#e2b23a', x, 3.5, 0.1, 11)
      hatched(b, 31.8, 9.4, 4.8, 1.2)
      for (const x of [9.2, 13.2, 25.2, 29.2]) if (x < 30) line(b, '#d6dbde', x, 20, 0.08, 3)
      hatched(b, 17, d - 2.6, 4, 0.9)
      // (High on the back wall, over the cold rooms.)
      for (const [x, c] of [[8, '#4c8a4a'], [24, BLUE], [34, '#4c8a4a']] as const) board(b, c, PAPER, x, 3.1, 0.12, 4)
      board(b, '#c2352b', PAPER, w - 2.4, 3.1, 0.12, 0.8)
    },
    lamps: [
      [7, 4.6, 7],
      [18, 4.6, 7],
      [28, 4.6, 7],
      [9, 4.6, 19],
      [19, 4.6, 21],
      [32, 4.6, 20],
    ],
  },
  station: {
    floor: '#d5d0c4',
    wall: '#dfe3e2',
    trim: '#b5342c',
    laid: 0.75,
    fixture: looksOf(STATION),
    more: (b) => {
      box(b, 9, 0.34, 0.05, '#b5342c', 5.5, 2.5, 0.06)
      box(b, 9, 0.08, 0.055, PAPER, 5.5, 2.5, 0.06)
      line(b, '#e2b23a', 8.4, 3, 0.08, 4)
    },
    lamps: [
      [3, 2.7, 2.2],
      [8, 2.7, 2.2],
      [6, 2.7, 6.5],
    ],
  },
  guns: {
    floor: '#8b7a66',
    wall: '#a79c8a',
    trim: '#4d4338',
    laid: 'boards',
    fixture: looksOf(GUNS),
    more: (b) => {
      // The range has a floor of its own, its lanes painted on it, and earth heaped up behind the targets.
      b.part('flat', '#8f8d88', 4.5, 0.008, 4, 9, 1, 8, 0, 0, 0, 0, 0)
      for (const x of [2.95, 5.95]) line(b, PAPER, x, 0.4, 0.1, 7.6)
      for (const z of [2, 4, 6]) for (const x of [0, 3, 6]) line(b, '#d8b23c', x + 1.2, z, 0.6, 0.08)
      line(b, '#c2352b', 0, 7.75, 9, 0.12)
      for (let i = 0; i < 12; i++) b.part('clump', b.pick(['#8a6d49', '#7a5f3e', '#98794f']), 0.4 + i * 0.75, 0.05, 0.2, 0.42, 0.35, 0.2)
      board(b, '#4a5a48', '#e2b23a', 14, 2.65, 0.1, 5)
      box(b, 3, 0.02, 2, '#6d3b34', 14, 0, 8.6)
      box(b, 2.7, 0.022, 1.7, '#8a4b41', 14, 0, 8.6)
    },
    lamps: [
      [4.5, 2.8, 1.6],
      [4.5, 2.8, 6],
      [12.5, 2.7, 3.6],
      [17, 2.7, 4],
      [15, 2.7, 9],
    ],
  },
  clothes: {
    floor: '#c8a67a',
    wall: '#efe9dd',
    trim: '#5b5048',
    laid: 'boards',
    fixture: looksOf(CLOTHES_SHOP),
    more: (b) => {
      box(b, 4.4, 0.02, 4.4, '#7d8f9b', 8, 0, 5)
      box(b, 4, 0.022, 4, '#93a5b0', 8, 0, 5)
      board(b, '#5b5048', '#d9b37a', 8, 2.7, 10.9, 4)
    },
    lamps: [
      [3, 2.9, 3.6],
      [8, 2.9, 5],
      [13, 2.9, 3.6],
      [2.6, 2.9, 8.4],
      [12.5, 2.9, 8.6],
    ],
  },
}
