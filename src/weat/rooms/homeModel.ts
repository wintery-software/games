// How a home looks (home.ts): its furniture, its inner walls, and what lies and hangs in it. Of real sizes, in quiet
// colours; what is thinner than a few centimetres would be lost in the picture, and is drawn a little thicker.

import type { Builder } from '../model'
import type { RoomLook } from '../roomModel'
import type { Fixture } from '../rooms'
import { HOME, INNER_WALL_T } from './home'

const FLOOR = '#a48a6e'
const WALL = '#dcd8cc'
const TRIM = '#efece3'
const OAK = '#b4946a'
const OAK_DARK = '#947350'
const WALNUT = '#76533a'
const WALNUT_DARK = '#5f4029'
const SAGE = '#7f9185'
const SAGE_DARK = '#64756b'
const STONE = '#ded8cb'
const STEEL = '#b9bfc1'
const STEEL_DARK = '#858d91'
const BLACK = '#33363a'
const WHITE = '#f1eee6'
const WHITE_DARK = '#d5d1c6'
const LINEN = '#e8e0cf'
const BLUE = '#64808f'
const BLUE_DARK = '#4d6675'
const RUST = '#9c5f49'
const MUSTARD = '#b8944c'
const GREY = '#8b9091'
const GREY_DARK = '#74797b'
const CARDBOARD = '#b98f5e'
const CARDBOARD_DARK = '#9c7547'
const PLANK = '#b28d61'
const LAMP = '#ffdca8'
const LEAF = ['#54784a', '#648a56', '#47683f'] as const
const BOOKS = ['#8a4f3f', '#c0a15c', '#5c7584', '#e0d8c4', '#6c7f62', '#3f4a55', '#a9704e'] as const

const INNER_WALL_H = 1.15
/** The back of a cell of its own, and of one that a wall takes its share of (from its middle). */
const BACK = -0.49
const WALLED_BACK = -0.5 + INNER_WALL_T + 0.01

/** A box standing on `y`, all of one tone. */
const put = (b: Builder, w: number, h: number, d: number, c: string, x: number, y: number, z: number, turn = 0) => b.box(w, h, d, c, x, y, z, turn, 0)
/** The same, from its back on. */
const from = (b: Builder, back: number, w: number, h: number, d: number, c: string, x: number, y: number) => put(b, w, h, d, c, x, y, back + d / 2)
const legs = (b: Builder, w: number, d: number, h: number, t: number, c: string, x = 0, z = 0) => {
  for (const i of [-1, 1]) for (const j of [-1, 1]) put(b, t, h, t, c, x + i * (w / 2 - t / 2), 0, z + j * (d / 2 - t / 2))
}
/** A pot and what grows in it, `h` high and `r` wide to each side. */
const potted = (b: Builder, x: number, y: number, z: number, h: number, r: number, pot: string, n = 14) => {
  const potH = h * 0.3
  b.part('stump', pot, x, y + potH / 2, z, r * 0.52, potH, r * 0.52, Math.PI, 0, 0, 0, 0)
  b.tube('#4a3b2e', x, y + potH, z, r * 0.4, 0.02)
  for (let i = 0; i < n; i++) {
    const t = i * 2.4
    const up = potH + (h - potH) * (0.3 + 0.7 * ((i + 0.5) / n))
    const out = r * (0.35 + 0.4 * b.rnd()) * (1.15 - 0.5 * (i / n))
    const [px, pz] = [x + Math.sin(t) * out, z + Math.cos(t) * out]
    if (h > 0.6 && i % 2) b.beam([x, y + potH, z], [px, y + up - 0.03, pz], 0.03, '#5e6b43')
    b.part('bit', b.pick(LEAF), px, y + up, pz, r * 0.24, r * 0.09, r * 0.42, 0.55 * b.rnd(), t, 0)
  }
}
/** A cardboard box, taped along its top. */
const carton = (b: Builder, w: number, h: number, d: number, x: number, y: number, z: number, turn = 0) => b.in(x, y, z, turn, () => {
  put(b, w, h, d, CARDBOARD, 0, 0, 0)
  put(b, w + 0.01, 0.012, 0.07, '#d8bd92', 0, h, 0)
  put(b, 0.14, 0.1, 0.012, CARDBOARD_DARK, w * 0.2, h * 0.35, d / 2)
})
/** A large bottle of water, as for a dispenser. */
const jug = (b: Builder, x: number, y: number, z: number) => {
  b.tube('#86aebf', x, y + 0.18, z, 0.14, 0.36)
  b.tube('#729cae', x, y + 0.17, z, 0.147, 0.05)
  b.part('cone', '#86aebf', x, y + 0.41, z, 0.14, 0.1, 0.14)
  b.tube('#e9e6dd', x, y + 0.46, z, 0.045, 0.06)
}
const books = (b: Builder, x0: number, x1: number, y: number, back: number, h: number) => {
  for (let x = x0; x < x1 - 0.05; ) {
    const w = b.span(0.045, 0.08)
    // (Here and there a gap, and one leaning.)
    if (b.rnd() < 0.12) x += 0.1
    else from(b, back, w, h * b.span(0.72, 0.96), b.span(0.17, 0.21), b.pick(BOOKS), Math.min(x1 - w / 2, x + w / 2), y)
    x += w + 0.006
  }
}
const chair = (b: Builder, x: number, z: number, turn: number, c = OAK_DARK) => b.in(x, 0, z, turn, () => {
  legs(b, 0.4, 0.4, 0.44, 0.045, c)
  put(b, 0.43, 0.05, 0.42, c, 0, 0.43, 0)
  for (const i of [-1, 1]) put(b, 0.045, 0.42, 0.045, c, i * 0.185, 0.47, -0.185)
  put(b, 0.41, 0.17, 0.04, c, 0, 0.72, -0.19)
})
/** A cupboard under a worktop, its doors to the front. */
const base = (b: Builder, w: number, doors = 2) => {
  from(b, BACK, w, 0.09, 0.54, '#4e574b', 0, 0)
  from(b, BACK, w, 0.78, 0.58, SAGE_DARK, 0, 0.09)
  for (let i = 0; i < doors; i++) {
    const each = w / doors
    const x = -w / 2 + each * (i + 0.5)
    put(b, each - 0.05, 0.52, 0.025, SAGE, x, 0.12, BACK + 0.59)
    put(b, each - 0.05, 0.15, 0.025, SAGE, x, 0.69, BACK + 0.59)
    put(b, each * 0.4, 0.03, 0.03, STEEL, x, 0.75, BACK + 0.615)
    put(b, 0.03, 0.14, 0.03, STEEL, x + (i % 2 ? -1 : 1) * (each / 2 - 0.09), 0.46, BACK + 0.615)
  }
}
const cushion = (b: Builder, c: string, x: number, y: number, z: number, s: number, lean = -0.3, turn = 0) => b.part('box', c, x, y + s / 2, z, s, s * 0.92, s * 0.32, lean, turn, 0, 0, 0)

