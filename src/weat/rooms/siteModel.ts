// What stands in the rooms of the places left behind (rooms/sites.ts): each a model of its real size (m), its foot on
// the floor under its middle and its front to +z, `w` wide and `d` deep.

import { drawEyes } from '../figure'
import type { Builder } from '../model'
import type { RoomLook } from '../roomModel'
import { isFreeIn, type RoomPlan } from '../rooms'
import { ALLIANCE_LOOK } from './allianceModel'
import { floors, POLICE, POLICE_HUNG, wainscot } from './policeModel'
import { isMcdonalds, MCDONALDS_LOOK } from './mcdonaldsModel'
import { isRelief, reliefFixture } from './shopsModel'

const STEEL = '#8b959d'
const STEEL_DARK = '#4d565e'
const DARK = '#24282d'
const WOOD = '#8d6640'
const WOOD_DARK = '#5e422a'
const WHITE = '#dfe2e0'
const BLUE = '#2f4668'
const OLIVE = '#5c6340'
const CARDBOARD = '#a98552'
const GOODS = ['#c2453a', '#3f78b0', '#e0a83a', '#4f8f52', '#e6e1d3', '#8d4f86']

type Make = (b: Builder, w: number, d: number) => void

/** A row of tall doors, `n` across, some ajar; `mark`, what is on each. */
const doors = (b: Builder, w: number, d: number, h: number, n: number, body: string, front: string, mark?: (x: number, z: number, w: number) => void) => {
  b.box(w - 0.06, h, d - 0.25, body, 0, 0, -0.08, 0, 0)
  const each = (w - 0.12) / n
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.06 + each * (i + 0.5)
    const z = d / 2 - 0.19
    const isAjar = b.rnd() < 0.22
    if (isAjar) {
      b.box(each - 0.08, h - 0.16, 0.02, DARK, x, 0.08, z, 0, 0)
      b.in(x - each / 2 + 0.03, 0, z + 0.01, -1, () => b.box(each - 0.05, h - 0.12, 0.03, front, (each - 0.05) / 2, 0.06, 0, 0, 0))
      continue
    }
    b.box(each - 0.04, h - 0.1, 0.03, front, x, 0.05, z, 0, 0.04)
    for (const y of [h * 0.78, h * 0.83, h * 0.88]) b.box(each * 0.5, 0.018, 0.012, DARK, x, y, z + 0.018, 0, 0)
    b.box(0.03, 0.12, 0.03, STEEL, x + each * 0.32, h * 0.5, z + 0.025, 0, 0)
    mark?.(x, z + 0.02, each)
  }
}
/** Shelves on posts, open, `rows` of them, with things on some. */
const shelves = (b: Builder, w: number, d: number, h: number, rows: number, tone: string, fill: number, thing: (x: number, y: number, z: number) => void) => {
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.05, h, 0.05, tone, x * (w / 2 - 0.05), 0, z * (d / 2 - 0.1), 0, 0)
  for (let r = 0; r < rows; r++) {
    const y = 0.12 + (r * (h - 0.2)) / Math.max(1, rows - 1)
    b.box(w - 0.06, 0.035, d - 0.16, tone, 0, y, 0, 0, 0)
    if (r === rows - 1 && rows > 2) continue
    for (let x = -w / 2 + 0.2; x < w / 2 - 0.12; x += 0.24) for (const z of d > 0.8 ? [-d / 4, d / 4] : [0]) if (b.rnd() < fill) thing(x + b.span(-0.03, 0.03), y + 0.035, z)
  }
}
const goods = (b: Builder) => (x: number, y: number, z: number) => (b.rnd() < 0.4 ? b.tube(b.pick(GOODS), x, y + 0.08, z, 0.05, 0.16) : b.box(b.span(0.1, 0.18), b.span(0.12, 0.26), b.span(0.08, 0.16), b.pick(GOODS), x, y, z, b.span(-0.4, 0.4), 0.08))
const desk: Make = (b, w, d) => {
  b.box(w - 0.1, 0.04, d - 0.15, WOOD, 0, 0.7, 0, 0, 0)
  for (const x of [-1, 1]) b.box(0.42, 0.7, d - 0.25, STEEL_DARK, x * (w / 2 - 0.3), 0, 0, 0, 0)
  for (const x of [-1, 1]) for (const y of [0.1, 0.32, 0.52]) b.box(0.38, 0.16, 0.02, STEEL, x * (w / 2 - 0.3), y, d / 2 - 0.12, 0, 0)
  // A screen, knocked aside, and papers.
  b.in(b.span(-0.3, 0.3), 0.74, -0.12, b.span(-0.5, 0.5), () => (b.box(0.2, 0.03, 0.14, DARK, 0, 0, 0), b.box(0.05, 0.14, 0.03, DARK, 0, 0.02, 0), b.box(0.52, 0.32, 0.03, DARK, 0, 0.13, 0), b.box(0.48, 0.28, 0.01, '#2c3b45', 0, 0.15, 0.018, 0, 0)))
  for (let i = 0; i < 5; i++) b.box(0.2, 0.006, 0.28, WHITE, b.span(-w / 2 + 0.3, w / 2 - 0.3), 0.74 + i * 0.003, b.span(-0.1, 0.25), b.span(-1, 1), 0.03)
}
const counter: Make = (b, w, d) => {
  b.box(w, 0.95, d - 0.3, '#5b6670', 0, 0, 0, 0, 0)
  b.box(w, 0.05, d - 0.12, '#b8b2a4', 0, 0.95, 0, 0, 0)
  for (let x = -w / 2 + 0.5; x < w / 2; x += 1) b.box(0.03, 0.85, 0.02, '#444d55', x, 0.05, d / 2 - 0.14, 0, 0)
}
const cot: Make = (b, w, d) => {
  for (const x of [-1, 1]) for (const z of [-0.8, 0, 0.8]) b.beam([x * 0.3, 0, z * (d / 2 - 0.1)], [-x * 0.3, 0.4, z * (d / 2 - 0.1)], 0.03, STEEL)
  b.box(w - 0.2, 0.05, d - 0.12, OLIVE, 0, 0.4, 0, 0, 0)
  b.box(w - 0.34, 0.1, 0.32, WHITE, 0, 0.45, -d / 2 + 0.3, 0, 0)
  b.box(w - 0.22, 0.05, d * 0.55, b.rnd() < 0.5 ? '#7d8a94' : '#8c8468', 0, 0.45, d * 0.18, 0, 0)
}
const table: Make = (b, w, d) => {
  b.box(w - 0.15, 0.05, d - 0.15, '#b9a27c', 0, 0.72, 0, 0, 0)
  b.box(0.08, 0.72, 0.08, STEEL_DARK, 0, 0, 0, 0, 0)
  b.box(0.5, 0.04, 0.5, STEEL_DARK, 0, 0, 0, 0, 0)
  for (const x of [-1, 1]) b.box(0.4, 0.44, 0.38, '#8c3a32', x * (w / 2 - 0.25), 0, d / 2 - 0.2, 0, 0)
}
const tyre = (b: Builder, x: number, y: number, z: number) => (b.tube('#1f2124', x, y + 0.11, z, 0.33, 0.22), b.tube('#3b3f44', x, y + 0.115, z, 0.17, 0.225))

