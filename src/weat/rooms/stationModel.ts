// What stands in the booth at Costco's petrol station (shops.ts): the keepers' cage, with their desk and what works the
// pumps in it, and the little it sells.

import { drawEyes } from '../figure'
import type { Builder } from '../model'
import type { RoomLook } from '../roomModel'
import type { RoomPlan } from '../rooms'
import { TURN } from '../spots'
import { bars, BLACK, BLUE, box, light, line, looksOf, type Make, PALE_LIGHT, PAPER, STEEL, STEEL_DARK, stock } from './shopParts'

const RED = '#c1272d'
const GREY = '#c9ced0'
const ARMOUR = '#4d565e'
const FRAME = '#3a4249'
const CLEAR = '#bfe6f0'

/** The cage: how high it is; how high the plates at its foot are; how far in from the edge of its cells the middle of its bars is, and its glass behind them (m). */
const CAGE = { h: 2.5, plate: 0.95, in: 0.1, glassIn: 0.17 }
/** The way out of it, in its back: how wide, and how far its middle is from the cage's. */
const WAY_OUT = { w: 0.94, h: 2.1, x: 1.93 }
/** Over the till no bars stand before who serves: so wide, and from how high to how high. */
const OPEN = { w: 1.3, from: 1.2, to: 2 }
const TILL_W = 3

/** One who works there, standing with their back to -z. `head`: what of them is built there, if it is to move by itself (bust.ts). */
export const clerk = (b: Builder, head = b, isShut = false) => {
  const [SHIRT, SKIN] = ['#8f3a36', '#c98f68']
  for (const x of [-0.08, 0.08]) box(b, 0.14, 0.88, 0.16, '#3b4350', x, 0, 0)
  box(b, 0.36, 0.6, 0.2, SHIRT, 0, 0.8, 0)
  box(b, 0.28, 0.42, 0.22, BLACK, 0, 0.82, 0.005)
  for (const s of [-1, 1]) (b.beam([s * 0.22, 1.36, 0], [s * 0.2, 1.06, 0.16], 0.1, SHIRT), box(b, 0.08, 0.08, 0.1, SKIN, s * 0.2, 1.01, 0.2))
  box(b, 0.11, 0.07, 0.11, SKIN, 0, 1.4, 0)
  box(head, 0.17, 0.2, 0.18, '#d09a74', 0, 1.46, 0.01)
  box(head, 0.2, 0.08, 0.2, '#4a3326', 0, 1.63, -0.01)
  box(head, 0.2, 0.17, 0.05, '#4a3326', 0, 1.48, -0.09)
  drawEyes(head, isShut, 1.56)
}

/** A side of the cage, `w` along x about its middle: plates of steel to the waist; and over them, thick bars laced across. */
const plates = (b: Builder, w: number) => {
  box(b, w, CAGE.plate, 0.08, ARMOUR, 0, 0, 0)
  box(b, w, 0.1, 0.14, FRAME, 0, CAGE.plate - 0.05, 0)
}
const laced = (b: Builder, w: number, every: number) => {
  bars(b, w - 0.1, CAGE.h - CAGE.plate, 0, CAGE.plate, 0, every, FRAME)
  for (const y of [1.45, 1.95]) box(b, w, 0.05, 0.05, FRAME, 0, y, 0.03)
}
/** Each side of the cage but where the till closes it, by its middle and how it is turned; fewer bars before the building's own walls. */
function sidesOf(w: number, d: number) {
  const [x, z] = [w / 2 - CAGE.in, d / 2 - CAGE.in]
  const beside = (w - TILL_W) / 2
  const [from, to] = [-w / 2, WAY_OUT.x - WAY_OUT.w / 2]
  return [
    { x: -(TILL_W + beside) / 2, z, turn: 0, w: beside, every: 0.22 },
    { x: (TILL_W + beside) / 2, z, turn: 0, w: beside, every: 0.22 },
    { x: -x, z: 0, turn: -Math.PI / 2, w: d, every: 0.24 },
    { x, z: 0, turn: Math.PI / 2, w: d, every: 0.36 },
    { x: (from + to) / 2, z: -z, turn: Math.PI, w: to - from, every: 0.36 },
  ]
}

