// What stands in the Bank of Americano of El Camino Real (rooms/sites.ts), as such a bank fits its branches out now: white
// walls over a charcoal carpet, one wall of navy, a long counter of pale wood behind clear plates, a high white table to
// write at, armchairs, and rooms of glass to talk in. The vault is behind the counter, and open. Each a model of its real
// size (m), its foot on the floor under its middle and its front to +z.

import { nameOf } from '../brands'
import type { Builder } from '../model'
import type { RoomLook } from '../roomModel'
import { givenName } from '../shopNames'
import { widthOf, write } from '../signs'
import { armchair, bundles, cart, deposit, deskChair, disc, GLASS, glassOf, machines, type Make, notes, railDown, rails, safe, screen, slips, windowOf } from './bankParts'
import { laidIn } from './floors'
import { BLACK, box, light, STEEL, STEEL_DARK } from './shopParts'

const NAVY = '#1d2f55'
const RED = '#b3273a'
const WHITE = '#e9e9e5'
const PALE = '#cdd0d0'
const OAK = '#c39a68'
const OAK_DARK = '#9a7549'
const STONE = '#2f3336'
const CARPET = '#565b62'
const SEAT = '#3f6ea8'
const GREEN = ['#5c7a45', '#6f8a4c', '#4d6a3c'] as const

/** The counter: how high its ledge is, the plates of glass on it, from and to; how far its glass is before its middle. */
const LEDGE = 1.06
const PLATE = { from: 1.12, to: 2.2, z: 0.12 }

