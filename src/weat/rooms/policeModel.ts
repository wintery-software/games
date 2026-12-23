// What stands in the police station (rooms/sites.ts), after the department's own tour of 601 El Camino Real: the lobby
// of slate and cherry wood with its arched desk and stairs, dispatch, the briefing room, the cells, the motor officers'
// garage and the gym. Each a model of its real size (m), its foot on the floor under its middle and its front to +z.

import type { Builder } from '../model'
import type { RoomLook } from '../roomModel'
import type { RoomPlan } from '../rooms'
import { write } from '../signs'

const STEEL = '#8b959d'
const STEEL_DARK = '#454d55'
const DARK = '#22262b'
const WHITE = '#e4e5e1'
const CREAM = '#d8d1bf'
const CHERRY = '#7c3a26'
const CHERRY_DARK = '#5f2a1c'
const TEAL = '#24565e'
const TEAL_LIGHT = '#33707a'
const NAVY = '#23354f'
const BLUE = '#2c4f97'
const GLASS = '#9db8bf'
const SCREEN = '#2d4a60'
const LIT = '#5f9fc6'
const GREEN = '#4c7f63'
const GOLD = '#c8a14a'
const LANTERN = '#ffe2b0'

type Make = (b: Builder, w: number, d: number) => void

const screen = (b: Builder, x: number, y: number, z: number, w: number, turn = 0) =>
  b.in(x, y, z, turn, () => {
    b.box(0.2, 0.02, 0.16, DARK, 0, 0, 0, 0, 0)
    b.box(0.04, 0.16, 0.03, DARK, 0, 0.02, -0.02, 0, 0)
    b.box(w, w * 0.6, 0.035, DARK, 0, 0.12, 0, 0, 0)
    const isLit = b.rnd() < 0.3
    b.part('box', isLit ? LIT : SCREEN, 0, 0.12 + w * 0.3, 0.02, w - 0.04, w * 0.6 - 0.04, 0.006, 0, 0, 0, isLit ? 0.5 : 0, 0)
  })
const papers = (b: Builder, n: number, y: number, w: number, d: number) => {
  for (let i = 0; i < n; i++) b.box(0.2, 0.005, 0.28, WHITE, b.span(-w / 2, w / 2), y + i * 0.002, b.span(-d / 2, d / 2), b.span(-1, 1), 0.03)
}
/** An office chair, facing −z when `turn` is 0. */
const chair = (b: Builder, x: number, z: number, turn: number, tone = DARK) =>
  b.in(x, 0, z, turn, () => {
    for (let i = 0; i < 5; i++) b.beam([0, 0.06, 0], [Math.cos(i * 1.256) * 0.27, 0.05, Math.sin(i * 1.256) * 0.27], 0.04, STEEL_DARK)
    b.box(0.05, 0.38, 0.05, STEEL_DARK, 0, 0.06, 0, 0, 0)
    b.box(0.46, 0.08, 0.46, tone, 0, 0.44, 0, 0, 0)
    b.part('box', tone, 0, 0.82, 0.22, 0.44, 0.56, 0.06, 0.12)
  })
/** Tall doors in a row, `n` across. */
const row = (b: Builder, w: number, d: number, h: number, n: number, body: string, front: string) => {
  b.box(w - 0.04, h, d - 0.2, body, 0, 0, -0.08, 0, 0)
  const each = (w - 0.08) / n
  for (let i = 0; i < n; i++) {
    const [x, z] = [-w / 2 + 0.04 + each * (i + 0.5), d / 2 - 0.17]
    if (b.rnd() < 0.14) {
      b.box(each - 0.06, h - 0.14, 0.02, DARK, x, 0.07, z, 0, 0)
      b.in(x - each / 2 + 0.03, 0, z + 0.01, -1.1, () => b.box(each - 0.05, h - 0.1, 0.03, front, (each - 0.05) / 2, 0.05, 0, 0, 0))
      continue
    }
    b.box(each - 0.03, h - 0.08, 0.03, front, x, 0.05, z, 0, 0.03)
    for (const y of [h * 0.8, h * 0.85]) b.box(each * 0.5, 0.018, 0.012, DARK, x, y, z + 0.018, 0, 0)
    b.box(0.03, 0.14, 0.03, STEEL, x + each * 0.34, h * 0.48, z + 0.025, 0, 0)
  }
}
/** A flag on a pole with a gilt spear; `bands` from its top down. */
const flag = (b: Builder, x: number, bands: readonly string[], extra?: () => void) =>
  b.in(x, 0, 0, 0, () => {
    b.tube(GOLD, 0, 0.04, 0, 0.17, 0.08)
    b.tube('#9a6b3b', 0, 1.2, 0, 0.018, 2.3)
    b.part('cone', GOLD, 0, 2.42, 0, 0.04, 0.16, 0.04)
    // (It hangs in folds from the pole.)
    for (const [i, c] of bands.entries()) for (let k = 0; k < 4; k++) b.box(0.1, 1.15 / bands.length, 0.05, c, 0.07 + k * 0.085, 2.2 - ((i + 1) * 1.15) / bands.length - k * 0.1, k % 2 ? 0.03 : -0.02, k % 2 ? 0.5 : -0.5, 0.02)
    extra?.()
  })
const STRIPES = Array.from({ length: 9 }, (_, i) => (i % 2 ? WHITE : '#a5303a'))