type Make = (b: Builder, w: number, d: number) => void
const FIXTURES: Record<string, Make> = {
  // ── The kitchen ──
  cupboard: (b) => {
    // A tall one: its lower half shut, its upper half open, with what there is to eat.
    from(b, BACK, 0.96, 0.08, 0.54, '#4e574b', 0, 0)
    from(b, BACK, 0.96, 0.98, 0.6, SAGE_DARK, 0, 0.08)
    for (const i of [-1, 1]) {
      put(b, 0.44, 0.9, 0.025, SAGE, i * 0.235, 0.12, BACK + 0.61)
      put(b, 0.03, 0.2, 0.03, STEEL, i * 0.06, 0.72, BACK + 0.635)
      from(b, BACK, 0.05, 1.02, 0.56, SAGE, i * 0.455, 1.06)
    }
    from(b, BACK, 0.9, 1, 0.04, '#59654f', 0, 1.06)
    for (const y of [1.06, 1.4, 1.74]) from(b, BACK, 0.88, 0.035, 0.52, OAK, 0, y)
    from(b, BACK, 1, 0.07, 0.62, SAGE, 0, 2.06)
    const TINS = ['#a94f3d', '#c9a24a', '#6f8a63', '#d9d2c0', '#5f7f90'] as const
    for (const y of [1.095, 1.435, 1.775])
      for (let i = 0; i < 5; i++) {
        const x = -0.34 + i * 0.17
        if (b.rnd() < 0.5) b.tube(b.pick(TINS), x, y + 0.075, 0, 0.055, 0.15)
        else put(b, 0.13, b.span(0.18, 0.25), 0.1, b.pick(TINS), x, y, -0.02)
        put(b, 0.12, b.span(0.12, 0.2), 0.1, b.pick(TINS), x, y, -0.22)
      }
  },
  fridge: (b) => {
    from(b, BACK, 0.84, 0.05, 0.6, BLACK, 0, 0)
    from(b, BACK, 0.86, 1.7, 0.62, STEEL_DARK, 0, 0.05)
    // The freezer over it, a gap between the doors.
    put(b, 0.86, 1.1, 0.08, STEEL, 0, 0.07, BACK + 0.67)
    put(b, 0.86, 0.54, 0.08, STEEL, 0, 1.21, BACK + 0.67)
    for (const [y, h] of [[0.7, 0.42], [1.26, 0.3]]) put(b, 0.04, h, 0.05, '#5c6468', -0.34, y, BACK + 0.735)
    const front = BACK + 0.715
    put(b, 0.17, 0.22, 0.015, WHITE, 0.12, 0.82, front)
    put(b, 0.14, 0.12, 0.015, '#d8b65c', -0.1, 0.9, front)
    for (const [x, y, c] of [[0.12, 1.02, RUST], [-0.1, 1.0, BLUE], [0.28, 1.4, '#6f8a63'], [0.12, 1.5, RUST], [0.27, 0.62, MUSTARD]] as const) put(b, 0.055, 0.055, 0.025, c, x, y, front + 0.005)
    // On it, a basket and a loaf's tin.
    put(b, 0.42, 0.18, 0.3, '#a98352', -0.14, 1.75, -0.12)
    put(b, 0.36, 0.04, 0.24, '#e0d8c4', -0.14, 1.91, -0.12)
    b.tube(RUST, 0.25, 1.84, -0.15, 0.1, 0.18)
  },
  counter: (b) => {
    base(b, 1)
    from(b, BACK, 1, 0.05, 0.63, STONE, 0, 0.87)
    // A toaster, a board with bread, jars.
    put(b, 0.28, 0.2, 0.18, STEEL, -0.26, 0.92, -0.3)
    put(b, 0.2, 0.012, 0.09, BLACK, -0.26, 1.12, -0.3)
    put(b, 0.36, 0.03, 0.24, OAK, 0.12, 0.92, -0.05)
    put(b, 0.2, 0.1, 0.11, '#b67c43', 0.1, 0.95, -0.05, 0.2)
    for (const [x, c] of [[0.14, '#d9c9a3'], [0.28, '#a9694a'], [0.41, '#6d7c67']] as const) b.tube(c, x, 1.01, -0.38, 0.06, 0.18), b.tube(OAK_DARK, x, 1.11, -0.38, 0.062, 0.03)
  },
  stove: (b) => {
    from(b, BACK, 0.96, 0.08, 0.54, BLACK, 0, 0)
    from(b, BACK, 0.96, 0.82, 0.6, STEEL_DARK, 0, 0.08)
    put(b, 0.92, 0.5, 0.04, STEEL, 0, 0.2, BACK + 0.62)
    put(b, 0.62, 0.27, 0.02, '#2b2d30', 0, 0.29, BACK + 0.645)
    put(b, 0.76, 0.04, 0.05, WHITE, 0, 0.63, BACK + 0.665)
    put(b, 0.92, 0.12, 0.05, STEEL, 0, 0.76, BACK + 0.62)
    for (let i = 0; i < 5; i++) b.part('box', BLACK, -0.34 + i * 0.17, 0.82, BACK + 0.66, 0.07, 0.07, 0.04, 0, 0, 0, 0, 0)
    from(b, BACK, 0.98, 0.03, 0.62, BLACK, 0, 0.9)
    from(b, BACK, 0.98, 0.16, 0.06, STEEL, 0, 0.92)
    for (const x of [-0.24, 0.24]) for (const z of [-0.32, -0.02]) b.tube('#5b6064', x, 0.94, z, 0.12, 0.02), b.tube(BLACK, x, 0.955, z, 0.06, 0.02)
    // A pan, and a kettle.
    b.tube('#4a4f54', -0.24, 0.985, -0.02, 0.15, 0.06)
    b.tube('#c9a05c', -0.24, 1.012, -0.02, 0.12, 0.02)
    b.beam([-0.24, 1, 0.1], [-0.33, 1.04, 0.34], 0.04, WALNUT_DARK)
    b.part('stump', RUST, 0.24, 1.04, -0.32, 0.13, 0.18, 0.13, 0, 0, 0, 0, 0)
    for (const i of [-1, 1]) b.beam([0.24 + i * 0.09, 1.1, -0.32], [0.24 + i * 0.07, 1.24, -0.32], 0.03, BLACK)
    put(b, 0.18, 0.035, 0.035, BLACK, 0.24, 1.22, -0.32)
  },
  sink: (b) => {
    base(b, 1)
    // The worktop round the basin.
    const [y, h] = [0.87, 0.05]
    from(b, BACK, 1, h, 0.16, STONE, 0, y)
    put(b, 1, h, 0.09, STONE, 0, y, BACK + 0.585)
    for (const i of [-1, 1]) put(b, 0.17, h, 0.38, STONE, i * 0.415, y, BACK + 0.35)
    put(b, 0.66, 0.01, 0.38, '#949c9f', 0, 0.875, BACK + 0.35)
    for (const i of [-1, 1]) put(b, 0.03, 0.055, 0.38, STEEL, i * 0.33, 0.87, BACK + 0.35)
    b.tube(STEEL_DARK, 0, 1.06, BACK + 0.1, 0.025, 0.28)
    b.beam([0, 1.2, BACK + 0.09], [0, 1.2, BACK + 0.32], 0.045, STEEL_DARK)
    b.beam([0, 1.21, BACK + 0.3], [0, 1.12, BACK + 0.3], 0.04, STEEL_DARK)
    b.tube('#7f9a72', 0.24, 1, BACK + 0.09, 0.04, 0.16)
    put(b, 0.12, 0.05, 0.08, MUSTARD, -0.26, 0.92, BACK + 0.09)
    // A cloth over the door's edge.
    put(b, 0.2, 0.34, 0.03, LINEN, -0.24, 0.42, BACK + 0.635)
    put(b, 0.2, 0.05, 0.032, BLUE, -0.24, 0.48, BACK + 0.636)
  },
  water: (b) => {
    // Water, put by.
    const right = 0.32
    for (const [x, z] of [[-0.32, -0.32], [0, -0.32], [0.17, 0.02], [-0.16, 0]]) jug(b, Math.min(right - 0.14, x), 0, z)
    put(b, 0.7, 0.03, 0.34, OAK_DARK, -0.14, 0.5, -0.32)
    for (const x of [-0.3, 0]) jug(b, x, 0.53, -0.32)
  },
  table: (b) => {
    legs(b, 1.36, 0.74, 0.7, 0.07, WALNUT)
    put(b, 1.5, 0.06, 0.86, WALNUT, 0, 0.7, 0)
    for (const x of [-0.36, 0.38]) chair(b, x, 0.66, Math.PI, OAK), chair(b, x, -0.66, 0, OAK)
    // A runner, two plates, a bowl of fruit and a cup.
    put(b, 0.34, 0.012, 0.87, LINEN, 0.02, 0.76, 0)
    for (const [x, z] of [[-0.42, 0.22], [0.44, -0.2]]) b.tube(WHITE, x, 0.775, z, 0.13, 0.025), b.tube(BLUE, x, 0.785, z, 0.075, 0.02)
    b.part('stump', BLUE_DARK, 0.02, 0.82, 0, 0.17, 0.1, 0.17, Math.PI)
    for (const [x, z, c] of [[-0.05, 0.03, '#b5503c'], [0.09, 0.04, '#cf9a45'], [0.02, -0.07, '#8da05a']] as const) b.part('ball', c, x, 0.89, z, 0.07)
    b.tube(RUST, -0.2, 0.82, -0.24, 0.045, 0.1)
    // The paper, open.
    put(b, 0.3, 0.012, 0.24, '#e9e5d8', 0.46, 0.76, 0.22, 0.3)
  },

  // ── The living room ──
  bookcase: (b, w) => {
    const [long, deep, high] = [w - 0.08, 0.34, 1.14]
    from(b, WALLED_BACK, long, high, 0.03, WALNUT_DARK, 0, 0)
    for (const x of [-long / 2 + 0.025, 0, long / 2 - 0.025]) from(b, WALLED_BACK, 0.05, high, deep, WALNUT, x, 0)
    for (const y of [0.03, 0.4, 0.77]) from(b, WALLED_BACK, long, 0.04, deep, WALNUT, 0, y)
    from(b, WALLED_BACK, long + 0.04, 0.05, deep + 0.03, WALNUT, 0, high - 0.02)
    for (const y of [0.07, 0.44, 0.81]) {
      books(b, -long / 2 + 0.07, y < 0.4 ? -0.35 : -0.05, y, WALLED_BACK + 0.06, 0.3)
      books(b, y > 0.7 ? 0.4 : 0.05, long / 2 - 0.07, y, WALLED_BACK + 0.06, 0.3)
    }
    // Among them a basket, a clock and a jar; on it a radio and a plant.
    put(b, 0.28, 0.2, 0.22, '#b08c58', -0.2, 0.07, WALLED_BACK + 0.17)
    b.tube(MUSTARD, 0.2, 0.9, WALLED_BACK + 0.18, 0.07, 0.18)
    const top = high + 0.03
    put(b, 0.34, 0.2, 0.14, RUST, 0.22, top, WALLED_BACK + 0.16)
    put(b, 0.14, 0.12, 0.02, '#3b3030', 0.15, top + 0.04, WALLED_BACK + 0.235)
    put(b, 0.1, 0.06, 0.02, LINEN, 0.3, top + 0.1, WALLED_BACK + 0.235)
    b.beam([0.34, top + 0.18, WALLED_BACK + 0.12], [0.44, top + 0.42, WALLED_BACK + 0.12], 0.025, STEEL)
    potted(b, -0.27, top, WALLED_BACK + 0.17, 0.36, 0.22, WHITE)
  },
  workbench: (b) => {
    // A small one, against the wall inside, and what is under it: a box of tools and a crate of odds and ends.
    const z = WALLED_BACK + 0.32
    legs(b, 0.92, 0.56, 0.84, 0.08, OAK_DARK, 0, z)
    from(b, WALLED_BACK, 0.98, 0.07, 0.66, OAK, 0, 0.84)
    from(b, WALLED_BACK, 0.88, 0.04, 0.54, OAK_DARK, 0, 0.2)
    put(b, 0.4, 0.2, 0.24, RUST, -0.2, 0.24, z + 0.06)
    put(b, 0.41, 0.03, 0.25, '#7d4a38', -0.2, 0.36, z + 0.06)
    put(b, 0.2, 0.035, 0.035, STEEL_DARK, -0.2, 0.47, z + 0.06)
    put(b, 0.34, 0.16, 0.28, PLANK, 0.24, 0.24, z + 0.04)
    for (const [x, c] of [[0.16, STEEL], [0.26, STEEL_DARK], [0.33, MUSTARD]] as const) b.beam([x, 0.36, z + 0.02], [x + 0.05, 0.5, z + 0.08], 0.05, c)
    // Tools on a board behind it: a wrench, two screwdrivers, a saw.
    from(b, WALLED_BACK, 0.92, 0.48, 0.03, PLANK, 0, 0.91)
    const hung = WALLED_BACK + 0.045
    put(b, 0.05, 0.24, 0.025, STEEL_DARK, -0.36, 1.05, hung)
    put(b, 0.1, 0.07, 0.03, STEEL_DARK, -0.36, 1.27, hung)
    for (const [x, c] of [[-0.24, MUSTARD], [-0.15, BLUE]] as const) put(b, 0.05, 0.12, 0.04, c, x, 1.22, hung), put(b, 0.025, 0.14, 0.02, STEEL, x, 1.09, hung)
    put(b, 0.34, 0.09, 0.015, STEEL, 0.14, 1.21, hung)
    put(b, 0.1, 0.13, 0.03, RUST, 0.34, 1.19, hung)
    // On it, a vice, a hammer, and what is being taken apart.
    put(b, 0.2, 0.07, 0.16, BLUE_DARK, 0.3, 0.91, z + 0.18)
    for (const i of [-1, 1]) put(b, 0.05, 0.1, 0.17, BLUE_DARK, 0.3 + i * 0.05, 0.97, z + 0.18)
    b.beam([0.36, 1, z + 0.18], [0.47, 1, z + 0.18], 0.035, STEEL)
    b.beam([-0.34, 0.93, z + 0.2], [-0.08, 0.93, z + 0.1], 0.035, OAK_DARK)
    put(b, 0.07, 0.07, 0.15, STEEL_DARK, -0.07, 0.91, z + 0.1, 0.36)
    put(b, 0.3, 0.012, 0.2, LINEN, -0.18, 0.91, z - 0.14)
    b.tube(STEEL_DARK, -0.25, 0.94, z - 0.14, 0.05, 0.04)
    b.beam([-0.16, 0.94, z - 0.18], [-0.06, 0.94, z - 0.1], 0.035, STEEL)
    b.tube(MUSTARD, 0.12, 0.99, z - 0.2, 0.05, 0.16)
  },
  plant: (b) => potted(b, 0, 0, 0.06, 1.35, 0.44, '#c2b7a2', 22),
  television: (b, w) => {
    const long = w - 0.12
    const z = WALLED_BACK + 0.21
    legs(b, long - 0.1, 0.34, 0.14, 0.05, WALNUT_DARK, 0, z)
    put(b, long, 0.36, 0.4, WALNUT, 0, 0.13, z)
    for (const i of [-1, 1]) put(b, 0.56, 0.27, 0.02, OAK_DARK, i * 0.61, 0.175, z + 0.205)
    put(b, 0.56, 0.25, 0.02, '#35281f', 0, 0.19, z + 0.2)
    put(b, 0.36, 0.08, 0.05, BLACK, 0, 0.2, z + 0.2)
    put(b, 0.5, 0.025, 0.24, BLACK, 0, 0.49, z)
    put(b, 0.1, 0.1, 0.05, BLACK, 0, 0.5, z - 0.04)
    put(b, 1.36, 0.8, 0.06, '#24272a', 0, 0.58, z - 0.04)
    // No one sends any more: what it shows is snow.
    b.part('box', '#6e93a3', 0, 0.98, z - 0.005, 1.26, 0.7, 0.015, 0, 0, 0, 0.35, 0)
    b.part('box', '#a9c4cc', 0, 1.02, z + 0.005, 1.26, 0.06, 0.01, 0, 0, 0, 0.4, 0)
    b.part('box', '#4f7080', 0, 0.76, z + 0.005, 1.26, 0.12, 0.01, 0, 0, 0, 0.3, 0)
    put(b, 0.14, 0.24, 0.16, BLACK, 0.8, 0.49, z)
    potted(b, -0.8, 0.49, z, 0.26, 0.15, RUST, 9)
  },
  sofa: (b, w) => {
    const long = w - 0.06
    legs(b, long - 0.1, 0.8, 0.1, 0.06, WALNUT_DARK, 0, -0.04)
    put(b, long, 0.2, 0.88, GREY_DARK, 0, 0.09, -0.05)
    put(b, long, 0.7, 0.2, GREY, 0, 0.12, -0.39)
    for (const i of [-1, 1]) {
      put(b, 0.18, 0.5, 0.9, GREY, i * (long / 2 - 0.09), 0.1, -0.04)
      put(b, 0.75, 0.17, 0.68, '#989d9d', i * 0.385, 0.29, 0.06)
      b.part('box', '#989d9d', i * 0.385, 0.65, -0.23, 0.74, 0.42, 0.16, -0.18, 0, 0, 0, 0)
    }
    cushion(b, RUST, -0.58, 0.45, -0.02, 0.38, -0.35, 0.3)
    cushion(b, MUSTARD, 0.6, 0.45, -0.04, 0.36, -0.35, -0.25)
    cushion(b, LINEN, 0.36, 0.44, 0.02, 0.32, -0.4, -0.1)
    // A blanket thrown over its arm and seat.
    put(b, 0.34, 0.03, 0.5, BLUE, -0.26, 0.46, 0.17, 0.08)
    put(b, 0.33, 0.3, 0.03, BLUE, -0.28, 0.18, 0.43, 0.08)
    for (const y of [0.22, 0.3]) put(b, 0.335, 0.035, 0.032, LINEN, -0.28, y, 0.431, 0.08)
  },
  coffeeTable: (b) => {
    legs(b, 1.1, 0.5, 0.36, 0.05, WALNUT_DARK)
    put(b, 1.0, 0.03, 0.46, OAK_DARK, 0, 0.15, 0)
    put(b, 1.2, 0.05, 0.6, OAK, 0, 0.36, 0)
    // Books, a cup, candles for when the light fails, and a torch.
    put(b, 0.3, 0.04, 0.22, BLUE_DARK, -0.34, 0.41, 0.04, 0.2)
    put(b, 0.26, 0.04, 0.19, LINEN, -0.34, 0.45, 0.04, -0.1)
    b.tube(WHITE, 0.02, 0.46, 0.14, 0.05, 0.1)
    b.tube(STEEL, 0.36, 0.42, -0.04, 0.15, 0.02)
    for (const [x, z, h] of [[0.3, -0.06, 0.16], [0.42, -0.08, 0.1], [0.37, 0.05, 0.12]]) {
      b.tube(LINEN, x, 0.43 + h / 2, z, 0.035, h)
      b.part('bit', '#ffc873', x, 0.46 + h, z, 0.02, 0.04, 0.02, 0, 0, 0, 1.5, 0)
    }
    put(b, 0.3, 0.12, 0.24, CARDBOARD_DARK, 0.2, 0.18, 0)
  },
  lamp: (b) => {
    // A small table, and a lamp standing behind it.
    b.tube(OAK, 0.05, 0.5, 0.08, 0.25, 0.04)
    for (let i = 0; i < 3; i++) b.beam([0.05, 0.5, 0.08], [0.05 + Math.sin(i * 2.1) * 0.2, 0, 0.08 + Math.cos(i * 2.1) * 0.2], 0.04, OAK_DARK)
    put(b, 0.2, 0.05, 0.15, RUST, 0.02, 0.52, 0.06, 0.4)
    b.tube(WHITE, 0.17, 0.57, 0.12, 0.045, 0.1)
    b.tube(BLACK, 0.24, 0.02, -0.28, 0.15, 0.04)
    b.tube(BLACK, 0.24, 0.72, -0.28, 0.02, 1.4)
    b.part('stump', LAMP, 0.24, 1.5, -0.28, 0.2, 0.28, 0.2, 0, 0, 0, 1.2, 0)
  },
  boxes: (b) => {
    // What they could carry home: boxes, tins, and boards left over from the window.
    carton(b, 0.52, 0.4, 0.44, 0.16, 0, -0.2)
    carton(b, 0.42, 0.32, 0.36, 0.14, 0.41, -0.2, 0.22)
    carton(b, 0.4, 0.34, 0.4, -0.24, 0, 0.14, -0.12)
    b.tube('#a94f3d', -0.3, 0.42, 0.18, 0.06, 0.14)
    b.tube('#d9d2c0', -0.16, 0.42, 0.1, 0.06, 0.14)
    for (const [i, x] of [-0.4, -0.3].entries()) b.beam([x, 0, -0.18 + i * 0.05], [x + 0.03, 1.15 - i * 0.2, -0.43], 0.09, i ? PLANK : '#9f7c52')
  },
  armchair: (b) => {
    legs(b, 0.7, 0.68, 0.14, 0.06, WALNUT_DARK, 0, -0.04)
    put(b, 0.84, 0.2, 0.8, '#854f3d', 0, 0.12, -0.05)
    b.part('box', RUST, 0, 0.6, -0.36, 0.8, 0.72, 0.17, -0.12, 0, 0, 0, 0)
    for (const i of [-1, 1]) put(b, 0.15, 0.44, 0.76, RUST, i * 0.36, 0.14, -0.03)
    put(b, 0.56, 0.15, 0.62, '#ab6c53', 0, 0.31, 0.03)
    cushion(b, LINEN, 0.04, 0.45, -0.13, 0.36, -0.3, 0.12)
  },
  bench: (b) => {
    // For shoes, by the way out; on it the bag that is always packed.
    const z = WALLED_BACK + 0.2
    for (const x of [-0.42, 0.42]) put(b, 0.05, 0.42, 0.36, OAK_DARK, x, 0, z)
    put(b, 0.88, 0.03, 0.34, OAK_DARK, 0, 0.12, z)
    put(b, 0.92, 0.05, 0.38, OAK, 0, 0.42, z)
    for (const [x, c] of [[-0.28, '#8d6a48'], [-0.05, WHITE], [0.2, BLACK]] as const) for (const i of [0, 0.11]) put(b, 0.09, 0.09, 0.26, c, x + i, 0.15, z + 0.03)
    put(b, 0.36, 0.42, 0.22, '#6f7a55', -0.16, 0.47, z - 0.03)
    put(b, 0.28, 0.2, 0.09, '#5b6546', -0.16, 0.5, z + 0.12)
    put(b, 0.38, 0.07, 0.24, '#5b6546', -0.16, 0.86, z - 0.03)
    b.tube('#a9704e', -0.16, 0.98, z - 0.03, 0.07, 0.36, 0, Math.PI / 2)
    // A bat, close at hand.
    b.beam([0.36, 0.02, z + 0.3], [0.4, 0.4, z + 0.21], 0.025, OAK, 0, 'tube')
    b.beam([0.4, 0.4, z + 0.21], [0.43, 0.88, z + 0.08], 0.042, '#c9a16a', 0, 'tube')
  },

  // ── The bedroom ──
  nightstand: (b) => {
    const z = -0.24
    legs(b, 0.44, 0.38, 0.16, 0.045, WALNUT_DARK, -0.2, z)
    put(b, 0.5, 0.38, 0.42, WALNUT, -0.2, 0.14, z)
    for (const y of [0.17, 0.35]) put(b, 0.44, 0.14, 0.02, OAK_DARK, -0.2, y, z + 0.215), put(b, 0.1, 0.03, 0.03, STEEL, -0.2, y + 0.06, z + 0.23)
    b.tube(BLUE_DARK, -0.16, 0.62, z - 0.04, 0.07, 0.2)
    b.part('stump', LAMP, -0.16, 0.84, z - 0.04, 0.17, 0.24, 0.17, 0, 0, 0, 1.2, 0)
    put(b, 0.17, 0.04, 0.12, RUST, -0.32, 0.52, z + 0.1, 0.3)
  },
  bed: (b) => {
    put(b, 1.72, 0.2, 1.96, WALNUT, 0, 0.1, 0)
    for (const i of [-1, 1]) for (const z of [-0.9, 0.9]) put(b, 0.08, 0.1, 0.08, WALNUT_DARK, i * 0.76, 0, z)
    put(b, 1.8, 1.05, 0.08, WALNUT, 0, 0, -0.95)
    put(b, 1.66, 0.4, 0.03, WALNUT_DARK, 0, 0.58, -0.9)
    put(b, 1.6, 0.24, 1.82, WHITE, 0, 0.3, 0.02)
    // The duvet, down both sides and turned back at one corner; a blanket at the foot.
    put(b, 1.76, 0.09, 1.23, '#c9cfc4', 0, 0.52, 0.355)
    for (const i of [-1, 1]) put(b, 0.05, 0.3, 1.2, '#bcc3b7', i * 0.85, 0.26, 0.34)
    put(b, 1.72, 0.3, 0.05, '#bcc3b7', 0, 0.27, 0.93)
    put(b, 1.72, 0.1, 0.24, LINEN, 0, 0.53, -0.28)
    put(b, 1.81, 0.03, 0.42, BLUE, 0, 0.61, 0.58)
    for (const i of [-1, 1]) put(b, 0.03, 0.3, 0.42, BLUE, i * 0.885, 0.32, 0.58)
    for (const z of [0.42, 0.74]) put(b, 1.82, 0.033, 0.045, LINEN, 0, 0.61, z)
    for (const i of [-1, 1]) {
      b.part('box', WHITE, i * 0.4, 0.68, -0.72, 0.68, 0.15, 0.4, 0.5, i * 0.05, 0, 0, 0)
      b.part('box', i < 0 ? '#c9cfc4' : LINEN, i * 0.38, 0.66, -0.52, 0.58, 0.14, 0.34, 0.42, i * -0.08, 0, 0, 0)
    }
    cushion(b, RUST, 0.04, 0.6, -0.38, 0.3, -0.7, 0.15)
  },
  chair: (b) => {
    // A chair, a coat over its back.
    chair(b, 0, -0.2, -0.25, OAK)
    b.in(0, 0, -0.2, -0.25, () => {
      put(b, 0.44, 0.3, 0.07, '#7a8a78', 0, 0.62, -0.2)
    })
    for (const x of [-0.12, 0.04]) put(b, 0.1, 0.08, 0.26, '#8d6a48', x, 0, 0.24, 0.12)
  },
  wardrobe: (b) => {
    from(b, BACK, 0.9, 0.08, 0.56, WALNUT_DARK, 0, 0)
    from(b, BACK, 0.94, 1.88, 0.6, WALNUT, 0, 0.08)
    from(b, BACK, 0.98, 0.05, 0.65, WALNUT_DARK, 0, 1.96)
    // Two doors, one with a mirror, and a drawer under them.
    for (const i of [-1, 1]) {
      put(b, 0.42, 1.44, 0.03, OAK_DARK, i * 0.225, 0.46, BACK + 0.615)
      put(b, 0.035, 0.22, 0.035, STEEL, i * 0.05, 1.06, BACK + 0.645)
    }
    put(b, 0.27, 1.26, 0.015, '#a3b4b8', 0.25, 0.55, BACK + 0.635)
    put(b, 0.87, 0.27, 0.03, OAK_DARK, 0, 0.14, BACK + 0.615)
    put(b, 0.3, 0.035, 0.035, STEEL, 0, 0.27, BACK + 0.645)
    put(b, 0.6, 0.2, 0.4, BLUE_DARK, -0.12, 2.01, -0.18)
    for (const x of [-0.3, 0.06]) put(b, 0.05, 0.205, 0.41, OAK_DARK, x, 2.01, -0.18)
    carton(b, 0.36, 0.18, 0.3, -0.08, 2.21, -0.18, 0.12)
  },
  dresser: (b, w) => {
    const long = w - 0.3
    const [x, deep] = [-0.06, 0.46]
    legs(b, long - 0.08, deep - 0.06, 0.12, 0.06, WALNUT_DARK, x, BACK + deep / 2)
    from(b, BACK, long, 0.66, deep, OAK_DARK, x, 0.12)
    from(b, BACK, long + 0.05, 0.05, deep + 0.03, OAK, x, 0.78)
    for (let i = 0; i < 3; i++)
      for (let k = 0; k < 3; k++) {
        const at = x - long / 2 + (long / 3) * (i + 0.5)
        put(b, long / 3 - 0.05, 0.175, 0.025, OAK, at, 0.155 + k * 0.21, BACK + deep + 0.01)
        put(b, 0.16, 0.035, 0.03, BLACK, at, 0.225 + k * 0.21, BACK + deep + 0.03)
      }
    // A picture in its frame, bottles, folded shirts, and a first-aid kit.
    b.part('box', OAK_DARK, 0.55, 0.98, BACK + 0.12, 0.3, 0.34, 0.03, -0.2, 0, 0, 0, 0)
    b.part('box', '#a7b9b4', 0.55, 0.985, BACK + 0.137, 0.23, 0.26, 0.02, -0.2, 0, 0, 0, 0)
    put(b, 0.36, 0.2, 0.24, '#b5443a', -0.02, 0.83, BACK + 0.22)
    put(b, 0.14, 0.05, 0.02, WHITE, -0.02, 0.91, BACK + 0.345)
    put(b, 0.05, 0.14, 0.02, WHITE, -0.02, 0.865, BACK + 0.345)
    for (const [y, c] of [[0.83, BLUE], [0.89, LINEN], [0.95, SAGE]] as const) put(b, 0.32, 0.055, 0.28, c, -0.55, y, BACK + 0.23)
    b.tube('#c79a6a', 0.28, 0.9, BACK + 0.2, 0.04, 0.14)
  },

  // ── The bathroom ──
  hamper: (b) => {
    b.part('stump', '#b8935f', 0, 0.27, 0.02, 0.27, 0.54, 0.27, Math.PI, 0, 0, 0, 0)
    for (const y of [0.16, 0.34]) b.tube('#a07b4a', 0, y, 0.02, 0.215 + y * 0.12, 0.04)
    b.tube('#a07b4a', 0, 0.54, 0.02, 0.28, 0.05)
    put(b, 0.28, 0.1, 0.24, WHITE, -0.02, 0.55, 0.02, 0.3)
    put(b, 0.16, 0.3, 0.05, BLUE, 0.1, 0.34, 0.26, 0.35)
    put(b, 0.18, 0.08, 0.2, BLUE, 0.07, 0.57, 0.14, 0.35)
  },
  basin: (b) => {
    const deep = 0.52
    from(b, WALLED_BACK, 0.86, 0.08, deep - 0.08, BLACK, 0, 0)
    from(b, WALLED_BACK, 0.92, 0.72, deep, SAGE_DARK, 0, 0.08)
    for (const i of [-1, 1]) put(b, 0.41, 0.62, 0.025, SAGE, i * 0.225, 0.12, WALLED_BACK + deep + 0.01), put(b, 0.03, 0.14, 0.03, STEEL, i * 0.07, 0.5, WALLED_BACK + deep + 0.03)
    from(b, WALLED_BACK, 0.98, 0.05, deep + 0.04, WHITE, 0, 0.8)
    const z = WALLED_BACK + 0.3
    b.part('tube', WHITE, 0, 0.88, z, 0.25, 0.08, 0.19, 0, 0, 0, 0, 0)
    b.part('tube', '#b9c6c8', 0, 0.915, z, 0.2, 0.02, 0.145, 0, 0, 0, 0, 0)
    b.tube(STEEL_DARK, 0, 0.96, WALLED_BACK + 0.07, 0.024, 0.22)
    b.beam([0, 1.06, WALLED_BACK + 0.06], [0, 1.04, WALLED_BACK + 0.22], 0.04, STEEL_DARK)
    b.tube(BLUE, 0.38, 0.92, z, 0.045, 0.14)
    b.beam([0.38, 0.96, z], [0.41, 1.1, z], 0.025, RUST)
    b.tube('#c9a56c', -0.38, 0.91, z + 0.05, 0.04, 0.12)
  },
  toilet: (b) => {
    from(b, WALLED_BACK, 0.46, 0.38, 0.2, WHITE, 0, 0.4)
    from(b, WALLED_BACK - 0.005, 0.5, 0.05, 0.23, WHITE, 0, 0.78)
    put(b, 0.09, 0.03, 0.03, STEEL_DARK, -0.12, 0.69, WALLED_BACK + 0.21)
    const z = WALLED_BACK + 0.44
    put(b, 0.24, 0.36, 0.4, WHITE_DARK, 0, 0, z - 0.1)
    b.part('stump', WHITE, 0, 0.26, z, 0.2, 0.28, 0.27, Math.PI, 0, 0, 0, 0)
    b.part('tube', WHITE, 0, 0.42, z, 0.21, 0.05, 0.28, 0, 0, 0, 0, 0)
    b.part('tube', WHITE_DARK, 0, 0.452, z, 0.2, 0.02, 0.265, 0, 0, 0, 0, 0)
    b.part('tube', WHITE, 0, 0.465, z, 0.175, 0.02, 0.235, 0, 0, 0, 0, 0)
    b.tube(WHITE, 0.14, 0.88, WALLED_BACK + 0.11, 0.06, 0.1)
  },
  towels: (b) => {
    // Shelves, with more paper than anyone needs.
    const deep = 0.36
    for (const i of [-1, 1]) for (const z of [0.02, deep - 0.02]) put(b, 0.045, 1.3, 0.045, OAK_DARK, i * 0.38, 0, WALLED_BACK + z)
    for (const y of [0.14, 0.5, 0.86, 1.24]) from(b, WALLED_BACK, 0.8, 0.04, deep, OAK, 0, y)
    for (let i = 0; i < 4; i++) b.tube(WHITE, -0.27 + i * 0.15, 0.25, WALLED_BACK + 0.2, 0.065, 0.12)
    put(b, 0.44, 0.12, 0.26, '#b9c9cc', -0.04, 0.31, WALLED_BACK + 0.19)
    for (const [x, c, n] of [[-0.19, BLUE, 3], [0.19, LINEN, 4]] as const) for (let i = 0; i < n; i++) put(b, 0.33, 0.06, 0.28, i % 2 ? c : c === BLUE ? BLUE_DARK : WHITE, x, 0.54 + i * 0.065, WALLED_BACK + 0.19)
    put(b, 0.3, 0.18, 0.24, '#b08c58', -0.2, 0.9, WALLED_BACK + 0.18)
    for (const [x, c] of [[0.08, SAGE], [0.2, RUST], [0.31, WHITE]] as const) b.tube(c, x, 0.99, WALLED_BACK + 0.2, 0.045, 0.18)
    potted(b, 0.1, 1.28, WALLED_BACK + 0.18, 0.3, 0.2, WHITE, 10)
  },
  shower: (b, w) => {
    // A bath with a shower over it. (Its curtain and its water: bathModel.ts.)
    const [long, deep] = [w - 0.06, 0.8]
    const z = BACK + deep / 2
    const rim = 0.56
    put(b, long, rim, 0.09, WHITE, 0, 0, z + deep / 2 - 0.045)
    put(b, long, rim, 0.09, WHITE, 0, 0, z - deep / 2 + 0.045)
    for (const i of [-1, 1]) put(b, 0.12, rim, deep, WHITE, i * (long / 2 - 0.06), 0, z)
    put(b, long - 0.2, 0.2, deep - 0.16, '#cfd8d8', 0, 0, z)
    b.tube(STEEL_DARK, long / 2 - 0.35, 0.205, z, 0.05, 0.012)
    const [pipe, back] = [long / 2 - 0.05, BACK + 0.12]
    put(b, 0.045, 1.5, 0.045, STEEL, pipe, rim, z)
    b.beam([pipe, 2.04, z], [pipe - 0.24, 2.0, z], 0.045, STEEL)
    b.tube(STEEL, pipe - 0.26, 1.97, z, 0.11, 0.035)
    put(b, 0.07, 0.07, 0.22, STEEL_DARK, pipe - 0.03, 0.86, z)
    b.beam([pipe, 0.72, z], [pipe - 0.16, 0.7, z], 0.05, STEEL)
    // The rail, all round.
    for (const x of [-long / 2 + 0.03, pipe]) b.beam([x, 1.9, back], [x, 1.9, z + 0.36], 0.035, STEEL)
    b.beam([-long / 2 + 0.03, 1.9, z + 0.36], [pipe, 1.9, z + 0.36], 0.035, STEEL)
    put(b, 0.04, 1.36, 0.04, STEEL, -long / 2 + 0.03, rim, z + 0.36)
    for (const [x, c] of [[0.34, RUST], [0.46, SAGE_DARK]] as const) b.tube(c, x, rim + 0.09, back - 0.06, 0.04, 0.18)
  },
}

