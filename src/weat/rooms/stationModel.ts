// What stands in the booth at Costco's petrol station (shops.ts): the keepers' desk with what works the pumps, and the
// little it sells.

import type { Builder } from '../model'
import type { RoomLook } from '../roomModel'
import { BLACK, BLUE, box, line, looksOf, type Make, PAPER, STEEL, STEEL_DARK, stock } from './shopParts'

const RED = '#c1272d'
const GREY = '#c9ced0'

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
  // A desk under the window: a screen for the pumps, eight lights, the button that stops them all.
  pumpDesk: (b, w, d) => {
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
  },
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

/** A window of the booth, waist to ceiling, in white steel. */
const glass = (w: number) => (b: Builder) => {
  const [y, h] = [0.95, 1.4]
  b.pane(w, h, 0, y, 0.022)
  for (const s of [-1, 0, 1]) box(b, 0.06, h, 0.05, GREY, s * (w / 2 + (s ? 0.03 : 0)), y, 0.025)
  for (const at of [y - 0.06, y + h]) box(b, w + 0.12, 0.06, 0.07, GREY, 0, at, 0.035)
}

export const STATION_LOOK: RoomLook = {
  floor: '#a5abad',
  wall: '#e3e6e6',
  trim: RED,
  laid: 1,
  fixture: looksOf(STATION),
  hung: [
    { side: 'north', at: 8, model: glass(3.8) },
    { side: 'west', at: 4, model: glass(3) },
    { side: 'east', at: 3.5, model: glass(4) },
    { side: 'south', at: 2.4, model: glass(3.4) },
    { side: 'south', at: 9, model: glass(2.6) },
    // The company's bands, red over blue, under the ceiling.
    ...([['north', 5.5, 11], ['east', 4, 8], ['west', 4, 8]] as const).map(([side, at, w]) => ({ side, at, model: (b: Builder) => (box(b, w, 0.16, 0.02, RED, 0, 2.6, 0.01), box(b, w, 0.06, 0.02, BLUE, 0, 2.5, 0.01)) })),
  ],
  more: (b) => line(b, '#e2b23a', 8.4, 2, 0.08, 3),
  lamps: [
    [2.5, 2.5, 2.6],
    [8, 2.5, 2.6],
    [5.5, 2.5, 6],
  ],
}