/** Flat on a wall: a frame, and what is in it. */
const framed = (b: Builder, x: number, y: number, w: number, h: number, inside: string, frame = DARK) => {
  b.box(w, h, 0.03, frame, x, y, 0.015, 0, 0)
  b.box(w - 0.08, h - 0.08, 0.01, inside, x, y + 0.04, 0.034, 0, 0)
}
/** The department's star, of seven points. */
const star = (b: Builder, x: number, y: number, z: number, r: number, c = STEEL) => {
  const at: number[] = []
  const point = (i: number) => { const [a, far] = [Math.PI / 2 + (i * Math.PI) / 7, i % 2 ? r * 0.52 : r]; return [x + Math.cos(a) * far, y + Math.sin(a) * far, z] }
  for (let i = 0; i < 14; i++) at.push(x, y, z, ...point(i), ...point(i + 1))
  b.faces(c, at, at.map((_, i) => (i % 3 === 2 ? 1 : 0)))
  b.part('tube', NAVY, x, y, z, r * 0.36, 0.012, r * 0.36, Math.PI / 2)
}
/** The nation's flag on a wall, `w` wide. */
const stars = (b: Builder, x: number, y: number, w: number) => {
  const h = w * 0.56
  for (const [i, c] of STRIPES.entries()) b.box(w, h / 9, 0.012, c, x, y + h - ((i + 1) * h) / 9, 0.012, 0, 0)
  b.box(w * 0.4, (h * 5) / 9, 0.014, NAVY, x - w * 0.3, y + (h * 4) / 9, 0.014, 0, 0)
  for (let i = 0; i < 4; i++) for (let k = 0; k < 3; k++) b.box(w * 0.025, w * 0.025, 0.006, WHITE, x - w * 0.46 + i * w * 0.105, y + h * 0.52 + k * h * 0.14, 0.024, 0, 0)
}