const STATION: Record<string, Make> = {
  // (A gondola, from either side.)
  shelf: (b, w, d, of) => {
    box(b, w, 0.16, d * 0.94, '#56616b', 0, 0, 0)
    box(b, w, 1.15, 0.06, '#d6dbde', 0, 0.1, 0)
    for (const s of [-1, 1]) box(b, 0.05, 1.25, d * 0.9, '#d6dbde', s * (w / 2 - 0.025), 0, 0)
    for (const y of [0.16, 0.54, 0.92]) for (const s of [0, Math.PI]) b.in(0, y, 0, s, () => {
      box(b, w - 0.1, 0.035, d * 0.45, '#c3c9cd', 0, 0, d * 0.24)
      box(b, w - 0.1, 0.06, 0.02, RED, 0, -0.01, d * 0.47)
      stock(b, of ?? 'food', w - 0.2, 0.035, d * 0.27, 0.7, 0.36)
    })
  },
  // (What it is over the plates is `cageBars`, and its front the till's.)
  cage: (b, w, d) => {
    const { h, in: inset } = CAGE
    const z = d / 2 - inset
    for (const side of sidesOf(w, d)) b.in(side.x, 0, side.z, side.turn, () => plates(b, side.w))
    for (const s of [-1, 1]) box(b, 0.16, h, 0.16, FRAME, s * TILL_W / 2, 0, z)
    for (const px of [-1.2, 1.2]) light(b, 1.1, 0.05, 0.14, PALE_LIGHT, px, h - 0.2, 0.3, 1.8)
    // The way out: a door of steel, barred twice over, its lock lit red.
    b.in(WAY_OUT.x, 0, -z, 0, () => {
      const { w: wide, h: high } = WAY_OUT
      box(b, wide, high, 0.1, STEEL_DARK, 0, 0, 0)
      box(b, wide, h - high, 0.1, ARMOUR, 0, high, 0)
      for (const y of [0.1, 0.95, 1.85]) box(b, wide - 0.06, 0.12, 0.03, ARMOUR, 0, y, 0.06)
      for (const y of [0.62, 1.36]) (box(b, wide + 0.06, 0.09, 0.05, STEEL, 0, y, 0.1), box(b, 0.12, 0.18, 0.09, FRAME, -wide / 2 + 0.1, y - 0.045, 0.1))
      box(b, 0.16, 0.24, 0.08, BLACK, -wide / 2 + 0.2, 0.98, 0.09)
      light(b, 0.05, 0.05, 0.02, '#e0483a', -wide / 2 + 0.2, 1.13, 0.14, 1.8)
    })
  },
  // The cage's front: the counter behind plates of steel, a drawer through them to pay and be served by, and a clear window over it with what one speaks through.
  till: (b, w, d) => {
    const { h, plate, in: inset } = CAGE
    const front = d / 2 - inset
    b.in(0, 0, -d / 2 + 0.2, 0, () => clerk(b))
    box(b, w - 0.16, plate - 0.06, 0.5, '#56616b', 0, 0, 0.12)
    box(b, w - 0.16, 0.06, 0.58, STEEL, 0, plate - 0.06, 0.1)
    box(b, w - 0.16, plate, 0.08, ARMOUR, 0, 0, front)
    for (const x of [-1, 0, 1]) box(b, 0.8, 0.6, 0.02, STEEL_DARK, x * 0.93, 0.18, front + 0.05)
    box(b, w - 0.16, 0.07, 0.03, RED, 0, 0.84, front + 0.05)
    box(b, w - 0.16, 0.1, 0.14, FRAME, 0, plate - 0.05, front)
    const beside = (w - 0.16 - OPEN.w) / 2
    for (const s of [-1, 1]) bars(b, beside, h - plate, s * (OPEN.w + beside) / 2, plate, front, 0.23, FRAME)
    for (const s of [-1, 1]) for (const y of [1.45, 1.95]) box(b, beside, 0.05, 0.05, FRAME, s * (OPEN.w + beside) / 2, y, front + 0.03)
    bars(b, OPEN.w, h - OPEN.to, 0, OPEN.to, front, 0.25, FRAME)
    for (const y of [OPEN.from - 0.04, OPEN.to]) box(b, OPEN.w, 0.08, 0.1, STEEL_DARK, 0, y, front)
    for (const s of [-1, 1]) box(b, 0.08, OPEN.to - plate, 0.1, STEEL_DARK, s * OPEN.w / 2, plate, front)
    // (The drawer, and what is in it.)
    box(b, 0.62, 0.16, 0.2, STEEL, 0, plate + 0.03, front)
    box(b, 0.5, 0.08, 0.02, BLACK, 0, plate + 0.08, front + 0.1)
    b.tube(STEEL, 0.46, 1.38, front, 0.1, 0.06, Math.PI / 2)
    b.tube(BLACK, 0.46, 1.38, front + 0.03, 0.06, 0.02, Math.PI / 2)
    b.in(-0.95, plate, 0.05, 0, () => {
      box(b, 0.36, 0.13, 0.32, BLACK, 0, 0, 0)
      b.part('box', '#3c444c', 0, 0.3, 0.04, 0.3, 0.24, 0.04, -0.3)
      b.part('box', '#7fd6c0', 0, 0.3, 0.066, 0.24, 0.17, 0.02, -0.3, 0, 0, 1, 0)
    })
    box(b, 0.3, 0.12, 0.24, '#4c8a4a', 0.9, plate, 0.05)
  },
  // A desk, clear of the plates round it: a screen for the pumps, eight lights, the button that stops them all.
  pumpDesk: (b, across, d) => b.in(0, 0, 0.24, 0, () => {
    const w = across - 0.44
    box(b, w, 0.05, d - 0.2, '#7b8388', 0, 0.76, -0.08)
    for (const x of [-1, 1]) box(b, 0.5, 0.76, d - 0.3, GREY, x * (w / 2 - 0.27), 0, -0.1)
    for (const y of [0.1, 0.32, 0.54]) box(b, 0.42, 0.18, 0.02, STEEL, w / 2 - 0.27, y, d / 2 - 0.24)
    b.in(-0.5, 0.81, -0.12, 0.12, () => {
      box(b, 0.9, 0.05, 0.4, BLACK, 0, 0, 0)
      b.part('box', BLACK, 0, 0.3, -0.12, 0.86, 0.46, 0.05, -0.15)
      for (let i = 0; i < 8; i++) b.part('box', i === 2 || i === 5 ? '#c8503c' : '#54c06a', -0.3 + (i % 4) * 0.2, 0.38 - Math.floor(i / 4) * 0.18, -0.1 + Math.floor(i / 4) * 0.026, 0.13, 0.1, 0.02, -0.15, 0, 0, 0.7, 0)
    })
    b.in(0.45, 0.81, -0.05, -0.1, () => {
      box(b, 0.24, 0.12, 0.24, '#e2b23a', 0, 0, 0)
      b.tube(RED, 0, 0.16, 0, 0.08, 0.07)
    })
    b.in(0.95, 0.81, -0.05, 0.2, () => (box(b, 0.22, 0.07, 0.24, BLACK, 0, 0, 0), box(b, 0.07, 0.05, 0.24, STEEL_DARK, -0.07, 0.07, 0)))
    for (let i = 0; i < 3; i++) b.box(0.22, 0.008, 0.3, PAPER, -1.45 + i * 0.12, 0.81 + i * 0.008, 0, b.span(-0.4, 0.4), 0)
    b.in(0.1, 0, 0.32, 0.4, () => {
      for (let i = 0; i < 5; i++) b.beam([0, 0.06, 0], [Math.cos(i * 1.256) * 0.24, 0.04, Math.sin(i * 1.256) * 0.24], 0.04, BLACK)
      box(b, 0.05, 0.5, 0.05, STEEL_DARK, 0, 0.06, 0)
      box(b, 0.42, 0.08, 0.4, '#3a4650', 0, 0.56, 0)
    })
  }),
  extinguishers: (b) => {
    for (const x of [-0.22, 0.2]) {
      b.tube(RED, x, 0.32, -0.1, 0.12, 0.56)
      b.tube(BLACK, x, 0.64, -0.1, 0.05, 0.1)
      b.beam([x, 0.66, -0.06], [x + 0.13, 0.34, 0.04], 0.03, BLACK)
      box(b, 0.12, 0.16, 0.01, PAPER, x, 0.3, 0.02)
    }
    b.tube('#4a5a66', 0, 0.2, 0.3, 0.17, 0.36)
    b.beam([-0.05, 0.3, 0.3], [0.12, 1.2, 0.05], 0.03, '#b98a4c')
  },
  cones: (b) => {
    for (let i = 0; i < 4; i++) b.part('cone', '#d8662b', 0, 0.3 + i * 0.09, 0, 0.17, 0.5, 0.17)
    box(b, 0.4, 0.03, 0.4, '#d8662b', 0, 0, 0)
    b.tube(PAPER, 0, 0.6, 0, 0.1, 0.09)
  },
}