// ── What hangs on the outer walls ──

/** So much of the light comes in between the boards. */
const BOARDED_OPEN = 0.15
/** A window `w` wide, its curtains drawn aside; or boarded up from inside. */
const glazed = (w: number, h: number, y: number, curtain: string | null, isBoarded = false) => (b: Builder) => {
  b.pane(w, h, 0, y, 0.022, isBoarded ? BOARDED_OPEN : 1)
  for (const i of [-1, 1]) put(b, 0.07, h + 0.14, 0.05, TRIM, i * (w / 2 + 0.035), y - 0.07, 0.025)
  put(b, w, 0.07, 0.05, TRIM, 0, y + h, 0.025)
  put(b, 0.05, h, 0.04, TRIM, 0, y, 0.025)
  put(b, w, 0.045, 0.04, TRIM, 0, y + h * 0.5, 0.025)
  put(b, w + 0.24, 0.05, 0.13, TRIM, 0, y - 0.07, 0.065)
  if (isBoarded) for (const [i, at] of [0.12, 0.36, 0.6, 0.85].entries()) {
    b.part('box', i % 2 ? PLANK : '#9f7c52', (i - 1.5) * 0.03, y + h * at, 0.075, w + 0.3, 0.19, 0.04, 0, 0, [0.05, -0.07, 0.03, -0.04][i])
    for (const s of [-1, 1]) put(b, 0.04, 0.04, 0.02, '#4b4f52', s * (w / 2 + 0.05), y + h * at - 0.02 + s * [0.05, -0.07, 0.03, -0.04][i] * (w / 2), 0.1)
  }
  if (!curtain) return
  b.beam([-w / 2 - 0.36, y + h + 0.16, 0.1], [w / 2 + 0.36, y + h + 0.16, 0.1], 0.035, WALNUT_DARK)
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put(b, 0.1, h + 0.42, i % 2 ? 0.05 : 0.08, curtain, s * (w / 2 + 0.31 - i * 0.09), y - 0.26, 0.09 + (i % 2) * 0.02)
}
const framed = (w: number, h: number, y: number, frame: string, ground: string, marks: readonly (readonly [x: number, y: number, w: number, h: number, c: string])[]) => (b: Builder) => {
  put(b, w, h, 0.035, frame, 0, y, 0.018)
  put(b, w - 0.08, h - 0.08, 0.012, ground, 0, y + 0.04, 0.038)
  for (const [px, py, pw, ph, c] of marks) put(b, pw * w, ph * h, 0.01, c, px * w, y + py * h, 0.046)
}
/** Cupboards on the wall, over a worktop. */
const wallCupboard = (w: number, y: number, h: number) => (b: Builder) => {
  put(b, w, h, 0.32, SAGE_DARK, 0, y, 0.16)
  const n = Math.round(w / 0.48)
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / n) * (i + 0.5)
    put(b, w / n - 0.05, h - 0.06, 0.025, SAGE, x, y + 0.03, 0.33)
    put(b, 0.03, 0.12, 0.03, STEEL, x + (i % 2 ? -1 : 1) * (w / n / 2 - 0.08), y + 0.08, 0.35)
  }
}
const HUNG: NonNullable<RoomLook['hung']> = [
  // The kitchen: tiles behind the worktop, cupboards, a hood over the stove, a window over the sink.
  { side: 'north', at: 3.5, model: (b) => put(b, 3, 0.56, 0.015, '#d9dccf', 0, 0.92, 0.008) },
  { side: 'north', at: 2.5, of: 'counter', model: wallCupboard(0.96, 1.48, 0.72) },
  {
    side: 'north',
    at: 3.5,
    model: (b) => {
      put(b, 0.94, 0.12, 0.46, STEEL, 0, 1.56, 0.23)
      b.part('stump', STEEL_DARK, 0, 1.76, 0.19, 0.32, 0.18, 0.2, 0, 0, 0, 0, 0)
      put(b, 0.3, 0.84, 0.26, STEEL, 0, 1.84, 0.14)
    },
  },
  { side: 'north', at: 4.55, model: glazed(0.8, 0.9, 1.26, null) },
  // The bedroom's window, and pictures over the bed.
  { side: 'north', at: 7.45, model: framed(0.6, 0.76, 1.35, OAK, '#e9e2cf', [[0, 0.22, 0.62, 0.2, '#8a9d84'], [0.08, 0.42, 0.44, 0.14, BLUE], [-0.14, 0.62, 0.2, 0.15, RUST]]) },
  { side: 'north', at: 8.35, model: framed(0.6, 0.76, 1.35, OAK, '#e9e2cf', [[-0.05, 0.2, 0.12, 0.55, '#6c7f62'], [0.1, 0.35, 0.34, 0.2, '#8fa285'], [-0.18, 0.5, 0.26, 0.16, '#8fa285']]) },
  { side: 'east', at: 3.2, model: glazed(1.3, 1.2, 0.95, '#9aa39a', true) },
  // The living room: a boarded window over the sofa, a picture, the map of what has been searched.
  { side: 'west', at: 6, model: glazed(1.5, 1.2, 1.05, '#8d5a48', true) },
  { side: 'west', at: 3.4, model: framed(1.1, 0.8, 1.25, WALNUT, '#dcd6c2', [[0, 0.12, 0.84, 0.2, '#8fa285'], [-0.12, 0.32, 0.6, 0.16, '#7d95a0'], [0.2, 0.6, 0.13, 0.17, MUSTARD]]) },
  { side: 'west', at: 1.8, model: framed(0.44, 0.58, 1.4, OAK, '#e9e2cf', [[0, 0.25, 0.4, 0.4, RUST]]) },
  { side: 'south', at: 1.2, model: glazed(1.3, 1.2, 0.95, '#9aa39a') },
  {
    side: 'south',
    at: 5,
    model: (b) => {
      // Hooks, with coats.
      put(b, 0.9, 0.1, 0.04, WALNUT, 0, 1.66, 0.02)
      for (const [x, w, h, c] of [[-0.3, 0.34, 0.86, '#6b7558'], [0.05, 0.3, 0.74, BLUE_DARK], [0.32, 0.2, 0.5, MUSTARD]] as const) {
        put(b, 0.04, 0.07, 0.1, STEEL_DARK, x, 1.68, 0.06)
        put(b, w, h, 0.13, c, x, 1.68 - h, 0.09)
        put(b, w * 0.6, 0.1, 0.15, c, x, 1.64, 0.09)
      }
    },
  },
  // The bathroom: tiled as high as the low walls; a small window, and a towel on its rail.
  { side: 'south', at: 8, model: (b) => (put(b, 4, 1.15, 0.02, '#cdd6cd', 0, 0.1, 0.02), put(b, 4, 0.05, 0.035, SAGE, 0, 1.22, 0.018)) },
  { side: 'east', at: 7.58, model: (b) => (put(b, 2.84, 1.95, 0.012, '#cdd6cd', 0, 0.1, 0.008), put(b, 2.84, 0.05, 0.025, SAGE, 0, 2.02, 0.013)) },
  { side: 'south', at: 8.2, model: glazed(0.6, 0.5, 1.6, null) },
  {
    side: 'south',
    at: 7,
    model: (b) => {
      b.beam([-0.32, 1.12, 0.1], [0.32, 1.12, 0.1], 0.035, STEEL)
      put(b, 0.42, 0.62, 0.05, LINEN, 0, 0.52, 0.1)
      put(b, 0.425, 0.06, 0.055, RUST, 0, 0.6, 0.1)
    },
  },
]