export const POLICE: Record<string, Make> = {
  // ── The lobby ──
  // The desk one comes to, in its arch: cherry panels, a stone top, glass, and the shutter half down behind it.
  reception: (b, w, d) => {
    const n = 6
    b.box(w, 1.02, d - 0.24, CHERRY, 0, 0, 0, 0, 0)
    for (let i = 0; i < n; i++) b.box(w / n - 0.14, 0.7, 0.03, CHERRY_DARK, -w / 2 + (w / n) * (i + 0.5), 0.16, d / 2 - 0.11, 0, 0)
    b.box(w + 0.06, 0.06, d + 0.1, '#3d3f41', 0, 1.02, 0, 0, 0)
    for (const s of [-1, 1]) b.box(0.46, 2.75, 0.5, CREAM, s * (w / 2 - 0.23), 0, 0, 0, 0)
    // The arch, in short straight stones; its middle is highest.
    const [span, rise, steps] = [w / 2 - 0.4, 0.62, 12]
    const over = (t: number) => 2.05 + rise * Math.sqrt(Math.max(0, 1 - t * t))
    for (let i = 0; i < steps; i++) {
      const [t, next] = [-1 + (2 * i) / steps, -1 + (2 * (i + 1)) / steps]
      b.beam([t * span, over(t), 0], [next * span, over(next), 0], 0.2, WHITE)
      const low = Math.min(over(t), over(next))
      b.box((span * 2) / steps + 0.01, 3 - low, 0.3, CREAM, ((t + next) / 2) * span, low, -0.02, 0, 0)
    }
    b.box(w, 0.1, 0.42, CHERRY, 0, 3, 0, 0, 0)
    // (Glass with openings to speak through; one pane is out.)
    for (let i = 1; i < 6; i++) b.box(0.035, 1.3, 0.05, TEAL, -span + (span / 3) * i, 1.08, -0.1, 0, 0)
    for (const i of [0, 1, 3, 5]) b.box(span / 3 - 0.06, 0.035, 0.03, TEAL, -span + (span / 3) * (i + 0.5), 1.36, -0.1, 0, 0)
    for (const y of [2.12, 2.02, 1.92]) b.box(span * 0.66, 0.09, 0.03, '#a9adac', -span * 0.62, y, -0.2, 0, 0)
    screen(b, 1.1, 1.08, -0.3, 0.46, Math.PI + 0.2)
    papers(b, 5, 1.085, w * 0.5, 0.3)
    b.box(0.3, 0.02, 0.22, '#b7a98a', -1.9, 1.08, 0.2, 0.2, 0)
    write(b, NAVY, { text: 'SANTA CLARA POLICE', high: 0.2, thick: 0.2 }, 0, 2.73, 0.14)
  },
  // Two flights up to the other floors, shut off at the first landing.
  stairs: (b, w, d) => {
    const n = 11
    for (let i = 0; i < n; i++) {
      const z = d / 2 - 0.2 - (i * (d - 0.3)) / n
      b.box(w - 0.5, 0.06, (d - 0.3) / n + 0.04, '#4a5054', 0, (i + 1) * 0.17, z, 0, 0)
      b.box(w - 0.5, 0.16, 0.03, '#5c6367', 0, i * 0.17 + 0.03, z + (d - 0.3) / n / 2, 0, 0)
    }
    for (const s of [-1, 1]) {
      const x = s * (w / 2 - 0.2)
      const [a, e] = [[x, 0.12, d / 2 - 0.1], [x, n * 0.17 + 0.12, -d / 2 + 0.2]]
      b.beam(a, e, 0.12, TEAL)
      b.beam([x, 1.0, d / 2 - 0.1], [x, n * 0.17 + 1.0, -d / 2 + 0.2], 0.07, CHERRY)
      for (let i = 0; i <= 12; i++) {
        const [y, z] = [0.12 + (i / 12) * n * 0.17, d / 2 - 0.1 - (i / 12) * (d - 0.3)]
        b.box(0.025, 0.86, 0.025, TEAL_LIGHT, x, y, z, 0, 0)
      }
      b.box(0.1, 1.15, 0.1, TEAL, x, 0, d / 2 - 0.08, 0, 0)
    }
    b.beam([-w / 2 + 0.2, 0.95, d / 2 - 0.05], [w / 2 - 0.2, 0.55, d / 2 - 0.05], 0.06, '#d9b13a')
    b.beam([-w / 2 + 0.2, 0.55, d / 2 - 0.03], [w / 2 - 0.2, 0.95, d / 2 - 0.03], 0.06, '#d9b13a')
  },
  // A square column: cherry to the hip, plaster over it, a paper lantern on two sides.
  pillar: (b, w, d) => {
    b.box(w - 0.16, 0.95, d - 0.16, CHERRY, 0, 0, 0, 0, 0)
    b.box(w - 0.06, 0.07, d - 0.06, CHERRY_DARK, 0, 0.95, 0, 0, 0)
    b.box(w - 0.3, 1.85, d - 0.3, CREAM, 0, 1.02, 0, 0, 0)
    for (const s of [-1, 1]) {
      b.box(0.05, 0.6, 0.28, DARK, s * (w / 2 - 0.13), 1.65, 0, 0, 0)
      b.part('box', LANTERN, s * (w / 2 - 0.08), 1.95, 0, 0.08, 0.52, 0.22, 0, 0, 0, 1.3, 0)
    }
    b.part('box', LANTERN, 0, 1.95, d / 2 - 0.08, 0.22, 0.52, 0.08, 0, 0, 0, 1.3, 0)
  },
  flags: (b, w) => {
    flag(b, -w / 4, STRIPES)
    flag(b, w / 4, [WHITE, WHITE, WHITE, WHITE, '#a5303a'], () => b.box(0.18, 0.1, 0.02, '#7a5a3a', 0.14, 1.75, 0.07, 0.3, 0))
  },
  // Posts with a belt between them, one knocked over.
  stanchions: (b, w) => {
    const n = Math.round(w)
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + 0.3 + (i * (w - 0.6)) / (n - 1)
      if (i === n - 1) {
        b.tube(STEEL_DARK, x, 0.17, 0.2, 0.16, 0.04, Math.PI / 2)
        b.beam([x, 0.05, 0.2], [x + 0.1, 0.05, -0.7], 0.05, STEEL)
        continue
      }
      b.tube(STEEL_DARK, x, 0.02, 0, 0.17, 0.04)
      b.tube(STEEL, x, 0.5, 0, 0.03, 0.95)
      if (i < n - 2) b.box((w - 0.6) / (n - 1), 0.06, 0.012, NAVY, x + (w - 0.6) / (n - 1) / 2, 0.86, 0, 0, 0)
    }
  },
  bench: (b, w, d) => {
    b.box(w - 0.1, 0.07, d * 0.52, CHERRY, 0, 0.43, 0, 0, 0)
    b.box(w - 0.1, 0.4, 0.06, CHERRY, 0, 0.55, -d * 0.26, 0, 0)
    for (const x of [-1, 1]) b.box(0.08, 0.43, d * 0.46, CHERRY_DARK, x * (w / 2 - 0.3), 0, 0, 0, 0)
  },

  // ── Dispatch and the offices ──
  // One dispatcher's place: a desk that goes round, two rows of screens on it, and the chair pushed back.
  console: (b, w, d) => {
    const y = 0.74
    b.box(w - 0.1, 0.05, 0.85, '#6d655a', 0, y, -d / 2 + 0.5, 0, 0)
    for (const s of [-1, 1]) {
      b.in(s * (w / 2 - 0.36), 0, 0.1, s * -0.35, () => b.box(0.62, 0.05, 1.2, '#6d655a', 0, y, 0, 0, 0))
      b.box(0.06, y, 1.4, DARK, s * (w / 2 - 0.1), 0, -d / 2 + 0.85, 0, 0)
    }
    b.box(w - 0.1, 0.95, 0.06, STEEL_DARK, 0, 0, -d / 2 + 0.08, 0, 0)
    for (const [i, x] of [-0.96, -0.32, 0.32, 0.96].entries()) screen(b, x, y + 0.05, -d / 2 + 0.42 + Math.abs(i - 1.5) * 0.12, 0.58, -x * 0.35)
    for (const x of [-0.64, 0, 0.64]) (b.box(0.04, 0.5, 0.04, DARK, x, y + 0.05, -d / 2 + 0.24, 0, 0), screen(b, x, y + 0.45, -d / 2 + 0.26, 0.58, -x * 0.25))
    b.box(0.46, 0.03, 0.17, DARK, 0, y + 0.05, -d / 2 + 0.75, 0.05, 0)
    papers(b, 3, y + 0.05, w - 0.8, 0.3)
    chair(b, b.span(-0.4, 0.4), d / 2 - 0.45, b.span(-0.7, 0.7))
  },
  // The table in the middle, that has the sweets on it.
  island: (b, w, d) => {
    b.box(w - 0.2, 0.86, d - 0.3, '#5b554c', 0, 0, 0, 0, 0)
    b.box(w, 0.05, d - 0.1, '#cfc6b3', 0, 0.86, 0, 0, 0)
    for (const [i, c] of [WHITE, '#d98a3a', WHITE, '#8fb0b8', '#b8423a'].entries()) (b.tube(c, -w / 2 + 0.4 + i * 0.32, 1.02, b.span(-0.12, 0.12), 0.1, 0.22), b.tube(i % 2 ? '#a02c2c' : WHITE, -w / 2 + 0.4 + i * 0.32, 1.15, b.span(-0.12, 0.12), 0.08, 0.04))
    b.box(0.34, 0.05, 0.24, BLUE, w / 2 - 0.45, 0.91, 0, 0.3, 0)
  },
  // An officer's desk behind low blue screens.
  desk: (b, w, d) => {
    b.box(w - 0.06, 0.05, d - 0.2, '#b9b1a1', 0, 0.71, 0.05, 0, 0)
    b.box(w, 1.15, 0.06, '#5d6f86', 0, 0, -d / 2 + 0.08, 0, 0)
    b.box(w + 0.02, 0.04, 0.08, STEEL_DARK, 0, 1.15, -d / 2 + 0.08, 0, 0)
    for (const s of [-1, 1]) b.box(0.05, 0.95, d - 0.25, '#5d6f86', s * (w / 2 - 0.03), 0, 0, 0, 0)
    b.box(0.4, 0.68, d - 0.32, STEEL, w / 2 - 0.3, 0.02, 0.05, 0, 0)
    for (const y of [0.08, 0.3, 0.5]) b.box(0.36, 0.17, 0.02, '#a9b1b7', w / 2 - 0.3, y, d / 2 - 0.1, 0, 0.03)
    screen(b, -0.35, 0.76, -0.12, 0.52, 0.2)
    screen(b, 0.25, 0.76, -0.14, 0.52, -0.25)
    papers(b, 5, 0.762, w - 0.6, 0.3)
  },
  // Files in beige steel, and papers pulled from them.
  cabinets: (b, w, d) => {
    const n = Math.round(w * 2)
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + (w / n) * (i + 0.5)
      const h = 1.32
      b.box(w / n - 0.02, h, d - 0.35, '#c4b99f', x, 0, -0.1, 0, 0.02)
      for (let k = 0; k < 4; k++) {
        const out = b.rnd() < 0.12 ? 0.3 : 0
        b.box(w / n - 0.05, h / 4 - 0.03, 0.03 + out, '#d1c7ae', x, 0.02 + (k * h) / 4, d / 2 - 0.26 + out / 2, 0, 0.02)
        b.box(0.12, 0.025, 0.03, STEEL_DARK, x, 0.2 + (k * h) / 4, d / 2 - 0.23 + out, 0, 0)
      }
    }
    for (let i = 0; i < w; i++) b.box(b.span(0.3, 0.42), b.span(0.12, 0.3), 0.3, b.pick(['#a98552', WHITE, '#8a5a4a']), -w / 2 + i + 0.5, 1.32, -0.1, b.span(-0.2, 0.2))
  },
  copier: (b) => {
    b.box(0.7, 0.9, 0.62, '#c9ccc8', 0, 0, 0, 0, 0)
    b.box(0.72, 0.16, 0.64, '#3f454a', 0, 0.9, 0, 0, 0)
    for (const y of [0.12, 0.34, 0.56]) b.box(0.6, 0.18, 0.02, '#b3b7b4', 0, y, 0.32, 0, 0)
    b.box(0.3, 0.02, 0.3, WHITE, 0, 1.06, 0, 0.2, 0)
  },
  chargers: (b, w, d) => {
    b.box(w - 0.1, 0.9, d - 0.35, CHERRY, 0, 0, -0.1, 0, 0)
    b.box(w, 0.05, d - 0.25, '#3d3f41', 0, 0.9, -0.1, 0, 0)
    for (let i = 0; i < w * 5; i++) {
      const x = -w / 2 + 0.2 + i * 0.19
      if (x > w / 2 - 0.15) break
      b.box(0.13, 0.08, 0.16, DARK, x, 0.95, -0.1, 0, 0)
      if (b.rnd() < 0.6) (b.box(0.065, 0.2, 0.045, DARK, x, 1, -0.1, 0, 0), b.tube(DARK, x - 0.02, 1.26, -0.1, 0.01, 0.14))
      b.part('box', b.rnd() < 0.5 ? '#54c06a' : '#c8503c', x, 0.99, -0.015, 0.02, 0.02, 0.01, 0, 0, 0, 0.8, 0)
    }
  },

  // ── The briefing room ──
  briefTable: (b, w, d) => {
    b.box(w - 0.06, 0.05, d * 0.56, WHITE, 0, 0.71, d * 0.18, 0, 0)
    for (const s of [-1, 1]) (b.box(0.05, 0.7, 0.05, STEEL_DARK, s * (w / 2 - 0.25), 0, d * 0.18, 0, 0), b.box(0.05, 0.04, d * 0.5, STEEL_DARK, s * (w / 2 - 0.25), 0, d * 0.18, 0, 0))
    for (const x of [-0.75, 0.75]) if (b.rnd() < 0.8) b.in(x + b.span(-0.12, 0.12), 0, -d / 2 + 0.16 + b.span(0, 0.1), Math.PI + b.span(-0.3, 0.3), () => {
      b.box(0.46, 0.04, 0.42, DARK, 0, 0.43, 0, 0, 0)
      b.part('box', DARK, 0, 0.68, 0.2, 0.46, 0.4, 0.03, 0.12)
      for (const s of [-1, 1]) (b.beam([s * 0.22, 0, 0.2], [s * 0.22, 0.6, 0.18], 0.025, STEEL_DARK), b.beam([s * 0.22, 0, -0.2], [s * 0.22, 0.45, -0.15], 0.025, STEEL_DARK))
    })
    papers(b, 3, 0.762, w - 0.6, 0.2)
  },

  // ── The cells ──
  // A cell's front: a frame of teal steel, bars before its glass.
  cellFront: (b, w) => {
    for (const x of [-w / 2 + 0.06, 0.15, w / 2 - 0.06]) b.box(0.12, 2.35, 0.16, TEAL, x, 0, 0, 0, 0)
    for (const y of [0, 1.05, 2.25]) b.box(w, 0.12, 0.14, TEAL, 0, y, 0, 0, 0)
    for (let x = -w / 2 + 0.35; x < w / 2 - 0.1; x += 0.3) b.box(0.025, 2.2, 0.025, TEAL_LIGHT, x, 0.08, 0, 0, 0)
    b.box(0.09, 0.2, 0.06, STEEL, 0.02, 0.98, 0.09, 0, 0)
    b.box(0.34, 0.12, 0.02, WHITE, -w / 4, 2.25, 0.08, 0, 0)
  },
  // Two beds of concrete, one over the other, a green mattress on each.
  cellBunk: (b, w, d) => {
    for (const y of [0, 1.15]) {
      b.box(w - 0.06, y ? 0.16 : 0.42, d - 0.1, '#b8b2a2', 0, y, 0, 0, 0)
      b.box(w - 0.3, 0.1, d - 0.22, GREEN, 0, y ? 1.31 : 0.42, 0.02, b.span(-0.03, 0.03), 0.02)
    }
    for (const s of [-1, 1]) b.box(0.16, 1.2, d - 0.1, '#b8b2a2', s * (w / 2 - 0.1), 0, 0, 0, 0)
  },
  cellSink: (b) => {
    b.box(0.5, 0.85, 0.42, STEEL, 0, 0, -0.25, 0, 0)
    b.box(0.36, 0.03, 0.28, STEEL_DARK, 0, 0.85, -0.25, 0, 0)
    b.tube(STEEL, 0, 0.22, 0.12, 0.2, 0.42)
    b.tube(DARK, 0, 0.435, 0.12, 0.14, 0.01)
  },
  // Where one is written down: a high counter, a window in its screen, a machine for fingers.
  booking: (b, w, d) => {
    b.box(w, 1.05, d - 0.3, CREAM, 0, 0, 0, 0, 0)
    b.box(w, 0.06, d - 0.1, TEAL, 0, 1.05, 0, 0, 0)
    screen(b, -w / 4, 1.11, -0.1, 0.44, Math.PI)
    b.box(0.34, 0.24, 0.36, STEEL_DARK, w / 4, 1.11, 0, 0.1, 0)
    b.part('box', '#54c06a', w / 4, 1.355, 0.05, 0.18, 0.01, 0.14, 0, 0.1, 0, 0.7, 0)
    papers(b, 4, 1.11, w * 0.4, 0.2)
  },
  // A steel bench with a bar to be cuffed to.
  cuffBench: (b, w, d) => {
    b.box(w - 0.1, 0.06, d * 0.5, STEEL, 0, 0.43, 0, 0, 0)
    for (const s of [-1, 0, 1]) b.box(0.08, 0.43, d * 0.4, STEEL_DARK, s * (w / 2 - 0.3), 0, 0, 0, 0)
    b.beam([-w / 2 + 0.2, 0.66, -d * 0.24], [w / 2 - 0.2, 0.66, -d * 0.24], 0.05, STEEL)
    for (const x of [-0.6, 0.5]) (b.part('tube', STEEL_DARK, x, 0.56, -d * 0.2, 0.05, 0.02, 0.05, Math.PI / 2), b.part('tube', STEEL_DARK, x + 0.09, 0.5, -d * 0.18, 0.05, 0.02, 0.05, Math.PI / 2))
  },

  // ── The garage of the motor officers, and evidence ──
  equipment: (b, w, d) => {
    row(b, w, d, 2.05, w, NAVY, TEAL)
    for (let i = 0; i < w; i++) b.box(0.4, 0.09, 0.012, '#e2c044', -w / 2 + i + 0.5, 1.35, d / 2 - 0.14, 0, 0)
    b.box(w - 0.3, 0.14, 0.4, DARK, 0, 2.05, -0.1, 0, 0)
  },
  locker: (b, w, d) => row(b, w, d, 1.9, Math.round(w * 2.5), '#8d8268', '#a89c7f'),
  // One of the department's BMWs, white over black.
  policeBike: (b, w, d) => {
    const l = 2.1
    for (const s of [-1, 1]) {
      const z = s * (l / 2 - 0.32)
      b.part('tube', '#17191b', 0, 0.32, z, 0.32, 0.15, 0.32, 0, 0, Math.PI / 2)
      b.part('tube', STEEL, 0, 0.32, z, 0.19, 0.16, 0.19, 0, 0, Math.PI / 2)
    }
    const f = l / 2
    b.box(0.34, 0.4, 0.62, DARK, 0, 0.28, 0, 0, 0)
    for (const s of [-1, 1]) (b.box(0.2, 0.2, 0.24, STEEL, s * 0.24, 0.36, 0.1, 0, 0), b.beam([s * 0.09, 0.34, f - 0.32], [s * 0.1, 0.95, f - 0.62], 0.05, STEEL))
    b.part('ball', WHITE, 0, 0.88, 0.18, 0.44, 0.36, 0.7)
    b.part('box', DARK, 0, 0.86, -0.36, 0.32, 0.12, 0.7, 0.05)
    b.part('box', WHITE, 0, 0.92, f - 0.55, 0.52, 0.5, 0.42, -0.35)
    b.part('box', '#fff6dd', 0, 0.86, f - 0.36, 0.2, 0.14, 0.04, -0.35, 0, 0, 0.3, 0)
    b.part('box', GLASS, 0, 1.32, f - 0.68, 0.42, 0.46, 0.02, -0.5)
    b.beam([-0.4, 1.06, f - 0.82], [0.4, 1.06, f - 0.82], 0.04, DARK)
    for (const s of [-1, 1]) {
      b.box(0.2, 0.36, 0.5, WHITE, s * 0.33, 0.48, -f + 0.42, 0, 0)
      b.box(0.21, 0.06, 0.5, NAVY, s * 0.33, 0.62, -f + 0.42, 0, 0)
      b.part('box', s > 0 ? '#c7352c' : '#2c55c7', s * 0.2, 1.02, f - 0.42, 0.09, 0.07, 0.05, 0, 0, 0, 0, 0)
    }
    b.box(0.34, 0.3, 0.32, WHITE, 0, 0.92, -f + 0.3, 0, 0)
    b.box(0.03, 0.42, 0.03, STEEL_DARK, 0, 1.1, -f + 0.12, 0, 0)
    b.part('box', '#2c55c7', 0, 1.54, -f + 0.12, 0.12, 0.06, 0.08)
    b.beam([-0.12, 0.34, -0.05], [-0.34, 0.01, -0.1], 0.03, STEEL_DARK)
  },
  bikeBench: (b, w, d) => {
    b.box(w - 0.06, 0.06, d - 0.2, '#8f6a42', 0, 0.86, 0, 0, 0)
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.07, 0.86, 0.07, STEEL_DARK, x * (w / 2 - 0.12), 0, z * (d / 2 - 0.18), 0, 0)
    b.box(w - 0.2, 0.04, d - 0.35, STEEL_DARK, 0, 0.25, 0, 0, 0)
    b.box(0.42, 0.22, 0.24, '#b23a2e', -w / 2 + 0.5, 0.92, 0, 0.2, 0)
    b.part('ball', WHITE, 0.3, 1.05, 0, 0.28, 0.27, 0.32)
    b.part('box', DARK, 0.3, 1.03, 0.14, 0.2, 0.11, 0.06)
    b.tube('#17191b', w / 2 - 0.45, 1, 0, 0.12, 0.16)
  },
  // A table to pack what was found on: bags, a scale, a roll of tape.
  evidenceTable: (b, w, d) => {
    b.box(w - 0.06, 0.05, d - 0.12, '#c9ccc9', 0, 0.86, 0, 0, 0)
    for (const x of [-1, 1]) b.box(0.06, 0.86, d - 0.25, STEEL_DARK, x * (w / 2 - 0.12), 0, 0, 0, 0)
    for (let i = 0; i < 5; i++) b.box(0.24, 0.015, 0.3, b.pick(['#b89a68', '#c9b184', WHITE]), b.span(-w / 2 + 0.3, w / 2 - 0.3), 0.91 + i * 0.012, b.span(-0.15, 0.15), b.span(-0.6, 0.6))
    b.box(0.26, 0.09, 0.24, STEEL_DARK, w / 2 - 0.4, 0.91, -0.1, 0, 0)
    b.part('tube', '#c23a30', -w / 2 + 0.3, 0.96, 0.2, 0.06, 0.05, 0.06)
  },

  // ── The gym ──
  dumbbells: (b, w, d) => {
    for (const x of [-1, 1]) b.beam([x * (w / 2 - 0.15), 0, 0.25], [x * (w / 2 - 0.15), 1, -0.25], 0.08, STEEL_DARK)
    for (const [k, y] of [0.32, 0.72].entries()) {
      const z = 0.16 - k * 0.24
      b.part('box', STEEL_DARK, 0, y - 0.04, z, w - 0.1, 0.04, 0.34, 0.35)
      for (let x = -w / 2 + 0.25; x < w / 2 - 0.15; x += 0.27) {
        const r = 0.1 - k * 0.025
        if (b.rnd() < 0.12) continue
        for (const s of [-1, 1]) b.part('tube', DARK, x, y + 0.08, z + s * 0.12, r, 0.09, r, Math.PI / 2 + 0.35)
        b.part('tube', STEEL, x, y + 0.08, z, 0.018, 0.2, 0.018, Math.PI / 2 + 0.35)
      }
    }
  },
  squatRack: (b, w, d) => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.08, 2.3, 0.08, DARK, x * (w / 2 - 0.35), 0, z * (d / 2 - 0.3), 0, 0)
    for (const x of [-1, 1]) for (const y of [0.05, 0.9, 2.2]) b.box(0.07, 0.07, d - 0.6, DARK, x * (w / 2 - 0.35), y, 0, 0, 0)
    for (const z of [-1, 1]) b.box(w - 0.7, 0.07, 0.07, '#b23a2e', 0, 2.22, z * (d / 2 - 0.3), 0, 0)
    b.beam([-w / 2 + 0.05, 1.3, d / 2 - 0.22], [w / 2 - 0.05, 1.3, d / 2 - 0.22], 0.035, STEEL)
    for (const s of [-1, 1]) for (const [i, c] of [DARK, '#3f8a4c'].entries()) b.part('tube', c, s * (w / 2 - 0.2 + i * 0.07), 1.3, d / 2 - 0.22, 0.22 - i * 0.05, 0.06, 0.22 - i * 0.05, 0, 0, Math.PI / 2)
  },
  punchBag: (b) => {
    for (let i = 0; i < 4; i++) b.beam([0, 1.75, 0], [Math.cos(i * 1.57) * 0.16, 1.55, Math.sin(i * 1.57) * 0.16], 0.02, STEEL)
    b.box(0.03, 0.75, 0.03, STEEL, 0, 1.75, 0, 0, 0)
    b.tube('#1c1e20', 0, 1.02, 0, 0.19, 1.1)
    b.tube('#d5d3cb', 0, 1.2, 0, 0.193, 0.1)
    b.box(0.08, 0.08, 1, DARK, 0, 2.5, -0.1, 0, 0)
  },
  weightBench: (b, w, d) => {
    b.box(0.34, 0.1, d - 0.7, DARK, 0, 0.42, 0.1, 0, 0)
    b.part('box', DARK, 0, 0.72, -d / 2 + 0.45, 0.34, 0.1, 0.72, 0.9)
    for (const z of [-0.5, 0.5]) (b.box(0.5, 0.05, 0.06, WHITE, 0, 0, z, 0, 0), b.box(0.07, 0.42, 0.07, WHITE, 0, 0, z, 0, 0))
  },
}