/** A place at the counter, 2 m wide: panels of oak, a ledge of dark stone, steel posts for the glass (`tellerGlass`), and a screen behind it. */
const teller = (b: Builder, w: number, d: number) => {
  box(b, w, LEDGE, d - 0.4, OAK, 0, 0, 0)
  for (const x of [-0.5, 0.5]) (box(b, w / 2 - 0.12, 0.8, 0.02, OAK_DARK, x * (w / 2), 0.12, d / 2 - 0.19), box(b, w / 2 - 0.2, 0.72, 0.02, OAK, x * (w / 2), 0.16, d / 2 - 0.175))
  box(b, w, 0.1, 0.03, STONE, 0, 0, d / 2 - 0.18)
  box(b, w, 0.05, d - 0.16, STONE, 0, LEDGE, 0.02)
  for (const s of [-1, 1]) box(b, 0.05, PLATE.to - LEDGE + 0.06, 0.07, STEEL, s * (w / 2 - 0.03), LEDGE, PLATE.z)
  box(b, w, 0.05, 0.07, STEEL, 0, PLATE.to + 0.05, PLATE.z)
  // (What passes under the glass goes by a dish in the stone.)
  box(b, 0.42, 0.012, 0.26, STEEL, 0, LEDGE + 0.045, PLATE.z)
}
const BANK: Record<string, Make> = {
  // ── The counter ──
  till: (b, w, d) => {
    teller(b, w, d)
    screen(b, -0.5, LEDGE + 0.05, -0.2, Math.PI + 0.3)
    box(b, 0.4, 0.13, 0.36, BLACK, 0.45, LEDGE + 0.05, -0.2)
    box(b, 0.34, 0.05, 0.2, STEEL, 0.45, LEDGE + 0.07, -0.44)
    b.in(0.45, 0, -0.44, 0, () => bundles(b, 3, LEDGE + 0.12, 0.2, 0.06))
    slips(b, 3, LEDGE + 0.055, 1.2, 0.1)
  },
  // One that was shut before the rest: its blind is down behind the glass.
  tellerShut: (b, w, d) => {
    teller(b, w, d)
    box(b, w - 0.2, PLATE.to - LEDGE - 0.1, 0.02, NAVY, 0, LEDGE + 0.05, 0.02)
    for (let y = 0; y < 8; y++) box(b, w - 0.2, 0.012, 0.03, '#2d4372', 0, LEDGE + 0.14 + y * 0.12, 0.025)
    box(b, 0.34, 0.16, 0.03, WHITE, 0, LEDGE + 0.06, 0.32)
    box(b, 0.26, 0.03, 0.01, RED, 0, LEDGE + 0.13, 0.336)
  },
  // Behind the tellers: drawers, what counts notes, what prints.
  backCounter: (b, w, d) => {
    box(b, w, 0.86, d - 0.3, PALE, 0, 0, -0.1)
    box(b, w, 0.04, d - 0.24, STONE, 0, 0.86, -0.1)
    const n = Math.round(w / 0.75)
    for (let i = 0; i < n; i++) for (const y of [0.1, 0.36, 0.6]) if (b.rnd() < 0.9) box(b, w / n - 0.05, 0.22, 0.02, WHITE, -w / 2 + (w / n) * (i + 0.5), y, d / 2 - 0.24)
    for (const x of [-w / 2 + 0.6, 0.4]) {
      box(b, 0.32, 0.2, 0.3, PALE, x, 0.9, -0.1)
      b.part('box', BLACK, x, 1.13, -0.04, 0.26, 0.03, 0.2, 0.5, 0, 0, 0, 0)
      box(b, 0.2, 0.03, 0.12, '#8aa37a', x, 0.94, 0.09)
    }
    box(b, 0.5, 0.32, 0.4, '#8d9499', w / 2 - 0.6, 0.9, -0.1)
    box(b, 0.36, 0.02, 0.28, WHITE, w / 2 - 0.6, 1.22, -0.06)
    b.in(-0.6, 0, 0, 0, () => slips(b, 7, 0.905, 1, 0.4))
  },
  gate: (b, w, d) => b.in(-w / 2, 0, d * 0.1, -1.05, () => (box(b, w - 0.15, 0.85, 0.05, OAK, w / 2, 0.1, 0), box(b, w - 0.15, 0.05, 0.08, STONE, w / 2, 0.95, 0))),
  locker: (b, w, d) => {
    const n = Math.round(w * 2)
    box(b, w, 1.9, d - 0.35, STEEL_DARK, 0, 0, -0.1)
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w / n) * (i + 0.5)
      box(b, w / n - 0.04, 1.8, 0.025, '#5b6a86', x, 0.05, d / 2 - 0.26)
      for (const y of [1.5, 1.58, 1.66]) box(b, 0.22, 0.015, 0.012, BLACK, x, y, d / 2 - 0.244)
      box(b, 0.03, 0.12, 0.03, STEEL, x + 0.15, 0.95, d / 2 - 0.24)
    }
  },

  // ── The vault ──
  deposit: deposit('#7d868c', '#b9c0c4'),
  safe,
  cart,
  notes,
  // A plate of steel as thick as a hand is long, swung out on its hinges: its bolts drawn, its wheel, its two dials.
  vaultDoor: (b, w, d) => b.in(w / 2, 0, -d / 2 + 0.12, 0.12, () => {
    const [W, H, T] = [w - 0.1, 2.2, 0.3]
    box(b, W, H, T, '#8f989e', -W / 2, 0.06, 0)
    box(b, W - 0.16, H - 0.16, 0.05, '#b4bcc1', -W / 2, 0.14, T / 2 + 0.02)
    box(b, W - 0.6, H - 0.7, 0.04, '#7b858c', -W / 2, 0.4, T / 2 + 0.06)
    for (let i = 0; i < 6; i++) b.part('tube', STEEL, -W - 0.05, 0.35 + i * 0.33, 0, 0.055, 0.2, 0.055, 0, 0, Math.PI / 2)
    for (const y of [0.45, 1.1, 1.75]) (box(b, W - 0.66, 0.06, 0.05, '#c9cfd2', -W / 2, y, T / 2 + 0.09))
    box(b, 0.07, 1.4, 0.05, '#c9cfd2', -W / 2, 0.42, T / 2 + 0.12)
    for (let i = 0; i < 4; i++) b.beam([-W / 2 - Math.cos(i * 0.785) * 0.26, 1.13 - Math.sin(i * 0.785) * 0.26, T / 2 + 0.2], [-W / 2 + Math.cos(i * 0.785) * 0.26, 1.13 + Math.sin(i * 0.785) * 0.26, T / 2 + 0.2], 0.035, STEEL)
    b.tube(BLACK, -W / 2, 1.13, T / 2 + 0.2, 0.08, 0.08, Math.PI / 2)
    for (const y of [0.4, 1.8]) box(b, 0.16, 0.26, T + 0.12, STEEL_DARK, 0.02, y, 0)
  }),
  vaultTable: (b, w, d) => {
    box(b, w - 0.3, 0.05, d - 0.2, STEEL, 0, 0.88, 0)
    for (const x of [-1, 1]) box(b, 0.06, 0.88, d - 0.3, STEEL_DARK, x * (w / 2 - 0.25), 0, 0)
    // (Boxes drawn out and turned over there.)
    for (const x of [-0.5, 0.15]) b.in(x, 0.93, 0, b.span(-0.4, 0.4), () => (box(b, 0.26, 0.1, 0.5, '#8a9398', 0, 0, 0), box(b, 0.22, 0.012, 0.46, BLACK, 0, 0.095, 0)))
    b.in(0.6, 0, 0, 0, () => slips(b, 4, 0.935, 0.2, 0.3))
  },

  // ── Where one waits, and writes ──
  machines: (b, w, d) => {
    machines(b, w, d, { wall: '#d9dbda', face: '#3c4753', band: NAVY, glow: '#cfe4ff', forced: 2 })
    write(b, WHITE, { text: 'ATM', high: 0.2, thick: 0.2 }, -w / 2 + 0.55, 1.86, d / 2 - 0.25)
  },
  rails: (b, w) => rails(b, w, NAVY),
  railDown: (b) => railDown(b, NAVY),
  // Long and round at its ends, high enough to stand at; blue chairs round it.
  highTable: (b, w, d) => {
    const [L, W, y] = [w - 0.9, 0.9, 1.02]
    box(b, L - W, 0.06, W, WHITE, 0, y, 0)
    for (const s of [-1, 1]) (disc(b, WHITE, (s * (L - W)) / 2, y, 0, W / 2, 0.06), b.tube(PALE, (s * (L - W)) / 2, y / 2, 0, 0.11, y), b.tube(PALE, (s * (L - W)) / 2, 0.02, 0, 0.32, 0.04))
    slips(b, 9, y + 0.065, L - W, 0.5)
    for (const x of [-0.6, 0.7]) (box(b, 0.26, 0.16, 0.16, NAVY, x, y + 0.06, 0), b.beam([x + 0.2, y + 0.07, 0.1], [x + 0.36, y + 0.07, 0.16], 0.014, BLACK))
    for (const s of [-1, 1]) for (const x of [-0.75, 0.25]) if (b.rnd() < 0.85) b.in(x, 0, s * (d / 2 - 0.22), (s > 0 ? Math.PI : 0) + b.span(-0.4, 0.4), () => {
      for (const u of [-1, 1]) for (const v of [-1, 1]) b.beam([u * 0.2, 0, v * 0.2], [u * 0.15, 0.7, v * 0.15], 0.03, STEEL_DARK)
      box(b, 0.42, 0.07, 0.4, SEAT, 0, 0.7, 0)
      b.part('box', SEAT, 0, 0.94, -0.18, 0.42, 0.34, 0.05, -0.12, 0, 0, 0, 0)
    })
  },
  armchair: (b, _w, _d, f) => armchair(b, (f.x + f.z) % 3 ? '#d3d4d0' : '#8d949b', STEEL_DARK),
  loungeTable: (b) => {
    disc(b, OAK, 0, 0.4, 0, 0.42, 0.05)
    b.tube(STEEL_DARK, 0, 0.2, 0, 0.05, 0.4)
    b.tube(STEEL_DARK, 0, 0.02, 0, 0.25, 0.03)
    slips(b, 4, 0.45, 0.4, 0.4)
  },
  rug: (b, w, d) => {
    box(b, w, 0.012, d, '#7f8893', 0, 0, 0)
    for (let i = 0; i < 5; i++) box(b, w - 0.3, 0.014, 0.14, i % 2 ? '#a9b0b6' : NAVY, 0, 0, -d / 2 + (d / 5) * (i + 0.5))
  },
  welcome: (b, w, d) => {
    box(b, w - 0.4, 1, d - 0.45, WHITE, 0, 0, 0)
    box(b, w - 0.3, 0.05, d - 0.3, STONE, 0, 1, 0)
    box(b, w - 0.4, 0.14, 0.02, RED, 0, 0.72, d / 2 - 0.21)
    screen(b, 0.3, 1.05, -0.05, Math.PI - 0.3)
    slips(b, 4, 1.055, 1, 0.3)
  },
  pot: (b) => {
    b.part('box', PALE, 0, 0.26, 0, 0.46, 0.52, 0.46, 0, 0, 0, 0, 0)
    for (let i = 0; i < 12; i++) b.beam([0, 0.5, 0], [Math.cos(i * 0.55) * b.span(0.15, 0.42), b.span(0.85, 1.45), Math.sin(i * 0.55) * b.span(0.15, 0.42)], 0.06, b.pick(GREEN))
  },
  bags: (b, w, d) => {
    for (let up = 0; up < 3; up++) for (let i = 0; i < w * 2 - (up % 2); i++) b.part('rock', b.pick(['#a89468', '#9a8659', '#b5a277']), -w / 2 + 0.25 + (up % 2) * 0.25 + i * 0.5, 0.12 + up * 0.2, 0, 0.28, 0.14, d * 0.32, 0, b.span(-0.1, 0.1))
  },

  // ── The rooms of glass ──
  glassFront: (b, w) => {
    const n = Math.max(1, Math.round(w / 2))
    for (let i = 0; i <= n; i++) box(b, 0.06, 2.3, 0.08, STEEL, -w / 2 + 0.03 + ((w - 0.06) * i) / n, 0, 0)
    for (const y of [0, 2.26]) box(b, w, 0.06, 0.08, STEEL, 0, y, 0)
    // (What keeps one from walking into it.)
    box(b, w - 0.1, 0.05, 0.03, RED, 0, 1.2, 0)
  },
  meeting: (b, w, d) => {
    const [L, W] = [w - 1.1, 0.95]
    box(b, L, 0.05, W, WHITE, 0, 0.72, 0)
    for (const x of [-1, 1]) box(b, 0.08, 0.72, W - 0.2, STEEL_DARK, x * (L / 2 - 0.3), 0, 0)
    slips(b, 8, 0.775, L - 0.5, 0.6)
    for (const s of [-1, 1]) for (const x of [-0.75, 0.75]) b.in(x + b.span(-0.1, 0.1), 0, s * (d / 2 - 0.2), (s > 0 ? Math.PI : 0) + b.span(-0.5, 0.5), () => deskChair(b, NAVY))
  },
  desk: (b, w, d) => {
    box(b, w - 0.05, 0.05, d - 0.2, OAK, 0, 0.72, 0)
    box(b, 0.42, 0.72, d - 0.3, WHITE, w / 2 - 0.3, 0, 0)
    for (const y of [0.1, 0.3, 0.5]) box(b, 0.36, 0.17, 0.02, PALE, w / 2 - 0.3, y, -d / 2 + 0.13)
    box(b, 0.05, 0.72, d - 0.3, WHITE, -w / 2 + 0.08, 0, 0)
    box(b, w - 0.5, 0.45, 0.02, WHITE, -0.15, 0.25, d / 2 - 0.2)
    screen(b, -0.35, 0.77, -0.05, Math.PI + b.span(-0.6, 0.6))
    box(b, 0.38, 0.02, 0.13, BLACK, -0.3, 0.77, -0.3)
    box(b, 0.24, 0.09, 0.02, NAVY, 0.3, 0.77, 0.25)
    slips(b, 6, 0.775, w - 0.7, d - 0.45)
  },
  deskChair: (b) => deskChair(b, BLACK),
  guestChair: (b) => {
    for (const x of [-1, 1]) (b.beam([x * 0.22, 0.02, 0.24], [x * 0.22, 0.44, 0.2], 0.03, STEEL), b.beam([x * 0.22, 0.02, 0.24], [x * 0.22, 0.02, -0.24], 0.03, STEEL))
    box(b, 0.46, 0.07, 0.46, SEAT, 0, 0.44, 0)
    b.part('box', SEAT, 0, 0.74, -0.22, 0.46, 0.46, 0.05, -0.12, 0, 0, 0, 0)
  },
  credenza: (b, w, d) => {
    box(b, w, 0.72, d - 0.45, OAK, 0, 0, -0.2)
    for (let x = -w / 2 + 0.5; x < w / 2; x += 1) box(b, 0.94, 0.62, 0.02, WHITE, x, 0.05, d / 2 - 0.41)
    for (let i = 0; i < w * 4; i++) if (b.rnd() < 0.75) b.box(0.07, b.span(0.26, 0.32), 0.24, b.pick([NAVY, WHITE, RED, '#7f8893']), -w / 2 + 0.3 + i * 0.12, 0.72, -0.2, 0, 0.05)
  },
}

