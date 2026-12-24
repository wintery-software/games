// What stands in the branches of Escape (rooms/sites.ts), as the bank it is after has long fitted out its own: panels of
// dark cherry on square beige tiles, a wide band of deep blue over the counter, a wall of terracotta behind it, machines
// lit blue by the way in, blue armchairs under coloured lamps, and the round door of the vault for all to see. Each a
// model of its real size (m), its foot on the floor under its middle and its front to +z.

import { nameOf } from '../brands'
import type { Builder } from '../model'
import type { RoomLook } from '../roomModel'
import { write } from '../signs'
import { armchair, bundles, cart, deposit, deskChair, disc, GLASS, glassOf, machines, type Make, notes, railDown, rails, safe, screen, slips, windowOf } from './bankParts'
import { laidIn } from './floors'
import { BLACK, box, light, STEEL, STEEL_DARK } from './shopParts'

const CHERRY = '#6e3427'
const CHERRY_DARK = '#4f251d'
const CHERRY_LIGHT = '#8a4633'
const BLUE = '#153e86'
const SKY = '#6fb4f0'
const TERRACOTTA = '#b7603c'
const TILE = '#c4b495'
const CREAM = '#e6dcc6'
const TOP = '#3a2a26'
const BRASS = '#b9924f'
const AMBER = '#f0a23c'
const VIOLET = '#a57be0'

/** The counter's top, and its glass over it: from and to, and how far before its middle. */
const LEDGE = 1.04
const PLATE = { from: 1.2, to: 1.95, z: 0.08 }
/** A part of the counter: panels of cherry with a rail of brass, a dark top. */
const panels = (b: Builder, w: number, d: number) => {
  box(b, w, LEDGE, d - 0.36, CHERRY, 0, 0, 0)
  const n = Math.round(w)
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (w / n) * (i + 0.5)
    box(b, w / n - 0.14, 0.72, 0.02, CHERRY_DARK, x, 0.18, d / 2 - 0.17)
    box(b, w / n - 0.26, 0.6, 0.02, CHERRY_LIGHT, x, 0.24, d / 2 - 0.155)
  }
  box(b, w, 0.12, 0.03, BLUE, 0, 0, d / 2 - 0.16)
  box(b, w, 0.06, d - 0.14, TOP, 0, LEDGE, 0)
  box(b, w, 0.03, 0.03, BRASS, 0, LEDGE - 0.05, d / 2 - 0.13)
}
/** Two panes in clamps, a gap between to speak and pass things through. */
const clamps = (b: Builder, w: number) => {
  for (const x of [-w / 2 + 0.12, -0.24, 0.24, w / 2 - 0.12]) (box(b, 0.05, PLATE.to - LEDGE - 0.06, 0.05, BRASS, x, LEDGE + 0.06, PLATE.z))
}
const panes: Make = (b, w) => {
  for (const s of [-1, 1]) box(b, w / 2 - 0.4, PLATE.to - PLATE.from, 0.03, GLASS, s * (w / 4 + 0.06), PLATE.from, PLATE.z)
}