/** The army's doctor. `head`: as the clerk's (stationModel.ts). */
export const doctor = (b: Builder, head = b, isShut = false) => {
  for (const x of [-0.08, 0.08]) b.box(0.14, 0.88, 0.16, OLIVE, x, 0, 0, 0, 0)
  b.box(0.34, 0.6, 0.22, '#eceeea', 0, 0.8, 0, 0, 0)
  for (const s of [-1, 1]) (b.beam([s * 0.21, 1.36, 0], [s * 0.2, 1, 0.16], 0.1, '#eceeea'), b.box(0.08, 0.08, 0.1, '#d9a57c', s * 0.2, 0.94, 0.2, 0, 0))
  b.box(0.11, 0.07, 0.11, '#d9a57c', 0, 1.4, 0, 0, 0)
  head.box(0.17, 0.2, 0.18, '#e0ae88', 0, 1.46, 0.01, 0, 0)
  head.box(0.175, 0.08, 0.02, '#9fc4cf', 0, 1.48, 0.105, 0, 0)
  head.box(0.2, 0.08, 0.22, '#4d5a38', 0, 1.63, 0, 0, 0)
  drawEyes(head, isShut, 1.575)
  b.beam([-0.09, 1.38, 0.115], [0.02, 1.16, 0.12], 0.02, DARK)
}
const MODELS: Record<string, Make> = {
  // ── What is searched (loot.ts) ──
  till: (b, w, d) => {
    counter(b, w, d)
    b.box(0.42, 0.14, 0.4, DARK, 0, 1, 0, 0.1, 0)
    b.part('box', '#33414b', 0, 1.28, -0.08, 0.36, 0.26, 0.04, -0.35, 0.1, 0, 0, 0)
    b.box(0.38, 0.05, 0.2, STEEL, 0, 1.02, 0.26, 0.1, 0)
  },
  shelf: (b, w, d) => shelves(b, w, d, 1.7, 5, '#c9ccc9', 0.4, goods(b)),
  coldRoom: (b, w, d) => {
    b.box(w - 0.08, 2.05, d - 0.2, '#c9d1d4', 0, 0, -0.05, 0, 0)
    for (const x of [-1, 1]) {
      b.box(w / 2 - 0.14, 1.65, 0.02, '#1f3138', x * (w / 4 - 0.02), 0.2, d / 2 - 0.14, 0, 0)
      for (const y of [0.35, 0.75, 1.15, 1.5]) for (let i = 0; i < 3; i++) if (b.rnd() < 0.5) b.box(0.14, 0.2, 0.02, b.pick(GOODS), x * (w / 4) - 0.2 + i * 0.2, y, d / 2 - 0.125, 0, 0)
      b.box(0.03, 0.6, 0.05, STEEL, x * 0.08, 0.7, d / 2 - 0.12, 0, 0)
    }
  },
  kitchen: (b, w, d) => {
    b.box(w, 0.88, d - 0.15, '#a7afb4', 0, 0, 0, 0, 0)
    b.box(w, 0.04, d - 0.08, '#c6ccd0', 0, 0.88, 0, 0, 0)
    b.box(0.8, 0.03, 0.55, DARK, -w / 2 + 0.6, 0.92, 0, 0, 0)
    for (const x of [-0.2, 0.2]) b.tube('#43484d', -w / 2 + 0.6 + x, 0.96, 0, 0.13, 0.03)
    b.tube('#5a6168', w / 2 - 0.6, 1.04, 0, 0.17, 0.22)
    b.box(w, 0.35, 0.3, '#939ba1', 0, 1.65, -d / 2 + 0.2, 0, 0)
    b.box(0.5, 0.03, 0.32, '#c9a36c', 0.1, 0.92, 0.1, 0.2, 0)
  },
  crate: (b, w, d) => {
    const n = [Math.max(1, Math.round(w / 0.9)), Math.max(1, Math.round(d / 0.9))]
    b.box(w - 0.1, 0.12, d - 0.1, WOOD_DARK, 0, 0, 0, 0, 0)
    for (let i = 0; i < n[0]; i++) for (let k = 0; k < n[1]; k++) {
      const [x, z] = [(-0.5 + (i + 0.5) / n[0]) * (w - 0.2), (-0.5 + (k + 0.5) / n[1]) * (d - 0.2)]
      for (let y = 0; y < (b.rnd() < 0.5 ? 2 : 1); y++) (b.box(0.72, 0.5, 0.66, CARDBOARD, x, 0.12 + y * 0.51, z, b.span(-0.12, 0.12)), b.box(0.1, 0.012, 0.67, '#d8c79c', x, 0.62 + y * 0.51, z, 0, 0))
    }
  },
  tools: (b, w, d) => {
    b.box(w - 0.1, 0.95, d - 0.3, '#b23a2e', 0, 0.08, -0.05, 0, 0)
    for (const x of [-1, 1]) for (const y of [0.16, 0.34, 0.52, 0.74]) b.box(w / 2 - 0.12, 0.15, 0.03, '#c9493b', x * (w / 4 - 0.02), y, d / 2 - 0.2, 0, 0.04), b.box(w / 2 - 0.3, 0.02, 0.04, STEEL, x * (w / 4 - 0.02), y + 0.12, d / 2 - 0.18, 0, 0)
    b.box(w - 0.06, 0.05, d - 0.26, DARK, 0, 1.03, -0.05, 0, 0)
    b.box(w - 0.1, 0.8, 0.04, '#5a6067', 0, 1.1, -d / 2 + 0.1, 0, 0)
    for (let i = 0; i < 6; i++) if (b.rnd() < 0.7) b.box(0.05, b.span(0.25, 0.5), 0.03, STEEL, -w / 2 + 0.3 + i * ((w - 0.6) / 5), 1.25, -d / 2 + 0.14, 0, 0)
  },
  desk,
  medicine: (b, w, d) => {
    doors(b, w, d - 0.2, 1.8, Math.round(w * 2), WHITE, '#cfd8d8')
    b.box(0.34, 0.11, 0.02, '#2f8f5b', 0, 1.88, d / 2 - 0.3, 0, 0)
    b.box(0.11, 0.34, 0.02, '#2f8f5b', 0, 1.77, d / 2 - 0.3, 0, 0)
  },
  locker: (b, w, d) => doors(b, w, d, 1.85, Math.round(w * 2.5), STEEL_DARK, '#67788a'),
  evidence: (b, w, d) => shelves(b, w, d, 1.95, 5, STEEL_DARK, 0.55, (x, y, z) => (b.box(0.21, 0.24, 0.3, CARDBOARD, x, y, z), b.box(0.1, 0.07, 0.01, WHITE, x, y + 0.1, z + 0.155, 0, 0))),
  equipment: (b, w, d) => {
    doors(b, w, d, 2, w, '#1f2a3b', BLUE, (x, z, each) => b.box(each * 0.55, 0.09, 0.012, '#e2c044', x, 1.32, z, 0, 0))
    b.box(w - 0.3, 0.1, 0.25, DARK, 0, 2, 0, 0, 0)
  },

  // ── What only stands there ──
  counter,
  bench: (b, w, d) => {
    b.box(w - 0.15, 0.06, d * 0.5, WOOD, 0, 0.42, 0, 0, 0)
    for (let i = -1; i <= 1; i += 2) b.box(0.06, 0.42, d * 0.4, STEEL_DARK, i * (w / 2 - 0.3), 0, 0, 0, 0)
  },
  barrier: (b, w) => {
    for (const x of [-1, 1]) (b.beam([x * (w / 2 - 0.2), 0, -0.22], [x * (w / 2 - 0.2), 0.95, 0], 0.05, STEEL), b.beam([x * (w / 2 - 0.2), 0, 0.22], [x * (w / 2 - 0.2), 0.95, 0], 0.05, STEEL))
    for (let i = 0; i < 6; i++) b.box((w - 0.1) / 6, 0.2, 0.04, i % 2 ? WHITE : '#d8662b', -w / 2 + 0.05 + ((w - 0.1) / 6) * (i + 0.5), 0.72, 0.02, 0, 0)
  },
  bars: (b, w) => {
    for (const y of [0.05, 1.05, 2.2]) b.box(w, 0.06, 0.06, STEEL_DARK, 0, y, 0, 0, 0)
    for (let x = -w / 2 + 0.06; x < w / 2; x += 0.14) b.box(0.03, 2.25, 0.03, STEEL, x, 0.02, 0, 0, 0)
  },
  bunk: (b, w, d) => {
    for (const y of [0.4, 1.35]) (b.box(w - 0.08, 0.07, d - 0.08, STEEL_DARK, 0, y, 0, 0, 0), b.box(w - 0.14, 0.09, d - 0.14, '#7d8a94', 0, y + 0.07, 0, 0, 0))
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.06, 1.7, 0.06, STEEL_DARK, x * (w / 2 - 0.07), 0, z * (d / 2 - 0.07), 0, 0)
  },
  table,
  tableDown: (b) => (b.part('box', '#b9a27c', 0, 0.45, 0, 1.7, 0.05, 0.85, 1.35, 0.1, 0, 0, 0), b.beam([0, 0.45, 0], [0.05, 0.3, -0.45], 0.08, STEEL_DARK)),
  chairDown: (b) => b.in(0, 0.22, 0.1, b.span(0, 6), () => b.in(0, 0, 0, 0, () => {
    b.part('box', BLUE, 0, 0, 0.1, 0.44, 0.44, 0.05)
    b.box(0.44, 0.05, 0.45, BLUE, 0, -0.22, -0.14, 0, 0)
    for (const x of [-1, 1]) for (const y of [-1, 1]) b.box(0.035, 0.035, 0.44, STEEL, x * 0.18, y * 0.18, 0.34, 0, 0)
  })),
  lift: (b, w, d) => {
    // A car up on it, its bonnet open.
    for (const x of [-1, 1]) (b.box(0.22, 2.3, 0.3, '#c8a02f', x * (w / 2 - 0.2), 0, 0, 0, 0), b.box(0.5, 0.1, 0.12, STEEL_DARK, x * (w / 2 - 0.5), 0.8, -0.6), b.box(0.5, 0.1, 0.12, STEEL_DARK, x * (w / 2 - 0.5), 0.8, 0.6))
    const paint = b.pick(['#73808a', '#8c2f2b', '#31506e', '#d5d4cc'])
    b.box(1.72, 0.55, d - 0.5, paint, 0, 0.95, 0, 0, 0)
    b.box(1.5, 0.45, d * 0.45, '#26343d', 0, 1.5, -0.25, 0, 0)
    b.box(1.46, 0.05, d * 0.4, paint, 0, 1.95, -0.25, 0, 0)
    b.part('box', paint, 0, 1.75, d / 2 - 1.1, 1.6, 0.04, 1, -0.85, 0, 0, 0, 0)
    b.box(1.3, 0.05, 0.8, DARK, 0, 1.5, d / 2 - 0.75, 0, 0)
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.tube('#1f2124', x * 0.8, 0.95, z * (d / 2 - 1), 0.32, 0.2, 0, Math.PI / 2)
  },
  tyres: (b, w, d) => {
    for (let x = -w / 2 + 0.45; x < w / 2 - 0.1; x += 0.75) for (let z = -d / 2 + 0.45; z < d / 2 - 0.1; z += 0.75) for (let y = 0, n = 1 + Math.floor(b.rnd() * 4); y < n; y++) tyre(b, x + b.span(-0.04, 0.04), y * 0.23, z + b.span(-0.04, 0.04))
  },
  rack: (b, w, d) => {
    for (const x of [-1, 1]) for (let z = -d / 2 + 0.1; z <= d / 2; z += (d - 0.2) / 2) b.box(0.09, 3.2, 0.09, '#2f5f9a', x * (w / 2 - 0.1), 0, z, 0, 0)
    for (const y of [0.15, 1.55, 2.95]) {
      for (const x of [-1, 1]) b.box(0.08, 0.13, d - 0.1, '#d9742c', x * (w / 2 - 0.1), y, 0, 0, 0)
      b.box(w - 0.2, 0.03, d - 0.2, WOOD_DARK, 0, y + 0.11, 0, 0, 0)
      for (let z = -d / 2 + 0.6; z < d / 2 - 0.3; z += 1.05) if (y < 2.9 && b.rnd() < 0.6) for (const x of [-1, 1]) b.box(0.72, b.span(0.4, 0.9), 0.85, b.rnd() < 0.7 ? CARDBOARD : b.pick(GOODS), x * (w / 4 - 0.03), y + 0.14, z, b.span(-0.05, 0.05))
    }
  },
  plant: (b) => {
    b.tube('#8b5a40', 0, 0.2, 0, 0.2, 0.4)
    for (let i = 0; i < 9; i++) b.beam([0, 0.38, 0], [Math.cos(i * 0.7) * b.span(0.15, 0.38), b.span(0.6, 1.05), Math.sin(i * 0.7) * b.span(0.15, 0.38)], 0.045, b.pick(['#7a7440', '#5f6b38', '#8c7c46']))
  },
  examBed: (b, w, d) => {
    b.box(w - 0.25, 0.6, d - 0.3, '#c7cecf', 0, 0, 0, 0, 0)
    b.box(w - 0.15, 0.12, d - 0.1, '#3f7f86', 0, 0.6, 0, 0, 0)
    b.part('box', '#3f7f86', 0, 0.86, -d / 2 + 0.3, w - 0.15, 0.1, 0.6, 0.7, 0, 0, 0, 0)
  },
  shelfDown: (b, w, d) => b.in(0, 0, 0, d > w ? Math.PI / 2 : 0, () => {
    const l = Math.max(w, d)
    b.part('box', '#b4b8b5', 0, 0.35, 0, l - 0.2, 0.04, 0.8, 0.5, 0, 0)
    b.part('box', '#c9ccc9', 0, 0.25, 0.15, l - 0.2, 0.04, 0.8, 0.9, 0, 0)
    for (let i = 0; i < 14; i++) b.box(0.13, 0.12, 0.1, b.pick(GOODS), b.span(-l / 2 + 0.2, l / 2 - 0.2), 0, b.span(-0.45, 0.45), b.span(0, 3))
  }),
  cot,
  drip: (b) => {
    b.box(0.05, 1.8, 0.05, STEEL, 0, 0, 0, 0, 0)
    for (let i = 0; i < 4; i++) b.beam([0, 0.05, 0], [Math.cos(i * 1.57) * 0.25, 0.03, Math.sin(i * 1.57) * 0.25], 0.05, STEEL)
    b.box(0.34, 0.05, 0.05, STEEL, 0, 1.78, 0, 0, 0)
    for (const x of [-0.12, 0.12]) b.box(0.11, 0.2, 0.04, '#cfe3e6', x, 1.55, 0, 0, 0)
  },
  surgery: (b, w, d) => {
    // On a pillar, its top in three parts; a sheet over it, what is needed on a stand at its head, and the lamp on its arm.
    b.box(0.46, 0.05, 0.9, STEEL_DARK, 0, 0, 0, 0, 0)
    b.box(0.24, 0.62, 0.34, STEEL, 0, 0.05, 0, 0, 0)
    b.box(w - 0.3, 0.06, d - 0.16, STEEL, 0, 0.67, 0.02, 0, 0)
    for (const [z, l] of [[-0.62, 0.5], [0, 0.66], [0.63, 0.5]]) b.box(w - 0.34, 0.1, l, '#2f4f52', 0, 0.73, z + 0.02, 0, 0)
    b.box(w - 0.32, 0.03, 1.1, '#9cc3bd', 0, 0.83, 0.28, 0, 0.02)
    b.box(0.4, 0.05, 0.26, WHITE, 0, 0.83, -0.7, 0, 0)
    b.box(0.05, 2.1, 0.05, STEEL, -0.42, 0, -0.9, 0, 0)
    b.beam([-0.42, 2.05, -0.9], [0, 2.05, -0.62], 0.045, STEEL)
    b.part('tube', '#d9dcd6', 0, 1.98, -0.58, 0.2, 0.08, 0.2, 0.25)
    b.part('tube', '#fff6dc', 0, 1.935, -0.57, 0.16, 0.03, 0.16, 0.25, 0, 0, 1.4, 0)
    b.box(0.03, 0.92, 0.03, STEEL, 0.4, 0, -0.86, 0, 0)
    b.box(0.3, 0.03, 0.24, STEEL, 0.33, 0.92, -0.84, 0, 0)
    for (let i = 0; i < 4; i++) b.box(0.014, 0.012, 0.15, STEEL_DARK, 0.24 + i * 0.055, 0.95, -0.84, 0.06, 0)
  },
  supplies: (b, w, d) => shelves(b, w, d, 1.6, 4, OLIVE, 0.8, (x, y, z) => (b.rnd() < 0.5 ? b.box(0.2, 0.2, 0.24, b.pick(['#e8e6dd', '#4d5a38', '#e8e6dd']), x, y, z) : b.tube('#b9d9de', x, y + 0.09, z, 0.05, 0.18))),
  doctor: (b, w, d) => {
    // A folding table with a cloth, instruments and a kit; and the army's doctor at its end.
    b.box(w - 1, 0.05, d - 0.35, WHITE, -0.35, 0.74, 0.12, 0, 0)
    b.box(w - 1, 0.42, 0.02, WHITE, -0.35, 0.34, d / 2 - 0.05, 0, 0)
    for (const x of [-1, 1]) b.box(0.05, 0.74, 0.5, STEEL, -0.35 + x * (w / 2 - 0.6), 0, 0.12, 0, 0)
    b.box(0.5, 0.05, 0.3, STEEL, -1.1, 0.79, 0.1, 0.1, 0)
    for (let i = 0; i < 4; i++) b.box(0.02, 0.012, 0.18, STEEL_DARK, -1.25 + i * 0.09, 0.84, 0.1, 0.1, 0)
    b.box(0.34, 0.24, 0.2, OLIVE, 0.6, 0.79, 0.05, -0.2, 0)
    b.box(0.16, 0.05, 0.01, WHITE, 0.58, 0.89, 0.157, -0.2, 0)
    b.box(0.05, 0.16, 0.01, WHITE, 0.58, 0.835, 0.157, -0.2, 0)
    b.in(w / 2 - 0.4, 0, 0.1, 0, () => doctor(b))
  },
  papers: (b) => {
    for (let i = 0; i < 9; i++) b.box(0.2, 0.005, 0.28, b.rnd() < 0.8 ? WHITE : '#d8cfa6', b.span(-0.42, 0.42), 0.002 + i * 0.004, b.span(-0.4, 0.4), b.span(0, 6), 0.03)
  },
  // (Old blood: a colour of the floor's, thin.)
  stain: (b, w, d) => {
    for (let i = 0; i < 9; i++) b.tube(b.pick(['#5b1f1c', '#4a1a18', '#662421']), b.span(-w * 0.32, w * 0.32), 0.003 + i * 0.001, b.span(-d * 0.32, d * 0.32), b.span(0.1, 0.34), 0.004)
  },
}