/** A picture as wide as a wall: bands of colour, one over another. */
const picture = (w: number, h: number, tones: readonly string[]) => (b: Builder) => {
  box(b, w + 0.08, h + 0.08, 0.03, WHITE, 0, 0.76, 0.015)
  let x = -w / 2
  for (let i = 0; x < w / 2 - 0.05; i++) {
    const wide = Math.min(w / 2 - x, 0.3 + ((i * 37) % 11) * 0.07)
    const low = ((i * 53) % 7) * 0.12
    box(b, wide, h, 0.02, tones[(i * 3) % tones.length], x + wide / 2, 0.8, 0.04)
    box(b, wide, h * 0.34, 0.02, tones[(i * 3 + 1) % tones.length], x + wide / 2, 0.8 + low, 0.05)
    x += wide
  }
}
const telly = (b: Builder, w: number, glow?: string) => {
  box(b, w, w * 0.56, 0.05, BLACK, 0, 1.2, 0.03)
  if (glow) (light(b, w - 0.06, w * 0.56 - 0.06, 0.01, glow, 0, 1.23, 0.06, 0.5), box(b, w * 0.4, 0.1, 0.01, WHITE, -w * 0.2, 1.4, 0.068), box(b, w * 0.55, 0.05, 0.01, WHITE, -w * 0.13, 1.32, 0.068))
}