const ESCAPE: Record<string, Make> = {
  // ── The counter ──
  till: (b, w, d) => {
    panels(b, w, d)
    clamps(b, w)
    screen(b, -0.55, LEDGE + 0.06, -0.18, Math.PI + 0.35)
    box(b, 0.44, 0.14, 0.4, BLACK, 0.5, LEDGE + 0.06, -0.18)
    box(b, 0.38, 0.05, 0.2, STEEL, 0.5, LEDGE + 0.08, -0.46)
    box(b, 0.3, 0.02, 0.2, BLUE, 0, LEDGE + 0.06, 0.2)
    b.in(0.5, 0, -0.46, 0, () => bundles(b, 3, LEDGE + 0.13, 0.22, 0.06))
  },
  tellerShut: (b, w, d) => {
    panels(b, w, d)
    clamps(b, w)
    box(b, 0.44, 0.24, 0.05, BLUE, 0, LEDGE + 0.06, 0.14)
    box(b, 0.32, 0.04, 0.01, CREAM, 0, LEDGE + 0.16, 0.17)
    slips(b, 6, LEDGE + 0.065, w - 0.8, 0.3)
  },
  counterEnd: (b, w, d) => {
    panels(b, w, d)
    b.tube(BLUE, 0, LEDGE + 0.12, 0, 0.16, 0.12)
    for (let i = 0; i < 6; i++) b.beam([0, LEDGE + 0.15, 0], [Math.cos(i) * 0.24, LEDGE + 0.5, Math.sin(i) * 0.24], 0.05, b.pick(['#6d7a46', '#8a7a48']))
  },
  // Overhead, from one end of the counter to the other: the name on deep blue, light under it.
  band: (b, w) => {
    for (const s of [-1, 1]) box(b, 0.1, 2.62, 0.1, CHERRY, s * (w / 2 - 0.05), 0, 0.1)
    box(b, w + 0.2, 0.62, 0.16, BLUE, 0, 2.2, 0.1)
    box(b, w + 0.2, 0.05, 0.2, CHERRY_DARK, 0, 2.82, 0.1)
    light(b, w, 0.03, 0.08, '#cfe4ff', 0, 2.165, 0.1, 1.4)
    write(b, '#f4f6fa', { text: nameOf('Chase'), high: 0.38, thick: 0.2 }, 0, 2.32, 0.155)
  },
  backCounter: (b, w, d) => {
    box(b, w, 0.84, d - 0.35, CHERRY, 0, 0, -0.12)
    box(b, w, 0.05, d - 0.28, TOP, 0, 0.84, -0.12)
    const n = Math.round(w)
    for (let i = 0; i < n; i++) (box(b, w / n - 0.08, 0.7, 0.02, CHERRY_LIGHT, -w / 2 + (w / n) * (i + 0.5), 0.07, d / 2 - 0.28), box(b, 0.2, 0.025, 0.03, BRASS, -w / 2 + (w / n) * (i + 0.5), 0.62, d / 2 - 0.26))
    box(b, 0.46, 0.3, 0.4, '#8d9499', w / 2 - 0.5, 0.89, -0.12)
    for (let i = 0; i < 9; i++) if (b.rnd() < 0.8) b.box(0.08, 0.3, 0.24, b.pick([BLUE, CREAM, TERRACOTTA]), -w / 2 + 0.4 + i * 0.13, 0.89, -0.18, 0, 0.05)
  },

  // ── The vault ──
  deposit: deposit('#6f6a5c', '#b3a57f'),
  safe,
  cart,
  notes,
  // The round way in, its ring set with bolts, in a wall of steel over the height of who goes through.
  vaultRing: (b, w) => {
    const [R, y, top, step] = [1.14, 1.08, 2.7, 0.18]
    for (let from = 0; from < top - 0.01; from += step) {
      const mid = from + step / 2 - y
      const half = Math.abs(mid) < R + 0.1 ? Math.sqrt((R + 0.1) ** 2 - mid ** 2) : 0
      if (!half) box(b, w, step, 0.24, '#5f696e', 0, from, 0)
      else for (const s of [-1, 1]) box(b, w / 2 - half, step, 0.24, '#5f696e', (s * (w / 2 + half)) / 2, from, 0)
    }
    box(b, w + 0.06, 0.08, 0.32, STEEL_DARK, 0, top, 0)
    const n = 24
    for (let i = 0; i < n; i++) {
      const t = ((i + 0.5) / n) * Math.PI * 2
      const [u, v] = [Math.cos(t), Math.sin(t)]
      // (Its foot is under the floor.)
      if (y + v * (R + 0.1) < 0) continue
      b.part('box', '#c3c9cb', u * (R + 0.1), y + v * (R + 0.1), 0.02, 0.22, 0.34, 0.4, 0, 0, t, 0, 0)
      if (i % 2) b.part('tube', BRASS, u * (R + 0.1), y + v * (R + 0.1), 0.23, 0.05, 0.04, 0.05, Math.PI / 2)
    }
  },
  // The door itself: round, stepped like a stopper, swung wide on its arm; bolts all round, spokes to turn them by.
  vaultDoor: (b, w, d) => b.in(w / 2 - 0.25, 0, -d / 2 + 0.2, 0.75, () => {
    const [R, y] = [1.08, 1.14]
    const x = -R - 0.16
    for (const [c, r, thick, z] of [['#8f979b', 1, 0.26, -0.13], ['#b7bec1', 0.88, 0.14, 0.13], ['#6d767b', 0.72, 0.05, 0.27], ['#9aa2a6', 0.3, 0.04, 0.32]] as const) disc(b, c, x, y, z, R * r, thick, { isUp: true })
    for (let i = 0; i < 12; i++) b.part('tube', '#d9dddf', x + Math.cos(i * 0.5236) * R * 0.88, y + Math.sin(i * 0.5236) * R * 0.88, 0.2, 0.055, 0.24, 0.055, 0, 0, i * 0.5236 + Math.PI / 2)
    for (let i = 0; i < 3; i++) b.beam([x - Math.cos(i * 1.047) * 0.46, y - Math.sin(i * 1.047) * 0.46, 0.44], [x + Math.cos(i * 1.047) * 0.46, y + Math.sin(i * 1.047) * 0.46, 0.44], 0.05, BRASS)
    disc(b, BRASS, x, y, 0.36, 0.13, 0.14, { isUp: true })
    box(b, 0.24, 1.9, 0.3, STEEL_DARK, 0, 0.12, -0.06)
    for (const v of [0.5, 1.6]) box(b, 0.6, 0.18, 0.2, STEEL_DARK, -0.3, v, -0.2)
  }),

  // ── The hall ──
  machines: (b, w, d) => {
    machines(b, w, d, { wall: '#34424f', face: '#c3c8cc', band: BLUE, glow: SKY, forced: 0 })
    write(b, '#f4f6fa', { text: 'ATM', high: 0.2, thick: 0.2 }, 0, 1.86, d / 2 - 0.25)
    for (const s of [-1, 1]) light(b, 0.04, 1.7, 0.04, SKY, s * (w / 2 - 0.04), 0.06, d / 2 - 0.28, 1.5)
  },
  rails: (b, w) => rails(b, w, BLUE, BRASS),
  railDown: (b) => railDown(b, BLUE, BRASS),
  // An oval desk, where one was greeted.
  greeter: (b, w, d) => {
    const [L, R] = [w - d, (d - 0.3) / 2]
    for (const [c, y, h, r] of [[CHERRY_DARK, 0, 0.1, R - 0.1], [CHERRY, 0.1, 0.88, R - 0.06], [BRASS, 0.9, 0.03, R - 0.045], [TOP, 0.98, 0.06, R + 0.04]] as const) {
      box(b, L, h, r * 2, c, 0, y, 0)
      for (const s of [-1, 1]) disc(b, c, (s * L) / 2, y, 0, r, h)
    }
    screen(b, -0.3, 1.04, -0.1, Math.PI + 0.2)
    slips(b, 6, 1.045, 1.4, 0.6)
    box(b, 0.3, 0.22, 0.03, BLUE, 0.6, 1.04, 0.35)
  },
  rug: (b, w, d) => {
    box(b, w, 0.012, d, '#27304a', 0, 0, 0)
    for (const [k, c] of [[0.86, '#3a4668'], [0.8, '#27304a'], [0.4, '#54618a']] as const) box(b, w * k, 0.012 + (1 - k) * 0.01, d * k, c, 0, 0, 0)
  },
  clubChair: (b) => armchair(b, '#2f6cb0', CHERRY_DARK),
  chairOver: (b) => b.in(0, 0.36, 0.1, 0.7, () => b.in(0, 0, 0, 0, () => {
    b.part('box', '#2f6cb0', 0, 0, 0.16, 0.72, 0.68, 0.16)
    b.part('box', '#2f6cb0', 0, -0.28, -0.12, 0.72, 0.14, 0.56)
    for (const s of [-1, 1]) (b.part('box', '#2f6cb0', s * 0.31, 0, -0.05, 0.11, 0.66, 0.34), b.beam([s * 0.3, 0.28, 0.24], [s * 0.3, 0.28, 0.38], 0.04, CHERRY_DARK), b.beam([s * 0.3, -0.28, 0.24], [s * 0.3, -0.28, 0.38], 0.04, CHERRY_DARK))
  })),
  // Low and oval, with lamps of coloured glass hung over it.
  ovalTable: (b, w, d) => {
    disc(b, CHERRY_LIGHT, 0, 0.44, 0, w / 2 - 0.45, 0.05, { k: 0.45 })
    for (const s of [-1, 1]) box(b, 0.12, 0.44, 0.4, CHERRY_DARK, s * (w / 2 - 0.65), 0, 0)
    slips(b, 5, 0.49, 1, 0.4)
    for (const [x, c, glow] of [[-0.75, AMBER, 0.9], [0, VIOLET, 0], [0.75, AMBER, 0.9]] as const) {
      box(b, 0.015, 0.6, 0.015, BLACK, x, 2.35, d * 0.04)
      b.part('cone', c, x, 2.22, d * 0.04, 0.17, 0.3, 0.17, 0, 0, 0, glow, 0)
    }
  },
  // Slips to fill in, pens on their chains.
  slipDesk: (b, w, d) => {
    for (const s of [-1, 1]) box(b, 0.1, 1.02, d - 0.4, CHERRY, s * (w / 2 - 0.2), 0, 0)
    box(b, w - 0.2, 0.06, d - 0.2, TOP, 0, 1.02, 0)
    box(b, w - 0.5, 0.3, 0.05, CHERRY_DARK, 0, 1.08, 0)
    for (let i = 0; i < 5; i++) if (b.rnd() < 0.7) box(b, 0.2, 0.24, 0.02, b.pick([CREAM, '#cfe0f2']), -w / 2 + 0.45 + i * 0.27, 1.1, 0.04)
    slips(b, 5, 1.085, w - 0.6, 0.5)
  },
  // What was paid on savings, once: a board of figures on its foot.
  rates: (b) => {
    b.tube(STEEL_DARK, 0, 0.02, 0, 0.26, 0.04)
    box(b, 0.06, 1, 0.06, STEEL_DARK, 0, 0.03, 0)
    box(b, 0.86, 1.1, 0.07, BLACK, 0, 0.85, 0)
    light(b, 0.78, 1.02, 0.01, BLUE, 0, 0.89, 0.04, 0.35)
    for (let i = 0; i < 5; i++) (box(b, 0.34, 0.05, 0.01, CREAM, -0.16, 1.66 - i * 0.16, 0.05), light(b, 0.16, 0.07, 0.01, SKY, 0.24, 1.65 - i * 0.16, 0.05, 1))
  },
  planter: (b, w, d) => {
    box(b, w - 0.1, 0.55, d - 0.35, CHERRY, 0, 0, 0)
    box(b, w - 0.18, 0.02, d - 0.45, '#4a3a2c', 0, 0.55, 0)
    for (let i = 0; i < w * 7; i++) {
      const x = b.span(-w / 2 + 0.2, w / 2 - 0.2)
      b.beam([x, 0.55, 0], [x + b.span(-0.2, 0.2), b.span(0.85, 1.2), b.span(-0.25, 0.25)], 0.06, b.pick(['#6d7a46', '#8a7a48', '#5f6b38']))
    }
  },

  // ── The bankers' places ──
  // Cherry to the waist, a pane over it.
  podWall: (b, w) => {
    box(b, w, 1.12, 0.12, CHERRY, 0, 0, 0)
    const n = Math.max(1, Math.round(w / 1.2))
    for (const s of [-1, 1]) for (let i = 0; i < n; i++) box(b, w / n - 0.16, 0.86, 0.02, CHERRY_LIGHT, -w / 2 + (w / n) * (i + 0.5), 0.14, s * 0.065)
    box(b, w + 0.02, 0.06, 0.18, CHERRY_DARK, 0, 1.12, 0)
    for (const s of [-1, 1]) box(b, 0.05, 0.62, 0.05, BRASS, s * (w / 2 - 0.03), 1.18, 0)
  },
  desk: (b, w, d) => {
    box(b, w - 0.05, 0.06, d - 0.16, CHERRY_LIGHT, 0, 0.72, 0)
    for (const s of [-1, 1]) box(b, 0.44, 0.72, d - 0.3, CHERRY, s * (w / 2 - 0.3), 0, 0)
    for (const s of [-1, 1]) for (const y of [0.1, 0.31, 0.52]) box(b, 0.36, 0.17, 0.02, CHERRY_LIGHT, s * (w / 2 - 0.3), y, -d / 2 + 0.14)
    box(b, w - 0.6, 0.5, 0.03, CHERRY_DARK, 0, 0.2, d / 2 - 0.24)
    screen(b, -0.3, 0.78, -0.08, Math.PI + b.span(-0.5, 0.5))
    box(b, 0.38, 0.02, 0.13, BLACK, -0.25, 0.78, -0.32)
    b.tube(BRASS, w / 2 - 0.3, 0.8, -0.1, 0.09, 0.03)
    box(b, 0.03, 0.3, 0.03, BRASS, w / 2 - 0.3, 0.8, -0.1)
    b.part('box', '#2f6b4a', w / 2 - 0.3, 1.12, -0.04, 0.3, 0.08, 0.16, 0.2, 0, 0, 0, 0)
    slips(b, 5, 0.785, w - 0.8, d - 0.45)
  },
  deskChair: (b) => deskChair(b, '#3a2c2a'),
  guestChair: (b) => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) box(b, 0.05, 0.42, 0.05, CHERRY_DARK, x * 0.2, 0, z * 0.2)
    box(b, 0.48, 0.09, 0.48, '#2f6cb0', 0, 0.42, 0)
    b.part('box', '#2f6cb0', 0, 0.74, -0.21, 0.46, 0.44, 0.06, -0.12, 0, 0, 0, 0)
    for (const s of [-1, 1]) box(b, 0.05, 0.05, 0.44, CHERRY_DARK, s * 0.25, 0.64, 0)
  },
}