// ── What is of the flat itself ──

const DOORWAYS_Z = [3, 7]
/** Tiles lie this far over the edge of the floor, on which they stand up: none of it shows under them (m). */
const OVER = 0.02
/** Tiles, from one corner to another, so large, in two tones by turns. */
const tiled = (b: Builder, x0: number, z0: number, x1: number, z1: number, each: number, tones: readonly [string, string]) => {
  for (let i = 0; x0 + i * each < x1 - 0.01; i++)
    for (let k = 0; z0 + k * each < z1 - 0.01; k++) {
      const [x, z] = [x0 + i * each, z0 + k * each]
      const [w, d] = [Math.min(each, x1 - x), Math.min(each, z1 - z)]
      b.part('flat', tones[(i + k) % 2], x + w / 2, 0.01, z + d / 2, w, 1, d, 0, 0, 0, 0, 0.02)
    }
}
/** A rug: a border, a ground, and stripes across it. */
const rug = (b: Builder, x: number, z: number, w: number, d: number, edge: string, ground: string, stripe: string) => {
  put(b, w, 0.02, d, edge, x, 0, z)
  put(b, w - 0.18, 0.026, d - 0.18, ground, x, 0, z)
  for (const i of [-1, 1]) put(b, w - 0.34, 0.03, 0.06, stripe, x, 0, z + i * (d / 2 - 0.26)), put(b, 0.06, 0.03, d - 0.34, stripe, x + i * (w / 2 - 0.26), 0, z)
}