// ── Its floors, and what is on its walls ──

const SLATE = ['#474c4e', '#52585a', '#3f4446', '#5a5c58']
const CARPET = '#5b6470'
const TILE = '#9b9a92'
/** Each room's floor: x and z, from and to; its colour, and how unlike one square is to the next. */
const ZONES = [
  { at: [13, 0, 31, 10], c: CARPET, by: 0 }, { at: [0, 11, 12, 18], c: CARPET, by: 0 }, { at: [13, 11, 31, 18], c: '#8d8a80', by: 0 },
  { at: [1, 20, 11, 27], c: '#b9b3a4', by: 0.03 }, { at: [0, 19, 12, 28], c: '#6f8fa6', by: 0.03 },
  { at: [32, 0, 44, 10], c: '#6e6f6d', by: 0 }, { at: [32, 19, 44, 28], c: '#232528', by: 0.06 },
] as const
/** The rooms' floors: slate laid aslant in the lobby within a border of squares, carpet, vinyl with a blue edge, rubber. */
export const floors = (b: Builder, { w: W, d: D }: RoomPlan) => {
  const flat = (c: string, x: number, z: number, side: number, by: number, turn = 0) => b.part('flat', c, x, 0, z, side, 1, side, 0, turn, 0, 0, by)
  for (let x = 0; x < W; x++)
    for (let z = 0; z < D; z++) {
      if (x > 12 && x < 31 && z > 17) continue
      const zone = ZONES.find(({ at }) => x >= at[0] && z >= at[1] && x < at[2] && z < at[3])
      flat(zone?.c ?? TILE, x + 0.5, z + 0.5, 1, zone?.by ?? 0.035)
    }
  b.part('flat', SLATE[0], 22, -0.005, 23, 18, 1, 10, 0, 0, 0, 0, 0)
  for (let x = 13; x < 31; x += 0.5) for (const z of [18, 18.5, 19, D - 0.5]) flat(b.pick(SLATE), x + 0.25, z + 0.25, 0.48, 0.05)
  for (let z = 19.5; z < D - 0.5; z += 0.5) for (const x of [13, 30.5]) flat(b.pick(SLATE), x + 0.25, z + 0.25, 0.48, 0.05)
  const step = 0.72
  for (let i = 0; i < 48; i++)
    for (let k = 0; k < 24; k++) {
      const [x, z] = [13.9 + (i * step) / 2, 19.9 + (k - (i % 2) / 2) * step]
      if (x > 30.1 || z < 19.85 || z > D - 0.85) continue
      flat(b.pick(SLATE), x, z, step / Math.SQRT2 - 0.02, 0.05, Math.PI / 4)
    }
}
/** Cherry to the hip along the lobby's inner walls: both sides of the arch, and those across. */
export const wainscot = (b: Builder, { d: D }: RoomPlan) => {
  const board = (x: number, z: number, w: number, d: number) => {
    b.box(w, 0.92, d, CHERRY, x + w / 2, 0, z + d / 2, 0, 0)
    b.box(w + (w > d ? 0 : 0.03), 0.06, d + (w > d ? 0.03 : 0), CHERRY_DARK, x + w / 2, 0.92, z + d / 2, 0, 0)
  }
  for (const [x, w] of [[13, 2], [23, 3], [28, 3]]) board(x, 19, w, 0.05)
  for (const x of [13, 30.95]) for (const [z, d] of [[19, 4], [25, D - 25]]) board(x, z, 0.05, d)
}