/** A poster in a frame, `c` over half of it. */
const poster = (b: Builder, x: number, c: string) => {
  box(b, 1.1, 1.5, 0.03, CREAM, x, 0.95, 0.03)
  box(b, 1, 0.92, 0.02, c, x, 1.48, 0.045)
  box(b, 0.7, 0.09, 0.02, BLUE, x - 0.1, 1.28, 0.045)
  box(b, 0.5, 0.05, 0.02, '#8a8f98', x - 0.2, 1.16, 0.045)
}

export const ESCAPE_LOOK: Omit<RoomLook, 'more'> = {
  floor: TILE,
  wall: '#dccfb6',
  trim: CHERRY_DARK,
  cap: CHERRY,
  // (The vault's of steel; a run of blue from the way in to the counter.)
  laid: laidIn([{ at: [8, 0, 15, 4], c: '#83898c', by: 0.03 }, { at: [4, 11, 8, 14], c: '#4a5670', by: 0.04, each: 2 }], { c: TILE, by: 0.05, each: 2 }),
  fixture: (b, f, w, d) => ESCAPE[f.kind]?.(b, w, d, f),
  hung: [
    // Terracotta behind the tellers, two posters on it, and the light that falls on them.
    { side: 'north', at: 20.5, model: (b) => {
      box(b, 8.8, 2.8, 0.03, TERRACOTTA, 0, 0.1, 0.015)
      for (const [x, c] of [[-3.1, SKY], [0, '#e2b254'], [3.1, '#4d79bd']] as const) poster(b, x, c)
      box(b, 8.8, 0.08, 0.1, CHERRY_DARK, 0, 2.86, 0.05)
    } },
    { side: 'north', at: 11.5, model: (b) => { for (let x = -3; x <= 3; x++) box(b, 0.96, 2.8, 0.04, '#8c9396', x, 0.1, 0.02) } },
    { side: 'north', at: 3.5, model: (b) => { poster(b, -1.5, SKY), poster(b, 1, '#4d79bd') } },
    { side: 'west', at: 2.5, model: windowOf(2.6, CHERRY_DARK) },
    { side: 'west', at: 6, model: windowOf(2, CHERRY_DARK) },
    { side: 'east', at: 9.5, model: windowOf(4.4, CHERRY_DARK) },
    { side: 'east', at: 5.5, model: (b) => poster(b, 0, '#e2b254') },
    { side: 'south', at: 2, model: windowOf(3, CHERRY_DARK, true) },
    { side: 'south', at: 11, model: windowOf(4.4, CHERRY_DARK, true) },
    { side: 'south', at: 17, model: windowOf(4, CHERRY_DARK) },
    { side: 'south', at: 22.4, model: windowOf(3.4, CHERRY_DARK, true) },
  ],
  clear: glassOf({ till: panes, tellerShut: panes, podWall: (b, w) => box(b, w - 0.1, 0.56, 0.03, GLASS, 0, 1.2, 0) }),
  lamps: [[20.5, 2.7, 7], [20, 2.5, 2.2], [11.5, 2.5, 2.4], [3, 2.6, 4], [5, 2.6, 11.5], [18.5, 2.1, 10.5]],
}
/** One of its own there is a model for. */
export const isOfEscape = (kind: string) => kind in ESCAPE