/** The cage over its plates, and overhead: beams, and bars laid across them. */
const cageBars = (b: Builder, w: number, d: number) => {
  const { h, in: inset } = CAGE
  for (const side of sidesOf(w, d)) b.in(side.x, 0, side.z, side.turn, () => laced(b, side.w, side.every))
  const [px, pz] = [w / 2 - inset, d / 2 - inset]
  for (const s of [-1, 1]) (box(b, w, 0.16, 0.18, FRAME, 0, h - 0.08, s * pz), box(b, 0.18, 0.16, d, FRAME, s * px, h - 0.08, 0))
  for (const [x, z] of [[-px, pz], [px, pz], [-px, -pz], [0, -pz], [px, -pz]]) box(b, 0.16, h, 0.16, FRAME, x, 0, z)
  for (const x of [-w / 6, w / 6]) box(b, 0.1, 0.1, d - 0.2, FRAME, x, h - 0.08, 0)
  for (let i = 1; i < 8; i++) box(b, w - 0.2, 0.05, 0.05, FRAME, 0, h, -d / 2 + (d * i) / 8)
}
/** The glass of the cage, behind its bars and under those overhead: as thick as a hand. */
const cageGlass = (b: Builder, w: number, d: number) => {
  const { h, plate, glassIn } = CAGE
  const [x, z, tall] = [w / 2 - glassIn, d / 2 - glassIn, h - plate - 0.1]
  const to = WAY_OUT.x - WAY_OUT.w / 2
  box(b, w - 0.3, tall, 0.06, CLEAR, 0, plate, z)
  box(b, to + x, tall, 0.06, CLEAR, (to - x) / 2, plate, -z)
  for (const s of [-1, 1]) box(b, 0.06, tall, d - 0.3, CLEAR, s * x, plate, 0)
  box(b, w - 0.3, 0.06, d - 0.3, CLEAR, 0, h - 0.1, 0)
}