const lobbyWall = (b: Builder) => {
  for (const [x, w] of [[-5, 6.9], [5.9, 7.2]]) (b.box(w, 0.92, 0.04, CHERRY, x, 0, 0.02, 0, 0), b.box(w, 0.06, 0.07, CHERRY_DARK, x, 0.92, 0.03, 0, 0))
  star(b, -3.4, 1.85, 0.03, 0.46)
  for (const x of [-7.4, 5, 8.6]) (b.box(0.3, 0.62, 0.05, DARK, x, 1.6, 0.03, 0, 0), b.part('box', LANTERN, x, 1.91, 0.08, 0.22, 0.52, 0.08, 0, 0, 0, 1.3, 0))
}
const television = (b: Builder, x: number, y: number, w: number, isLit = false) => (b.box(w, w * 0.58, 0.07, DARK, x, y, 0.05, 0, 0), b.part('box', isLit ? LIT : '#1b2a35', x, y + w * 0.29, 0.09, w - 0.06, w * 0.58 - 0.06, 0.01, 0, 0, 0, isLit ? 0.5 : 0, 0))

export const POLICE_HUNG: NonNullable<RoomLook['hung']> = [
  // Dispatch: screens under the ceiling between windows with their blinds down.
  { side: 'north', at: 22, model: (b) => {
    for (const x of [-7, 7]) {
      b.box(1.9, 1.5, 0.04, TEAL, x, 0.95, 0.02, 0, 0)
      for (let i = 0; i < 17; i++) b.box(1.76, 0.05, 0.02, i % 6 === 5 ? '#c4c0b2' : '#dcd8ca', x, 1.02 + i * 0.081, 0.05, 0, 0.02)
    }
    for (const [i, x] of [-3.6, -1.2, 1.2, 3.6].entries()) television(b, x, 1.75, 1.5, i === 1)
  } },
  // The cells: the courses of the block wall.
  { side: 'north', at: 5.5, model: (b) => { for (let y = 0.4; y < 2.9; y += 0.4) b.box(11, 0.012, 0.008, '#bdb6a3', 0, y, 0.004, 0, 0) } },
  // The motor officers: a flag, and the signs they brought back.
  { side: 'north', at: 38, model: (b) => {
    stars(b, 3.4, 2.05, 1.5)
    for (const [x, c] of [[-0.3, '#e3b02c'], [1.1, '#e3b02c']] as const) (b.part('box', DARK, x, 2.45, 0.015, 0.6, 0.6, 0.02, 0, 0, Math.PI / 4), b.part('box', c, x, 2.45, 0.028, 0.55, 0.55, 0.02, 0, 0, Math.PI / 4), b.box(0.2, 0.1, 0.01, DARK, x, 2.38, 0.04, 0, 0))
  } },
  // Reports: a blue wall with the services' flags.
  { side: 'west', at: 14.5, model: (b) => {
    b.box(6.9, 2.85, 0.012, BLUE, 0, 0.1, 0.006, 0, 0)
    for (const [i, c] of ['#2a3f9a', '#2f7a4b', '#9c2f35', NAVY].entries()) (framed(b, -2.4 + i * 1.6, 1.5, 1.2, 0.8, c), b.part('tube', GOLD, -2.4 + i * 1.6, 1.9, 0.045, 0.2, 0.012, 0.2, Math.PI / 2), b.part('tube', WHITE, -2.4 + i * 1.6, 1.9, 0.052, 0.12, 0.012, 0.12, Math.PI / 2))
  } },
  // Briefing: the screen, children's drawings under it, the photographs along the top, and a rail of wood.
  { side: 'west', at: 23.5, model: (b) => {
    b.box(8.9, 0.1, 0.05, CHERRY, 0, 1, 0.025, 0, 0)
    television(b, 0, 1.35, 1.9)
    const tones = ['#e0a83a', '#6fa3c4', '#c8574b', '#7db07a', '#b58ac0']
    for (let i = 0; i < 9; i++) b.box(0.22, 0.28, 0.008, b.rnd() < 0.5 ? WHITE : b.pick(tones), -1.2 + i * 0.3, 1.12, 0.01, b.span(-0.02, 0.02), 0.05)
    for (let x = -4; x <= 4.1; x += 0.62) framed(b, x, 2.55, 0.5, 0.36, b.pick(['#8f9190', '#6c6f70', '#b0b0aa']))
    stars(b, -3, 1.3, 1.5)
    b.part('box', '#2b6fd6', 3, 2.2, 0.05, 0.44, 0.18, 0.05, 0, 0, 0, 0.8, 0)
  } },
  { side: 'south', at: 22, model: lobbyWall },
  // The gym: its blue band, and the squad's flags.
  { side: 'east', at: 23.5, model: (b) => {
    b.box(9, 0.8, 0.012, TEAL, 0, 2.2, 0.006, 0, 0)
    for (const [x, c] of [[-2.6, '#3a4a34'], [0, DARK], [2.6, NAVY]] as const) (b.box(1.1, 0.75, 0.012, c, x, 1.4, 0.02, 0, 0.02), star(b, x, 1.78, 0.032, 0.2, '#c9c6b8'))
  } },
]