/** What was let fall and left, here and there on the free floor: one bit to so many cells. */
const LITTER_CELLS = 7
const litter = (b: Builder, plan: RoomPlan) => {
  for (let i = 0; i < (plan.w * plan.d) / LITTER_CELLS; i++) {
    const [x, z] = [b.span(0.2, plan.w - 0.2), b.span(0.2, plan.d - 0.2)]
    if (!isFreeIn(plan, Math.floor(x), Math.floor(z))) continue
    const turn = b.span(0, 6)
    const what = b.rnd()
    if (what < 0.45) b.box(0.2, 0.006, 0.28, b.pick([WHITE, '#d8cfa6']), x, 0.002, z, turn, 0.04)
    else if (what < 0.7) b.box(b.span(0.3, 0.6), 0.02, b.span(0.25, 0.45), CARDBOARD, x, 0.002, z, turn)
    else if (what < 0.9) b.in(x, 0, z, turn, () => b.tube(b.pick(GOODS), 0, 0.035, 0, 0.035, 0.12, 0, Math.PI / 2))
    else for (let k = 0; k < 4; k++) b.box(b.span(0.05, 0.12), 0.05, b.span(0.05, 0.12), '#a9a69c', x + b.span(-0.2, 0.2), 0, z + b.span(-0.2, 0.2), b.span(0, 3))
  }
}
const fixture: RoomLook['fixture'] = (b, f, w, d) => MODELS[f.kind]?.(b, w, d)
const left = (look: Omit<RoomLook, 'fixture' | 'more'>): RoomLook => ({ ...look, fixture, more: litter })

