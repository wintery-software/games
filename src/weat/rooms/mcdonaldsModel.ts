// What stands in the McDonald's of 1451 Coleman Avenue (rooms/sites.ts), as the chain has fitted out its restaurants
// since its "Experience of the Future": dark tile, slats of light wood, black boards over a white counter, screens to
// order at. Each a model of its real size (m), its foot on the floor under its middle and its front to +z.

import type { Builder } from '../model'
import type { RoomLook } from '../roomModel'
import type { Fixture } from '../rooms'
import { laidIn } from './floors'

const STEEL = '#aab2b7'
const STEEL_DARK = '#5c656c'
const DARK = '#26292c'
const WHITE = '#e8e7e2'
const OAK = '#c09a6a'
const OAK_DARK = '#9b7748'
const YELLOW = '#f2b51d'
const RED = '#b9262b'
const AMBER = '#d9772b'
const CHAR = '#3b3e41'
const FOOD = ['#c98a3c', '#a5522d', '#e0b04a', '#7fa24a', '#c8402f']
const SCREEN = '#23303a'

type Make = (b: Builder, w: number, d: number, f: Fixture) => void

/** Fries, a box, a cup: what lies on a table left in haste. */
const meal = (b: Builder, x: number, y: number, z: number) =>
  b.in(x, y, z, b.span(-0.6, 0.6), () => {
    b.box(0.42, 0.015, 0.3, '#6b3b2a', 0, 0, 0, 0, 0)
    if (b.rnd() < 0.8) b.box(0.13, 0.08, 0.13, b.pick(['#d9a441', '#dcd6c6', '#3d7fb5']), -0.1, 0.015, 0.02, 0.2)
    if (b.rnd() < 0.7) (b.box(0.09, 0.09, 0.04, RED, 0.06, 0.015, -0.05, 0.3), b.box(0.08, 0.05, 0.03, '#e8c25a', 0.06, 0.09, -0.05, 0.3))
    if (b.rnd() < 0.7) (b.tube(WHITE, 0.15, 0.1, 0.07, 0.04, 0.17), b.tube(DARK, 0.15, 0.19, 0.07, 0.042, 0.012))
  })
/** The letter on their wall, `h` high, flat and before `z`: two peaks of straight strokes, not the chain's arches. */
const peaks = (b: Builder, x: number, y: number, z: number, h: number, c = AMBER) => {
  const at = [[-0.62, 0], [-0.4, 1], [0, 0.34], [0.4, 1], [0.62, 0]].map(([u, v]): [number, number, number] => [x + u * h, y + v * h, z])
  for (let i = 0; i + 1 < at.length; i++) b.beam(at[i], at[i + 1], h * 0.13, c)
}
/** A steel table with a shelf under it. */
const bench = (b: Builder, w: number, d: number, y = 0.88) => {
  b.box(w - 0.04, 0.05, d - 0.1, STEEL, 0, y, 0, 0, 0)
  b.box(w - 0.14, 0.03, d - 0.25, STEEL_DARK, 0, 0.25, 0, 0, 0)
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.06, y, 0.06, STEEL_DARK, x * (w / 2 - 0.1), 0, z * (d / 2 - 0.14), 0, 0)
}
/** The hood over the fryers and the grill. */
const hood = (b: Builder, w: number, d: number) => {
  b.box(w, 0.4, 0.4, STEEL, 0, 1.95, -d / 2 + 0.22, 0, 0)
  b.box(w, 0.06, 0.44, STEEL_DARK, 0, 1.9, -d / 2 + 0.24, 0, 0)
}
const fryers: Make = (b, w, d) => {
  const n = Math.round(w / 0.75)
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / n) * (i + 0.5)
    b.box(w / n - 0.04, 0.88, d - 0.16, STEEL, x, 0, -0.04, 0, 0.02)
    b.box(w / n - 0.12, 0.5, 0.02, STEEL_DARK, x, 0.1, d / 2 - 0.11, 0, 0)
    b.box(w / n - 0.14, 0.02, d - 0.4, '#6d4a1d', x, 0.88, -0.02, 0, 0)
    b.box(w / n - 0.02, 0.36, 0.1, STEEL, x, 0.88, -d / 2 + 0.12, 0, 0)
    for (const s of [-0.15, 0.15]) {
      const y = b.rnd() < 0.5 ? 0.86 : 1.02
      b.box(0.24, 0.13, 0.34, STEEL_DARK, x + s, y, -0.06, 0, 0)
      if (b.rnd() < 0.6) b.box(0.2, 0.05, 0.3, '#c99a3e', x + s, y + 0.1, -0.06, 0, 0)
      b.beam([x + s, y + 0.12, 0.1], [x + s, y + 0.2, d / 2 + 0.02], 0.03, DARK)
    }
  }
  hood(b, w, d)
}
const grill: Make = (b, w, d) => {
  b.box(w - 0.04, 0.86, d - 0.14, STEEL, 0, 0, -0.03, 0, 0)
  b.box(w - 0.1, 0.04, d - 0.24, '#33302d', 0, 0.86, -0.02, 0, 0)
  for (let i = 0; i < 3; i++) {
    const x = -w / 2 + (w / 3) * (i + 0.5)
    // (Each plate has a lid that comes down on what is under it.)
    b.in(x, 0.92, -d / 2 + 0.22, 0, () => b.part('box', STEEL_DARK, 0, i === 1 ? 0.06 : 0.3, i === 1 ? 0.28 : 0.16, w / 3 - 0.14, 0.09, 0.56, i === 1 ? 0 : -0.9))
    if (i !== 1) for (let k = 0; k < 6; k++) if (b.rnd() < 0.6) b.tube('#4c2b1b', x - 0.2 + (k % 3) * 0.2, 0.915, -0.02 + Math.floor(k / 3) * 0.2, 0.065, 0.025)
    for (const s of [-0.12, 0.12]) b.part('tube', DARK, x + s, 0.72, d / 2 - 0.09, 0.03, 0.04, 0.03, Math.PI / 2)
  }
  hood(b, w, d)
}