/** A window of the booth, waist to ceiling, in white steel. */
const glass = (w: number) => (b: Builder) => {
  const [y, h] = [0.95, 1.4]
  b.pane(w, h, 0, y, 0.022)
  for (const s of [-1, 0, 1]) box(b, 0.06, h, 0.05, GREY, s * (w / 2 + (s ? 0.03 : 0)), y, 0.025)
  for (const at of [y - 0.06, y + h]) box(b, w + 0.12, 0.06, 0.07, GREY, 0, at, 0.035)
}

const inCage = (b: Builder, plan: RoomPlan, f: (b: Builder, w: number, d: number) => void) => {
  const { x, z, w, d, faces } = plan.fixtures.find((f) => f.kind === 'cage')!
  b.in(x + w / 2, 0, z + d / 2, TURN[faces], () => f(b, w, d))
}

export const STATION_LOOK: RoomLook = {
  floor: '#8d9395',
  wall: '#c4c9ca',
  trim: RED,
  laid: 1,
  fixture: looksOf(STATION),
  hung: [
    { side: 'north', at: 6.5, model: glass(2.4) },
    { side: 'west', at: 4, model: glass(3) },
    { side: 'east', at: 6, model: glass(2.8) },
    { side: 'south', at: 2.4, model: glass(3.4) },
    { side: 'south', at: 10, model: glass(3.6) },
    // The company's bands, red over blue, under the ceiling.
    ...([['north', 6.5, 13], ['east', 4, 8], ['west', 4, 8]] as const).map(([side, at, w]) => ({ side, at, model: (b: Builder) => (box(b, w, 0.16, 0.02, RED, 0, 2.6, 0.01), box(b, w, 0.06, 0.02, BLUE, 0, 2.5, 0.01)) })),
  ],
  more: (b) => line(b, '#e2b23a', 9, 5.2, 3, 0.08),
  clear: (b, plan) => inCage(b, plan, cageGlass),
  cage: { of: 'cage-one', h: CAGE.h, model: (b, plan) => inCage(b, plan, cageBars) },
  lamps: [
    [2.5, 2.5, 2.6],
    [10.5, 2.2, 2.4],
    [6.5, 2.5, 6],
  ],
}