/** A white cross on the wall across from the way in. */
const cross = (b: Builder) => {
  b.box(0.32, 1.1, 0.03, WHITE, 9.4, 1.2, 0.02, 0, 0)
  b.box(1.1, 0.32, 0.03, WHITE, 9.4, 1.59, 0.02, 0, 0)
}

/** The looks of the rooms of rooms/sites.ts. (Where no one is left, a lamp or two still burn.) */
export const SITE_LOOKS: Record<string, RoomLook> = {
  aid: { floor: '#7d7f63', wall: '#666e49', trim: '#4a5136', laid: 'plain', fixture: (b, f, w, d) => (isRelief(f.kind) ? reliefFixture : fixture)(b, f, w, d), more: cross, lamps: [[3.5, 2.4, 4], [7, 2.4, 4], [10.5, 2.4, 4], [17, 2.4, 3.4], [21.5, 2.4, 3.4]] },
  alliance: ALLIANCE_LOOK,
  police: {
    floor: '#9b9a92', wall: '#d8d1bf', trim: '#24565e', cap: '#aaa28f', laid: floors, fixture: (b, f, w, d) => (POLICE[f.kind] ?? MODELS[f.kind])?.(b, w, d), more: (b, plan) => (wainscot(b, plan), litter(b, plan)), hung: POLICE_HUNG,
    lamps: [[21.5, 2.7, 23], [21.5, 2.7, 6], [6, 2.7, 7], [6, 2.7, 20.5], [37.5, 2.7, 6.5], [37.5, 2.7, 20.5]],
  },
  mcdonalds: { ...MCDONALDS_LOOK, fixture: (b, f, w, d) => (isMcdonalds(f.kind) ? MCDONALDS_LOOK.fixture : fixture)(b, f, w, d), more: litter },
  restaurant: left({ floor: '#b7a08a', wall: '#d2bf9b', trim: '#8d3a2c', laid: 0.5, lamps: [[8, 2.6, 8], [9, 2.6, 2]] }),
  garage: left({ floor: '#8b8c89', wall: '#b9bcb8', trim: '#3f6a94', laid: 'plain', lamps: [[5, 2.7, 6], [15, 2.6, 2.5]] }),
  warehouse: left({ floor: '#92928c', wall: '#a9afb0', trim: '#c7962f', laid: 'plain', lamps: [[12, 3.4, 5], [4, 3.4, 13], [21, 3.4, 12]] }),
  office: left({ floor: '#7f8a93', wall: '#d3d1c7', trim: '#6b6f70', laid: 1, lamps: [[4, 2.6, 4], [13, 2.6, 2.5], [9, 2.6, 8.5]] }),
  bank: left({ floor: '#b5aa95', wall: '#d5cdb9', trim: '#6b4a30', laid: 1, lamps: [[8, 2.6, 7.5], [9, 2.6, 1.5]] }),
  clinic: left({ floor: '#b3bfbf', wall: '#d5ddda', trim: '#4a8c90', laid: 0.5, lamps: [[7, 2.6, 7], [3, 2.6, 2]] }),
  store: left({ floor: '#b1ada2', wall: '#cbc7b8', trim: '#6d6a60', laid: 0.5, lamps: [[8, 2.6, 7], [7, 2.6, 1]] }),
}
export const SITE_FIXTURES = Object.keys(MODELS)