const MCDONALDS: Record<string, Make> = {
  kitchen: (b, w, d, f) => (f.x < 10 ? fryers : grill)(b, w, d, f),
  // Machines for shakes and cones, a paper over the levers.
  shakes: (b, w, d) => {
    b.box(w - 0.1, 1.55, d - 0.2, STEEL, 0, 0, -0.05, 0, 0)
    b.box(w - 0.2, 0.32, 0.02, DARK, 0, 1.15, d / 2 - 0.14, 0, 0)
    for (const x of [-0.2, 0, 0.2]) b.box(0.06, 0.16, 0.08, DARK, x, 0.88, d / 2 - 0.12, 0, 0)
    b.box(w - 0.24, 0.03, 0.2, STEEL_DARK, 0, 0.6, d / 2 - 0.12, 0, 0)
    b.part('box', WHITE, 0.02, 1.02, d / 2 - 0.06, 0.3, 0.38, 0.005, 0, 0, 0.12)
    for (const [y, l] of [[1.1, 0.2], [1.02, 0.14], [0.96, 0.18]] as const) b.part('box', DARK, 0.02, y, d / 2 - 0.052, l, 0.02, 0.004, 0, 0, 0.12)
  },
  drinkTower: (b, w, d) => {
    bench(b, w, d)
    b.box(w - 0.4, 0.75, 0.5, STEEL, 0, 0.93, -0.16, 0, 0)
    b.box(w - 0.45, 0.24, 0.02, RED, 0, 1.4, 0.1, 0, 0)
    for (let i = 0; i < 6; i++) b.box(0.07, 0.14, 0.09, DARK, -w / 2 + 0.42 + i * 0.23, 1.2, 0.12, 0, 0)
    for (let i = 0; i < 5; i++) for (let k = 0; k < 2; k++) b.tube(WHITE, -w / 2 + 0.3 + i * 0.12, 1.02 + k * 0.02, 0.32, 0.045, 0.16)
  },
  // The window cars drive up to: a counter, a till, bags stood ready. (The window is on the wall behind.)
  driveCounter: (b, w, d) => {
    b.box(w, 0.9, d - 0.35, CHAR, 0, 0, -0.1, 0, 0)
    b.box(w, 0.05, d - 0.25, STEEL, 0, 0.9, -0.1, 0, 0)
    b.box(0.36, 0.06, 0.32, DARK, -w / 2 + 0.4, 0.95, 0, 0.2, 0)
    b.part('box', SCREEN, -w / 2 + 0.4, 1.16, -0.04, 0.36, 0.26, 0.03, -0.35, 0.2)
    for (const [i, x] of [0.25, 0.55, 0.9].entries()) (b.box(0.22, 0.32, 0.15, i === 1 ? '#b98d58' : WHITE, x, 0.95, -0.1, b.span(-0.2, 0.2)), b.box(0.09, 0.09, 0.005, YELLOW, x, 1.05, -0.02, 0, 0))
    b.box(0.3, 0.12, 0.24, DARK, w / 2 - 0.25, 0.95, -0.1, 0, 0)
  },
  bunRack: (b, w, d) => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.04, 1.75, 0.04, STEEL, x * (w / 2 - 0.15), 0.08, z * (d / 2 - 0.15), 0, 0)
    for (let i = 0; i < 8; i++) {
      const y = 0.2 + i * 0.2
      b.box(w - 0.3, 0.02, d - 0.3, STEEL_DARK, 0, y, 0, 0, 0)
      if (b.rnd() < 0.6) for (let k = 0; k < 9; k++) b.part('ball', '#c48a45', -0.2 + (k % 3) * 0.2, y + 0.05, -0.2 + Math.floor(k / 3) * 0.2, 0.15, 0.08, 0.15)
    }
  },
  // The line where a burger is put together: bins sunk in its top, wrappers, the warm cabinets over it.
  prepLine: (b, w, d) => {
    bench(b, w, d, 0.9)
    for (let i = 0; i < 14; i++) {
      const x = -w / 2 + 0.35 + i * 0.32
      b.box(0.27, 0.03, 0.24, STEEL_DARK, x, 0.94, -0.12, 0, 0)
      if (b.rnd() < 0.75) b.box(0.23, 0.03, 0.2, b.pick(FOOD), x, 0.955, -0.12, 0, 0.1)
    }
    for (const x of [-1.6, 1]) (b.box(1.3, 0.5, 0.42, STEEL, x, 1.32, -0.18, 0, 0), b.box(1.2, 0.09, 0.02, DARK, x, 1.4, 0.04, 0, 0), b.box(1.2, 0.09, 0.02, DARK, x, 1.6, 0.04, 0, 0))
    for (const x of [-2.2, -1, 0.4, 1.6]) b.box(0.04, 0.4, 0.04, STEEL_DARK, x, 0.95, -0.3, 0, 0)
    b.box(1.5, 0.34, 0.5, STEEL, w / 2 - 0.9, 0.95, -0.1, 0, 0)
    for (let i = 0; i < 4; i++) b.box(0.3, 0.02, 0.3, b.pick([WHITE, YELLOW, '#cfd8dc']), w / 2 - 1.45 + i * 0.36, 1.29 + 0.004 * i, -0.08, b.span(-0.2, 0.2))
    for (let i = 0; i < 5; i++) b.box(0.24, 0.01, 0.24, WHITE, -w / 2 + 0.5 + i * 0.8, 0.951, 0.25, b.span(-0.5, 0.5))
  },
  // The counter one is served at: white stone over slats of oak.
  orderCounter: (b, w, d) => {
    b.box(w, 0.98, d - 0.34, CHAR, 0, 0, 0, 0, 0)
    for (let x = -w / 2 + 0.06; x < w / 2; x += 0.12) b.box(0.07, 0.9, 0.04, OAK, x, 0.06, d / 2 - 0.16, 0, 0.05)
    b.box(w, 0.07, d - 0.14, WHITE, 0, 0.98, 0, 0, 0)
    for (const x of [-2.6, 1.4]) (b.box(0.34, 0.06, 0.3, DARK, x, 1.05, -0.1, 0.1, 0), b.part('box', SCREEN, x, 1.27, -0.16, 0.36, 0.26, 0.03, -0.3, 0.1))
    meal(b, -1, 1.05, 0.1)
    meal(b, 0.2, 1.05, 0.12)
    for (let i = 0; i < 3; i++) b.box(0.2, 0.28, 0.14, '#b98d58', 2.4 + i * 0.3, 1.05, 0, b.span(-0.3, 0.3))
  },
  till: (b, w, d) => {
    b.box(w, 0.98, d - 0.34, CHAR, 0, 0, 0, 0, 0)
    for (let x = -w / 2 + 0.06; x < w / 2; x += 0.12) b.box(0.07, 0.9, 0.04, OAK, x, 0.06, d / 2 - 0.16, 0, 0.05)
    b.box(w, 0.07, d - 0.14, WHITE, 0, 0.98, 0, 0, 0)
    b.box(0.44, 0.12, 0.42, DARK, 0, 1.05, -0.05, 0.1, 0)
    b.box(0.4, 0.05, 0.22, STEEL, 0.02, 1.07, 0.22, 0.1, 0)
    b.part('box', SCREEN, 0, 1.36, -0.1, 0.4, 0.3, 0.035, -0.3, 0.1)
  },
  // The boards over it: black, with pictures of the food; a few still lit.
  menuBoards: (b, w) => {
    const n = 5
    for (const x of [-w / 2 + 0.2, w / 2 - 0.2]) b.box(0.05, 0.4, 0.05, DARK, x, 2.62, 0.3, 0, 0)
    b.box(w + 0.1, 0.06, 0.1, DARK, 0, 2.6, 0.3, 0, 0)
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w / n) * (i + 0.5)
      const isLit = i === 1 || i === 2
      b.part('box', DARK, x, 2.28, 0.3, w / n - 0.05, 0.64, 0.06, 0.12, 0, 0, 0, 0)
      const at = (u: number, v: number, pw: number, ph: number, c: string) => b.part('box', c, x + u, 2.28 + v, 0.335 - v * 0.12 + 0.001, pw, ph, 0.01, 0.12, 0, 0, isLit ? 0.8 : 0, 0)
      for (let k = 0; k < 4; k++) {
        const [u, v] = [-0.42 + (k % 2) * 0.34, 0.14 - Math.floor(k / 2) * 0.28]
        at(u, v + 0.05, 0.22, 0.045, '#cf8f45'), at(u, v + 0.012, 0.24, 0.03, k % 2 ? '#6fa03f' : '#e2b23c'), at(u, v - 0.02, 0.22, 0.035, '#6b3520'), at(u, v - 0.055, 0.22, 0.035, '#cf8f45')
      }
      for (let k = 0; k < 6; k++) at(0.38, 0.22 - k * 0.085, 0.36, 0.022, k ? WHITE : YELLOW)
    }
  },

  // ── The store, and the washroom ──
  coldRoom: (b, w, d) => {
    b.box(w - 0.04, 2.2, d - 0.16, STEEL, 0, 0, -0.06, 0, 0)
    for (const s of [-1, 1]) {
      const x = s * (w / 4)
      b.box(w / 2 - 0.26, 1.95, 0.05, '#c3c9cc', x, 0.08, d / 2 - 0.13, 0, 0)
      b.box(0.05, 0.26, 0.08, STEEL_DARK, x - s * (w / 4 - 0.22), 0.95, d / 2 - 0.08, 0, 0)
      for (const y of [0.35, 1.7]) b.box(0.2, 0.06, 0.03, STEEL_DARK, x + s * (w / 4 - 0.26), y, d / 2 - 0.09, 0, 0)
    }
    b.box(0.22, 0.12, 0.02, DARK, 0, 1.75, d / 2 - 0.13, 0, 0)
  },
  shelf: (b, w, d) => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.04, 1.8, 0.04, STEEL, x * (w / 2 - 0.06), 0, z * (d / 2 - 0.14), 0, 0)
    for (const y of [0.15, 0.7, 1.25, 1.75]) {
      b.box(w - 0.08, 0.03, d - 0.24, STEEL, 0, y, 0, 0, 0)
      if (y < 1.7) for (let x = -w / 2 + 0.25; x < w / 2 - 0.1; x += 0.36) if (b.rnd() < 0.7) b.box(0.31, b.span(0.2, 0.42), 0.42, b.pick(['#b08a58', '#b08a58', WHITE, RED]), x, y + 0.03, 0, b.span(-0.06, 0.06))
    }
  },
  cartons: (b, w) => {
    for (let x = -w / 2 + 0.35; x < w / 2 - 0.2; x += 0.62) for (let y = 0, n = 1 + Math.floor(b.rnd() * 3); y < n; y++) (b.box(0.54, 0.38, 0.5, '#b08a58', x, y * 0.39, 0, b.span(-0.12, 0.12)), b.box(0.13, 0.13, 0.01, RED, x, y * 0.39 + 0.12, 0.26, 0, 0))
  },
  stall: (b, w, d) => {
    for (const x of [-1, 1]) b.box(0.04, 1.75, d - 0.1, CHAR, x * (w / 2 - 0.03), 0.2, 0, 0, 0)
    b.box(w - 1, 1.75, 0.04, CHAR, -0.5 + 0.02, 0.2, d / 2 - 0.06, 0, 0)
    b.in(w / 2 - 0.08, 0, d / 2 - 0.08, b.span(-0.2, 0.5), () => b.box(0.86, 1.7, 0.035, OAK_DARK, -0.44, 0.2, 0, 0, 0))
    b.part('ball', WHITE, 0, 0.36, -0.3, 0.38, 0.16, 0.5)
    b.box(0.22, 0.36, 0.34, WHITE, 0, 0, -0.36, 0, 0)
    b.box(0.42, 0.42, 0.18, WHITE, 0, 0.4, -d / 2 + 0.14, 0, 0)
  },
  basins: (b, w, d) => {
    b.box(w - 0.06, 0.08, d - 0.4, WHITE, 0, 0.8, -0.15, 0, 0)
    for (const x of [-0.45, 0.45]) (b.box(0.42, 0.02, 0.3, '#b9bdbd', x, 0.875, -0.12, 0, 0), b.beam([x, 0.88, -0.34], [x, 1.08, -0.2], 0.035, STEEL))
  },

  // ── Where one eats ──
  // Two seats with high backs, a table between.
  booth: (b, w, d) => {
    // (Its table points into the room, its seats to either side.)
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 0.26)
      b.box(0.46, 0.42, d - 0.2, OAK_DARK, x, 0, -0.08, 0, 0)
      b.box(0.46, 0.1, d - 0.2, RED, x, 0.42, -0.08, 0, 0.02)
      b.box(0.12, 0.62, d - 0.2, RED, x + s * 0.18, 0.5, -0.08, 0, 0.02)
      b.box(0.16, 0.05, d - 0.16, OAK, x + s * 0.18, 1.12, -0.08, 0, 0)
    }
    b.box(0.72, 0.05, d - 0.36, OAK, 0, 0.72, -0.14, 0, 0)
    b.box(0.1, 0.72, 0.1, DARK, 0, 0, 0.3, 0, 0)
    if (b.rnd() < 0.7) meal(b, 0, 0.77, b.span(-0.4, 0.3))
    // A lamp hangs low over it.
    b.box(0.015, 0.9, 0.015, DARK, 0, 2.05, 0, 0, 0)
    b.part('cone', YELLOW, 0, 1.98, 0, 0.17, 0.2, 0.17)
  },
  // A long table to stand or sit high at, sockets down its middle.
  highTable: (b, w, d) => {
    b.box(w - 0.3, 0.09, d - 1.1, OAK, 0, 0.98, 0, 0, 0)
    for (const x of [-1, 1]) (b.box(0.1, 0.98, 0.6, DARK, x * (w / 2 - 0.5), 0, 0, 0, 0))
    b.box(w - 1, 0.06, 0.06, DARK, 0, 0.3, 0, 0, 0)
    for (const x of [-0.9, 0.5]) b.box(0.16, 0.05, 0.1, WHITE, x, 1.07, 0, 0, 0)
    meal(b, -0.4, 1.07, 0.2)
    meal(b, 1.2, 1.07, -0.18)
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      if (b.rnd() < 0.15) continue
      b.in(-w / 2 + 0.65 + i * 0.9, 0, s * (d / 2 - 0.3), b.span(-0.4, 0.4), () => {
        b.tube(i % 2 ? YELLOW : CHAR, 0, 0.72, 0, 0.18, 0.07)
        for (let k = 0; k < 4; k++) b.beam([Math.cos(k * 1.57 + 0.78) * 0.1, 0.7, Math.sin(k * 1.57 + 0.78) * 0.1], [Math.cos(k * 1.57 + 0.78) * 0.2, 0, Math.sin(k * 1.57 + 0.78) * 0.2], 0.03, DARK)
      })
    }
  },
  cafeTable: (b, w) => {
    b.box(0.7, 0.05, 0.7, WHITE, 0, 0.72, 0, 0, 0)
    b.box(0.08, 0.72, 0.08, DARK, 0, 0, 0, 0, 0)
    b.box(0.44, 0.03, 0.44, DARK, 0, 0, 0, 0, 0)
    if (b.rnd() < 0.6) meal(b, 0, 0.77, 0)
    for (const s of [-1, 1]) b.in(s * (w / 2 - 0.28) + b.span(-0.05, 0.05), 0, b.span(-0.1, 0.1), s * (Math.PI / 2) + b.span(-0.3, 0.3), () => {
      b.box(0.42, 0.05, 0.42, s > 0 ? YELLOW : OAK, 0, 0.43, 0, 0, 0)
      b.part('box', s > 0 ? YELLOW : OAK, 0, 0.7, 0.2, 0.42, 0.36, 0.04, 0.12)
      for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.03, 0.43, 0.03, DARK, x * 0.17, 0, z * 0.17, 0, 0)
    })
  },
  // The screens one orders at, as high as a person, back to back.
  kiosks: (b, w, d) => {
    const n = 4
    b.box(w - 0.2, 0.1, 0.5, CHAR, 0, 0, 0, 0, 0)
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w / n) * (i + 0.5)
      b.box(0.62, 1.95, 0.16, i % 2 ? WHITE : CHAR, x, 0.06, 0, 0, 0)
      const isLit = i === 2
      for (const s of [-1, 1]) {
        b.part('box', isLit ? '#f0ede2' : SCREEN, x, 1.42, s * 0.085, 0.52, 0.92, 0.012, 0, 0, 0, isLit ? 0.7 : 0, 0)
        if (isLit) (b.part('box', RED, x, 1.8, s * 0.095, 0.5, 0.1, 0.01, 0, 0, 0, 0.6, 0), b.part('box', YELLOW, x, 1.08, s * 0.095, 0.34, 0.1, 0.01, 0, 0, 0, 0.8, 0))
        b.box(0.14, 0.18, 0.09, DARK, x + 0.16, 0.72, s * 0.11, 0, 0)
      }
    }
    b.box(w, 0.05, d * 0.4, OAK, 0, 2.02, 0, 0, 0)
  },
  // Lids, straws and sauces, and the machine one fills a cup at.
  beverages: (b, w, d) => {
    b.box(w, 0.88, d - 0.25, CHAR, 0, 0, -0.08, 0, 0)
    for (let x = -w / 2 + 0.06; x < w / 2; x += 0.12) b.box(0.07, 0.8, 0.03, OAK, x, 0.04, d / 2 - 0.19, 0, 0.05)
    b.box(w + 0.02, 0.05, d - 0.18, WHITE, 0, 0.88, -0.08, 0, 0)
    b.box(1.3, 0.85, 0.52, DARK, -w / 2 + 0.9, 0.93, -0.16, 0, 0)
    b.box(1.2, 0.3, 0.02, RED, -w / 2 + 0.9, 1.42, 0.11, 0, 0)
    for (let i = 0; i < 6; i++) b.box(0.08, 0.12, 0.08, STEEL, -w / 2 + 0.42 + i * 0.19, 1.24, 0.13, 0, 0)
    b.box(1.2, 0.03, 0.2, STEEL, -w / 2 + 0.9, 0.94, 0.18, 0, 0)
    for (let i = 0; i < 4; i++) (b.box(0.22, 0.2, 0.34, OAK_DARK, 0.2 + i * 0.27, 0.93, -0.1, 0, 0), b.box(0.17, 0.05, 0.28, b.pick([WHITE, RED, YELLOW, '#d8c79c']), 0.2 + i * 0.27, 1.11, -0.1, 0, 0))
    for (let i = 0; i < 2; i++) b.tube(i ? RED : YELLOW, 1.4 + i * 0.22, 1.05, -0.1, 0.07, 0.24)
  },
  bins: (b, w, d) => {
    b.box(w - 0.1, 1.15, d - 0.25, OAK_DARK, 0, 0, -0.06, 0, 0)
    b.box(w - 0.06, 0.05, d - 0.2, WHITE, 0, 1.15, -0.06, 0, 0)
    b.box(0.5, 0.22, 0.02, DARK, 0, 0.82, d / 2 - 0.17, 0, 0)
    for (let i = 0; i < 6; i++) b.box(0.44, 0.02, 0.32, '#6b3b2a', 0, 1.2 + i * 0.025, -0.06, b.span(-0.1, 0.1))
  },
  spill: (b, w, d) => {
    for (let i = 0; i < 12; i++) (b.tube(b.pick([WHITE, WHITE, RED]), b.span(-w / 2 + 0.2, w / 2 - 0.2), 0.045, b.span(-d / 2 + 0.1, d / 2 - 0.1), 0.045, 0.16, Math.PI / 2, b.span(0, 3)))
  },
}