const more = (b: Builder) => {
  tiled(b, -OVER, -OVER, 6 - INNER_WALL_T, 2, 0.5, ['#cbc1ae', '#bfb49f'])
  put(b, 6 - INNER_WALL_T, 0.02, 0.05, OAK_DARK, (6 - INNER_WALL_T) / 2, 0, 2)
  tiled(b, 6, 6, 10 + OVER, 9 + OVER, 0.5, ['#d6dad3', '#a9b6ad'])
  for (const { x, z, w, d } of HOME.thinWalls!) {
    put(b, w, INNER_WALL_H, d, WALL, x + w / 2, 0, z + d / 2)
    put(b, w + 0.03, 0.05, d + 0.03, TRIM, x + w / 2, INNER_WALL_H, z + d / 2)
    put(b, w + 0.04, 0.1, d, TRIM, x + w / 2, 0, z + d / 2)
  }
  for (const z of DOORWAYS_Z) {
    put(b, INNER_WALL_T + 0.02, 0.022, 1, OAK_DARK, 6 - INNER_WALL_T / 2, 0, z + 0.5)
    for (const at of [z, z + 1]) put(b, INNER_WALL_T + 0.08, INNER_WALL_H + 0.09, 0.09, TRIM, 6 - INNER_WALL_T / 2, 0, at)
  }
  // Tiles on the bathroom's side of them.
  put(b, 4, 0.05, 0.02, SAGE, 8, 1.02, 6 + INNER_WALL_T + 0.01)
  rug(b, 2.3, 6, 2.5, 2.1, '#8f4f3c', '#d3c3a2', '#64808f')
  rug(b, 8, 2.3, 3, 1.9, BLUE_DARK, '#c3c9c4', LINEN)
  put(b, 0.55, 0.035, 0.9, BLUE, 8.5, 0, 8)
}

export const HOME_LOOK: RoomLook = {
  floor: FLOOR,
  wall: WALL,
  trim: TRIM,
  laid: 'boards',
  fixture: (b: Builder, f: Fixture, w: number, d: number) => FIXTURES[f.kind](b, w, d),
  more,
  hung: HUNG,
  lamps: [
    [3.2, 2.3, 2.1],
    [1.8, 2.2, 4.4],
    [1, 1.6, 7.4],
    [4.4, 2.3, 6.6],
    [8.6, 2, 2.4],
    [7.6, 2.2, 7.6],
  ],
  // Over the basin and on past it: the camera stands to a side, and so does whoever is seen in it.
  mirrors: [{ x: 8, y: 1.12, z: 6.42, faces: 'south', w: 1.9, h: 0.95, lean: 0.21, by: { x: 5.9, z: 6.1, w: 4.1, d: 3 } }],
}