export const BANK_LOOK: Omit<RoomLook, 'more'> = {
  floor: CARPET,
  wall: '#dcdcd6',
  trim: '#444a50',
  cap: '#aeb3b4',
  // (Stone from the way in to the counter, and in the vault.)
  laid: laidIn([{ at: [21, 0, 30, 7], c: '#8d9397', by: 0.03 }, { at: [6, 12, 18, 16], c: '#b9b8b1', by: 0.03, each: 2 }, { at: [8, 5, 20, 7], c: '#b9b8b1', by: 0.03, each: 2 }], { c: CARPET, by: 0.05, each: 2 }),
  fixture: (b, f, w, d) => BANK[f.kind]?.(b, w, d, f),
  hung: [
    // Behind the tellers: navy from floor to ceiling, the bank's name on it, and a screen of red.
    { side: 'north', at: 14, model: (b) => {
      box(b, 12.6, 2.9, 0.03, NAVY, 0, 0.1, 0.015)
      const line = { text: givenName('bank') ?? nameOf('Bank of America'), thick: 0.18 }
      // (No longer than there is room for beside the screen.)
      write(b, WHITE, { ...line, high: Math.min(0.42, 8.6 / widthOf({ ...line, high: 1, y: 0 })) }, -1.6, 2.15, 0.02)
      b.in(4.7, 0.35, 0.02, 0, () => telly(b, 1.7, RED))
    } },
    { side: 'north', at: 3.5, model: picture(2.6, 1.3, [NAVY, SEAT, '#cfd8df', RED]) },
    { side: 'west', at: 11.5, model: picture(5, 1.7, ['#d98a3d', SEAT, '#e3c35b', RED, '#5f9a8a', NAVY]) },
    { side: 'west', at: 3, model: windowOf(3, STONE) },
    { side: 'east', at: 9, model: (b) => telly(b, 1.8) },
    { side: 'east', at: 14, model: windowOf(2.4, STONE) },
    { side: 'south', at: 3, model: windowOf(3.4, STONE) },
    { side: 'south', at: 9.5, model: windowOf(3.6, STONE, true) },
    { side: 'south', at: 19, model: windowOf(2.6, STONE, true) },
    { side: 'south', at: 26, model: windowOf(4.4, STONE) },
  ],
  clear: glassOf({
    till: (b, w, _d, f) => {
      // (One plate has been broken in.)
      if (f.x === 12) return box(b, 0.5, 0.45, 0.04, GLASS, -w / 2 + 0.3, PLATE.from, PLATE.z)
      box(b, w - 0.1, PLATE.to - PLATE.from - 0.12, 0.04, GLASS, 0, PLATE.from + 0.12, PLATE.z)
    },
    tellerShut: (b, w) => box(b, w - 0.1, PLATE.to - PLATE.from - 0.12, 0.04, GLASS, 0, PLATE.from + 0.12, PLATE.z),
    glassFront: (b, w) => box(b, w - 0.1, 2.2, 0.03, GLASS, 0, 0.06, 0),
  }),
  lamps: [[13, 2.7, 9], [13.5, 2.6, 2.6], [3.5, 2.7, 11], [25.5, 2.6, 3], [25.5, 2.7, 11.5], [12, 2.6, 14]],
}
/** One of its own there is a model for. */
export const isOfBank = (kind: string) => kind in BANK