/** A great window over a sill, in a dark frame; `boarded`: planks across it, light coming between them. */
const window = (w: number, isBoarded = false) => (b: Builder) => {
  const [y, h] = [0.55, 1.9]
  b.pane(w, h, 0, y, 0.022, isBoarded ? 0.15 : 1)
  for (const s of [-1, 1]) b.box(0.08, h + 0.16, 0.06, CHAR, s * (w / 2 + 0.04), y - 0.08, 0.03, 0, 0)
  for (const at of [y - 0.08, y + h]) b.box(w, 0.08, 0.06, CHAR, 0, at, 0.03, 0, 0)
  if (w > 2) b.box(0.05, h, 0.05, CHAR, 0, y, 0.03, 0, 0)
  if (isBoarded) for (let i = 0; i < 5; i++) b.part('box', b.pick(['#8a6a43', '#7b5d3a']), 0, y + 0.2 + i * 0.37, 0.07, w + 0.2, 0.26, 0.03, 0, 0, b.span(-0.05, 0.05))
}
const slats = (b: Builder, w: number, h = 2.7) => {
  b.box(w, h, 0.02, CHAR, 0, 0.1, 0.01, 0, 0)
  for (let x = -w / 2 + 0.06; x < w / 2; x += 0.13) b.box(0.08, h, 0.03, OAK, x, 0.1, 0.03, 0, 0.05)
}

const TILE = '#84868a'
export const MCDONALDS_LOOK: Omit<RoomLook, 'more'> = {
  floor: TILE,
  wall: '#d4cfc4',
  trim: CHAR,
  cap: OAK,
  laid: laidIn([{ at: [6, 0, 23, 6], c: '#7d4334', by: 0.07, each: 3 }, { at: [23, 0, 28, 6], c: '#7d4334', by: 0.07, each: 3 }, { at: [0, 0, 6, 7], c: '#c9ccca', by: 0.04, each: 3 }], { c: TILE, by: 0.045 }),
  fixture: (b, f, w, d) => MCDONALDS[f.kind]?.(b, w, d, f),
  hung: [
    { side: 'south', at: 5, model: window(2.8) },
    { side: 'south', at: 9.4, model: window(2.8, true) },
    { side: 'south', at: 19, model: window(2.8) },
    { side: 'south', at: 23.4, model: window(2.8) },
    { side: 'west', at: 10.5, model: (b) => (slats(b, 6.8), peaks(b, 0, 1.1, 0.06, 1.3)) },
    { side: 'east', at: 10.5, model: window(4) },
    // The window for the cars, its two leaves slid apart.
    { side: 'north', at: 20.5, model: (b) => {
      b.pane(1.5, 1.05, 0, 1, 0.022)
      for (const s of [-1, 1]) (b.box(0.07, 1.2, 0.07, CHAR, s * 0.79, 0.94, 0.035, 0, 0))
      for (const y of [0.92, 2.05]) b.box(1.65, 0.07, 0.07, CHAR, 0, y, 0.035, 0, 0)
      b.box(0.05, 1.05, 0.06, STEEL, 0.1, 1, 0.04, 0, 0)
    } },
    { side: 'north', at: 14, model: (b) => { for (let y = 0; y < 5; y++) b.box(17, 0.01, 0.006, '#b5b0a5', 0, 1 + y * 0.3, 0.004, 0, 0) } },
  ],
  lamps: [[4, 2.6, 10], [12, 2.6, 9.5], [21, 2.6, 10], [11, 2.6, 2.5], [18.5, 2.6, 2.5], [25, 2.6, 2.5]],
}
/** One of theirs there is a model for. */
export const isMcdonalds = (kind: string) => kind in MCDONALDS
