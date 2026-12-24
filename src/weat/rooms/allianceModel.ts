// What stands in the alliance's command tent (rooms/sites.ts `alliance`): each a model of its real size (m), its foot on
// the floor under its middle and its front to +z, `w` wide and `d` deep. And its four engineers, before what is theirs.

import { GOAL_IDS, type GoalId } from '../alliance'
import { drawEyes } from '../figure'
import type { Builder } from '../model'
import type { RoomLook } from '../roomModel'

const [STEEL, STEEL_DARK, DARK, SCREEN] = ['#8b959d', '#4d565e', '#1f2328', '#16262b']
const [OLIVE, OLIVE_DARK, CANVAS] = ['#5c6340', '#434a30', '#6a7048']
const [PAPER, WOOD, WOOD_DARK] = ['#dcd9cc', '#8d6640', '#5e422a']
const [GREEN, AMBER, RED, CYAN] = ['#5fd38a', '#f2b33c', '#e2503f', '#6fd0dc']
const CABLES = ['#1b1d20', '#8a3a30', '#2f5e86'] as const

type Make = (b: Builder, w: number, d: number) => void
const box = (b: Builder, w: number, h: number, d: number, c: string, x: number, y: number, z: number, ry = 0) => b.box(w, h, d, c, x, y, z, ry, 0)
/** What gives light of its own: a lamp, or what is on a screen. */
const lit = (b: Builder, w: number, h: number, c: string, x: number, y: number, z: number, glow = 1) => b.part('box', c, x, y, z, w, h, 0.012, 0, 0, 0, glow, 0)
/** A screen, its middle there, and what is on it: lines that go up and down, or a map. */
const screen = (b: Builder, w: number, h: number, x: number, y: number, z: number, is: 'lines' | 'map') => {
  b.part('box', DARK, x, y, z, w, h, 0.05, 0, 0, 0, 0, 0)
  b.part('box', SCREEN, x, y, z + 0.022, w - 0.06, h - 0.06, 0.02, 0, 0, 0, 0.25, 0)
  if (is === 'lines') for (let i = 0; i < 7; i++) lit(b, (w - 0.16) / 8, (h - 0.14) * b.span(0.25, 0.95), i % 3 ? CYAN : GREEN, x - w / 2 + 0.1 + ((w - 0.14) / 7) * (i + 0.4), y - 0.02, z + 0.034, 0.7)
  else for (let i = 0; i < 8; i++) lit(b, b.span(0.05, 0.16), 0.03, b.pick([GREEN, GREEN, AMBER, RED]), x + b.span(-w / 2 + 0.12, w / 2 - 0.12), y + b.span(-h / 2 + 0.08, h / 2 - 0.08), z + 0.034, 0.9)
}
/** A folding table of the army's. */
const table = (b: Builder, w: number, d: number, h = 0.74) => {
  box(b, w, 0.05, d, CANVAS, 0, h - 0.05, 0)
  for (const x of [-1, 1]) (b.beam([x * (w / 2 - 0.1), 0, -d / 2 + 0.08], [x * (w / 2 - 0.1), h - 0.05, d / 2 - 0.08], 0.045, STEEL), b.beam([x * (w / 2 - 0.1), 0, d / 2 - 0.08], [x * (w / 2 - 0.1), h - 0.05, -d / 2 + 0.08], 0.045, STEEL))
}
const papers = (b: Builder, n: number, w: number, d: number, y: number) => {
  for (let i = 0; i < n; i++) b.box(0.21, 0.006, 0.29, PAPER, b.span(-w / 2, w / 2), y + i * 0.003, b.span(-d / 2, d / 2), b.span(-0.8, 0.8), 0.03)
}

/** Someone who stands there, their arms before them; `more`: what they wear and hold. */
type Looks = { skin: string; hair: string; top: string; trousers: string; boots: string; hasGlasses?: boolean; more: (b: Builder, head: Builder) => void }
/** `head`: as the clerk's (stationModel.ts). */
const person = (b: Builder, { skin, hair, top, trousers, boots, hasGlasses, more }: Looks, head = b, isShut = false) => {
  for (const s of [-1, 1]) {
    box(b, 0.145, 0.8, 0.16, trousers, s * 0.082, 0.1, 0)
    box(b, 0.12, 0.11, 0.27, boots, s * 0.085, 0, 0.04)
    // (The upper arm down, the lower one forward.)
    b.beam([s * 0.215, 1.36, 0], [s * 0.235, 1.07, 0.02], 0.1, top)
    b.beam([s * 0.235, 1.09, 0.02], [s * 0.13, 1.08, 0.25], 0.088, top)
    box(b, 0.075, 0.07, 0.08, skin, s * 0.115, 1.045, 0.27)
  }
  box(b, 0.32, 0.12, 0.2, trousers, 0, 0.88, 0)
  box(b, 0.34, 0.42, 0.21, top, 0, 0.98, 0)
  box(b, 0.1, 0.09, 0.1, skin, 0, 1.39, 0)
  box(head, 0.16, 0.2, 0.18, skin, 0, 1.47, 0.01)
  box(head, 0.18, 0.15, 0.07, hair, 0, 1.5, -0.07)
  if (!hasGlasses) drawEyes(head, isShut, 1.57)
  more(b, head)
}

const ENGINEERS: Record<GoalId, Looks> = {
  // In a helmet and a bright vest, with the readings on a board.
  power: { skin: '#c98f66', hair: '#241d1a', top: '#3c4a5a', trousers: '#4d4634', boots: '#7a5b3a', more: (b, head) => {
    box(b, 0.36, 0.36, 0.235, '#e08a2c', 0, 1.02, 0)
    for (const x of [-0.1, 0.1]) box(b, 0.045, 0.37, 0.245, '#e7e4c6', x, 1.015, 0)
    box(b, 0.37, 0.045, 0.245, '#e7e4c6', 0, 1.08, 0)
    box(head, 0.215, 0.1, 0.235, '#e9c341', 0, 1.63, 0)
    box(head, 0.22, 0.02, 0.33, '#e9c341', 0, 1.625, 0.03)
    box(b, 0.09, 0.14, 0.1, '#3a3027', -0.21, 0.8, 0.02)
    b.part('box', WOOD, 0, 1.13, 0.33, 0.26, 0.34, 0.018, -0.9)
    b.part('box', PAPER, 0, 1.142, 0.336, 0.22, 0.28, 0.012, -0.9)
  } },
  // A headset over long hair tied back; a handset held.
  comms: { skin: '#e8b990', hair: '#7a4526', top: OLIVE, trousers: OLIVE_DARK, boots: '#2b2824', more: (b, head) => {
    box(head, 0.18, 0.06, 0.21, '#7a4526', 0, 1.64, 0)
    box(head, 0.075, 0.3, 0.06, '#7a4526', 0, 1.36, -0.13)
    for (const s of [-1, 1]) (box(head, 0.05, 0.1, 0.09, DARK, s * 0.105, 1.52, 0), box(head, 0.016, 0.12, 0.03, DARK, s * 0.108, 1.6, 0))
    box(head, 0.235, 0.018, 0.03, DARK, 0, 1.71, 0)
    head.beam([0.11, 1.55, 0.03], [0.045, 1.505, 0.14], 0.016, DARK)
    for (const s of [-1, 1]) box(b, 0.1, 0.09, 0.02, OLIVE_DARK, s * 0.09, 1.2, 0.105)
    box(b, 0.05, 0.03, 0.012, CYAN, -0.09, 1.31, 0.107)
    box(b, 0.075, 0.2, 0.05, DARK, -0.115, 1.06, 0.3)
    box(b, 0.014, 0.18, 0.014, DARK, -0.14, 1.26, 0.3)
  } },
  // A cap, short sleeves over long ones, a coil of cable at the shoulder and a tester in the hands.
  network: { skin: '#a8734d', hair: '#1c1815', top: '#2f4a63', trousers: '#3b3f45', boots: '#4a3b2c', more: (b, head) => {
    box(head, 0.2, 0.08, 0.22, '#8c3f34', 0, 1.65, 0)
    box(head, 0.17, 0.02, 0.12, '#8c3f34', 0, 1.65, 0.15)
    box(b, 0.36, 0.2, 0.225, '#46688a', 0, 1.2, 0)
    box(b, 0.34, 0.05, 0.22, '#2a221b', 0, 0.96, 0)
    const round = (i: number) => [0.08 + Math.cos((i * Math.PI) / 4) * 0.1, 1.22 + Math.sin((i * Math.PI) / 4) * 0.13, 0.13] as const
    for (let i = 0; i < 8; i++) b.beam([...round(i)], [...round(i + 1)], 0.035, CABLES[2])
    box(b, 0.2, 0.05, 0.15, '#d9b23a', 0, 1.1, 0.32)
    lit(b, 0.12, 0.05, CYAN, 0, 1.15, 0.4)
  } },
  // Glasses, a grey jumper under a pale coat, and a computer on the arm.
  training: { skin: '#d9a57c', hair: '#1b1a1c', top: '#d5d8d4', trousers: '#2d3540', boots: '#3a3b40', hasGlasses: true, more: (b, head) => {
    box(head, 0.18, 0.07, 0.21, '#1b1a1c', 0, 1.64, 0)
    box(b, 0.35, 0.34, 0.225, '#d5d8d4', 0, 0.68, 0)
    box(b, 0.1, 0.72, 0.012, '#59616b', 0, 0.69, 0.114)
    for (const s of [-1, 1]) box(head, 0.062, 0.05, 0.012, DARK, s * 0.04, 1.555, 0.108)
    for (const s of [-1, 1]) box(head, 0.05, 0.036, 0.014, '#a9c9d2', s * 0.04, 1.562, 0.11)
    box(b, 0.07, 0.1, 0.012, CYAN, 0.1, 1.1, 0.113)
    box(b, 0.34, 0.02, 0.24, STEEL_DARK, 0, 1.115, 0.32)
    b.part('box', STEEL_DARK, 0, 1.23, 0.45, 0.34, 0.23, 0.016, 0.25)
    b.part('box', CYAN, 0, 1.23, 0.44, 0.3, 0.19, 0.012, 0.25, 0, 0, 0.6, 0)
  } },
}
export const engineer = (of: GoalId) => (b: Builder, head = b, isShut = false) => person(b, ENGINEERS[of], head, isShut)

export const ALLIANCE: Record<string, Make> = {
  ...Object.fromEntries(GOAL_IDS.map((of) => [`engineer-${of}`, (b: Builder) => engineer(of)(b)])),

  // ── What feeds the camp ──
  switchboard: (b, w, d) => {
    for (let i = 0; i < w; i++) {
      const x = -w / 2 + 0.5 + i
      box(b, 0.96, 1.9, d - 0.35, i % 2 ? '#7d8875' : '#87927f', x, 0, -0.1)
      box(b, 0.86, 1.05, 0.03, '#a3ab98', x, 0.72, d / 2 - 0.27)
      if (i === 1 || i === 3) screen(b, 0.6, 0.34, x, 1.52, d / 2 - 0.24, 'lines')
      else for (const s of [-1, 0, 1]) (b.part('tube', PAPER, x + s * 0.26, 1.5, d / 2 - 0.26, 0.1, 0.05, 0.1, Math.PI / 2, 0, 0, 0, 0), b.part('box', RED, x + s * 0.26, 1.52, d / 2 - 0.228, 0.014, 0.1, 0.008, 0, 0, s * 0.7, 0, 0))
      for (const y of [0.86, 1.08]) for (const s of [-1, 0, 1]) box(b, 0.12, 0.13, 0.07, b.rnd() < 0.25 ? '#a33b30' : DARK, x + s * 0.24, y, d / 2 - 0.23)
      for (const s of [-1, 0, 1]) lit(b, 0.045, 0.045, b.rnd() < 0.2 ? AMBER : GREEN, x + s * 0.24, 0.78, d / 2 - 0.245)
      box(b, 0.5, 0.3, 0.015, '#d9b23a', x, 0.24, d / 2 - 0.27), b.part('box', DARK, x, 0.39, d / 2 - 0.258, 0.05, 0.2, 0.01, 0, 0, 0.5, 0, 0)
    }
    for (let i = 0; i < 6; i++) b.beam([-w / 2 + 0.6 + i * 0.7, 1.9, -0.2], [-w / 2 + 0.6 + i * 0.7, 2.5, -d / 2 + 0.1], 0.06, b.pick(CABLES))
  },
  batteries: (b, w, d) => {
    for (const y of [0.05, 0.62, 1.19]) for (let i = 0; i < w * 2; i++) {
      const x = -w / 2 + 0.27 + i * 0.49
      box(b, 0.43, 0.42, d - 0.4, i % 2 ? '#35404a' : '#2f3942', x, y, 0)
      lit(b, 0.2, 0.03, GREEN, x, y + 0.32, d / 2 - 0.19), box(b, 0.16, 0.05, 0.06, STEEL, x, y + 0.13, d / 2 - 0.18)
    }
    for (const x of [-1, 1]) for (const z of [-1, 1]) box(b, 0.06, 1.75, 0.06, STEEL, x * (w / 2 - 0.03), 0, z * (d / 2 - 0.12))
    box(b, w, 0.05, d - 0.2, STEEL, 0, 1.72, 0)
  },

  // ── What it is heard by ──
  radios: (b, w, d) => {
    table(b, w - 0.1, d - 0.2)
    for (let i = 0; i < 4; i++) {
      const x = -w / 2 + 0.7 + i * 1.5
      for (const y of [0.74, 1.08]) {
        box(b, 0.95, 0.31, 0.5, i % 2 ? OLIVE : '#4f5a50', x, y, -0.12)
        lit(b, 0.24, 0.08, y > 1 ? AMBER : CYAN, x - 0.27, y + 0.2, 0.137, 0.8)
        for (const s of [0, 1, 2]) b.part('tube', DARK, x + 0.02 + s * 0.17, y + 0.17, 0.145, 0.052, 0.04, 0.052, Math.PI / 2, 0, 0, 0, 0)
        for (const s of [0, 1, 2, 3]) box(b, 0.05, 0.03, 0.02, PAPER, x - 0.33 + s * 0.09, y + 0.06, 0.137)
      }
    }
    screen(b, 0.62, 0.42, -0.02, 1.72, -0.16, 'lines')
    box(b, 0.06, 0.12, 0.06, DARK, -0.02, 1.39, -0.16)
    for (const x of [-1.7, 1.3]) (box(b, 0.2, 0.06, 0.08, DARK, x, 0.74, 0.28, 0.4), b.beam([x, 0.78, 0.24], [x + 0.25, 0.8, 0.06], 0.02, DARK))
    papers(b, 4, w - 1.4, 0.1, 0.745)
    for (const x of [-1, 1]) b.beam([x * (w / 2 - 0.4), 1.38, -0.2], [x * (w / 2 - 0.3), 2.6, -0.32], 0.03, STEEL)
  },

  // ── What the model is trained on ──
  racks: (b, w, d) => {
    for (let i = 0; i < w; i++) {
      const x = -w / 2 + 0.5 + i
      box(b, 0.9, 2.1, d - 0.12, '#22272d', x, 0, -0.02)
      for (let n = 0; n < 9; n++) {
        const y = 0.14 + n * 0.21
        box(b, 0.78, 0.17, 0.03, n % 4 === 3 ? '#4a545e' : '#38414a', x, y, d / 2 - 0.075)
        for (let k = 0; k < 3; k++) if (b.rnd() < 0.8) lit(b, b.span(0.04, 0.14), 0.026, b.rnd() < 0.72 ? CYAN : b.rnd() < 0.8 ? GREEN : AMBER, x - 0.26 + k * 0.2, y + 0.085, d / 2 - 0.055, 1.1)
      }
    }
    for (let i = 0; i < 8; i++) b.beam([-w / 2 + 0.4 + i * 0.72, 2.1, -0.1], [-w / 2 + 0.4 + i * 0.72, 2.6, -d / 2 + 0.08], 0.05, i % 3 ? CABLES[2] : CABLES[0])
    box(b, w - 0.3, 0.1, 0.24, STEEL, 0, 2.5, -d / 2 + 0.16)
  },
  trainingDesk: (b, w, d) => {
    table(b, w - 0.1, d - 0.2)
    screen(b, 0.78, 0.5, -0.86, 1.18, -0.12, 'lines'), screen(b, 0.78, 0.5, 0.02, 1.18, -0.16, 'lines')
    for (const x of [-0.86, 0.02]) box(b, 0.07, 0.2, 0.07, DARK, x, 0.74, -0.16), box(b, 0.28, 0.02, 0.2, DARK, x, 0.74, -0.14)
    box(b, 0.46, 0.025, 0.16, STEEL_DARK, -0.42, 0.74, 0.2)
    b.part('tube', '#c9c4b4', 0.72, 0.8, 0.1, 0.045, 0.11), papers(b, 3, 0.3, 0.1, 0.745)
  },

  // ── What they plan by ──
  warTable: (b, w, d) => {
    box(b, w - 0.4, 0.7, d - 0.5, OLIVE_DARK, 0, 0.06, 0)
    box(b, w - 0.12, 0.1, d - 0.12, WOOD_DARK, 0, 0.76, 0)
    box(b, w - 0.34, 0.012, d - 0.34, '#c9c2a2', 0, 0.86, 0)
    // The town in small: its streets, its blocks, the camp; and what is known to come.
    for (const z of [-0.72, 0.1, 0.86]) box(b, w - 0.5, 0.006, 0.09, '#8f8b80', 0, 0.872, z)
    for (const x of [-1.9, -0.5, 0.9, 2.1]) box(b, 0.09, 0.007, d - 0.5, '#8f8b80', x, 0.872, 0)
    for (const x of [-2.35, -1.2, 0.2, 1.5]) for (const z of [-0.98, -0.32, 0.48]) for (let i = 0; i < 2; i++) b.box(b.span(0.22, 0.46), b.span(0.06, 0.24), b.span(0.16, 0.3), b.pick(['#a9a493', '#9a9585', '#b7b2a0']), x + (i - 0.5) * 0.56, 0.872, z + b.span(-0.06, 0.06))
    box(b, 0.5, 0.02, 0.36, '#6f8a4a', -0.02, 0.874, 1.06)
    for (const [x, z, c] of [[0.1, 1.05, CYAN], [-0.1, 1.12, CYAN], [2.45, -0.5, RED], [2.3, 0.3, RED], [-1.55, -1.1, RED], [1.0, -1.15, RED], [-0.8, 0.7, CYAN]] as const) (b.part('cone', c, x, 0.99, z, 0.045, 0.2, 0.045, 0, 0, 0, 0.3, 0))
    b.part('box', PAPER, -2.3, 0.88, 1.02, 0.5, 0.012, 0.34, 0, 0.2), box(b, 0.3, 0.05, 0.2, DARK, 2.2, 0.87, 1.04, -0.3)
  },
  // ── What links it to the network ──
  // Switches in an open frame, and beside them a dish on its three legs.
  uplink: (b, w, d) => {
    const at = -w / 2 + 0.55
    for (const s of [-1, 1]) box(b, 0.06, 1.8, 0.5, STEEL_DARK, at + s * 0.42, 0, -0.1)
    for (let n = 0; n < 7; n++) {
      const y = 0.16 + n * 0.23
      box(b, 0.78, 0.17, 0.46, n % 3 === 1 ? '#3d5a74' : '#2b3138', at, y, -0.1)
      for (let k = 0; k < 8; k++) lit(b, 0.04, 0.03, b.rnd() < 0.75 ? GREEN : AMBER, at - 0.31 + k * 0.088, y + 0.11, 0.137, 1)
      if (n < 6) b.beam([at - 0.3 + n * 0.1, y + 0.04, 0.14], [at - 0.2 + n * 0.08, y + 0.27, 0.14], 0.025, b.pick(CABLES))
    }
    const [x, y] = [w / 2 - 0.85, 1.35]
    for (const [dx, dz] of [[-0.45, 0.25], [0.45, 0.25], [0, -0.35]]) b.beam([x, y - 0.3, -0.05], [x + dx, 0, dz * d], 0.05, STEEL)
    b.part('tube', '#c9cec9', x, y, 0, 1.25, 0.05, 1.25, 1.15)
    b.part('tube', '#aab1ae', x, y + 0.02, 0.05, 0.95, 0.02, 0.95, 1.15)
    b.beam([x, y - 0.5, 0.18], [x, y + 0.12, 0.45], 0.035, STEEL_DARK)
    box(b, 0.12, 0.12, 0.12, DARK, x, y + 0.08, 0.42)
    b.beam([x, y - 0.35, -0.05], [at + 0.4, 0.05, -0.1], 0.04, CABLES[0])
  },
  mapBoard: (b, w, d) => {
    for (const x of [-1, 1]) (b.beam([x * (w / 2 - 0.25), 0, d / 2 - 0.15], [x * (w / 2 - 0.3), 2, -0.1], 0.06, WOOD_DARK), b.beam([x * (w / 2 - 0.25), 0, -d / 2 + 0.1], [x * (w / 2 - 0.3), 1.8, -0.1], 0.05, WOOD_DARK))
    b.part('box', WOOD, 0, 1.36, 0.02, w - 0.35, 1.15, 0.04, -0.12)
    b.part('box', '#cfd0b4', 0, 1.36, 0.05, w - 0.5, 1.02, 0.02, -0.12)
    for (const [x, y, l, a] of [[-0.5, 1.5, 1.4, 0.2], [0.35, 1.25, 1.5, -0.3], [0, 1.6, 1, 1.3]] as const) b.part('box', '#8f8b80', x, y, 0.066 - (y - 1.36) * 0.12, l, 0.04, 0.01, -0.12, 0, a, 0, 0)
    for (let i = 0; i < 8; i++) { const y = b.span(1, 1.75); b.part('box', b.pick([RED, RED, '#2f6fb0']), b.span(-1, 1), y, 0.075 - (y - 1.36) * 0.12, 0.07, 0.07, 0.02, -0.12, 0, 0, 0, 0) }
  },
  fieldDesk: (b, w, d) => {
    table(b, w - 0.2, d - 0.2)
    b.in(-0.6, 0.74, -0.08, 0.15, () => (box(b, 0.42, 0.03, 0.3, STEEL_DARK, 0, 0, 0), b.part('box', DARK, 0, 0.17, -0.18, 0.42, 0.3, 0.02, -0.25), b.part('box', CYAN, 0, 0.17, -0.165, 0.37, 0.25, 0.012, -0.25, 0, 0, 0.45, 0)))
    papers(b, 5, 1, 0.3, 0.745)
    b.part('tube', '#c9c4b4', 0.25, 0.8, -0.2, 0.045, 0.11), box(b, 0.3, 0.2, 0.24, OLIVE_DARK, 0.95, 0.74, -0.06, 0.2)
  },
  flagStand: (b) => {
    b.part('tube', STEEL_DARK, 0, 0.04, 0, 0.24, 0.08), box(b, 0.045, 2.35, 0.045, WOOD, 0, 0, 0)
    b.part('gem', '#d6b04a', 0, 2.4, 0, 0.055, 0.09, 0.055)
    for (let i = 0; i < 6; i++) box(b, 0.09, 1.25 - i * 0.05, 0.05, i % 2 ? '#35506e' : '#3d5b7c', 0.07 + i * 0.075, 1.05 + i * 0.05, i % 2 ? 0.05 : 0.02)
    box(b, 0.12, 0.12, 0.02, '#e6e2d6', 0.25, 1.72, 0.085, 0)
  },
  ammoCrates: (b, w) => {
    for (const [x, y, c] of [[-w / 2 + 0.55, 0, OLIVE], [0.1, 0, OLIVE_DARK], [w / 2 - 0.5, 0, OLIVE], [-0.42, 0.4, OLIVE], [0.52, 0.4, WOOD]] as const) {
      b.box(0.86, 0.38, 0.62, c, x, y, b.span(-0.05, 0.05), b.span(-0.08, 0.08))
      box(b, 0.3, 0.09, 0.02, PAPER, x, y + 0.14, 0.345), box(b, 0.12, 0.05, 0.05, STEEL, x, y + 0.3, 0.345)
    }
  },
  stove: (b) => {
    b.part('tube', '#3a3d40', 0, 0.45, 0, 0.27, 0.62), b.part('tube', '#2c2f32', 0, 0.78, 0, 0.29, 0.05), b.part('tube', STEEL_DARK, 0, 1.75, -0.1, 0.07, 1.95)
    for (let i = 0; i < 3; i++) b.beam([Math.cos(i * 2.1) * 0.2, 0.18, Math.sin(i * 2.1) * 0.2], [Math.cos(i * 2.1) * 0.27, 0, Math.sin(i * 2.1) * 0.27], 0.04, '#2c2f32')
    box(b, 0.2, 0.14, 0.02, '#1c1e20', 0, 0.38, 0.262), lit(b, 0.12, 0.05, '#ff8a3a', 0, 0.45, 0.276, 1.2)
    b.part('tube', STEEL, 0.05, 0.9, 0.03, 0.11, 0.18)
  },
}

/** Canvas over poles, a floor of planks laid on the ground, and its emblem: a plain ring round a square. */
const hung = (b: Builder) => {
  for (const x of [4.3, 8.65, 13, 17.35, 21.7]) box(b, 0.09, 2.95, 0.09, STEEL, x, 0, 0.05)
  box(b, 26, 0.08, 0.08, STEEL, 13, 2.75, 0.05)
}
const emblem = (b: Builder) => {
  box(b, 1.9, 1.15, 0.03, '#35506e', 0, 1.6, 0.03)
  for (const s of [-1, 1]) (box(b, 0.62, 0.09, 0.03, PAPER, 0, 2.17 + s * 0.27, 0.05), box(b, 0.09, 0.62, 0.03, PAPER, s * 0.27, 1.87, 0.05))
  box(b, 0.24, 0.24, 0.03, PAPER, 0, 2.06, 0.05)
}

export const ALLIANCE_LOOK: RoomLook = {
  floor: '#7e7355', wall: '#666b45', trim: '#4c5134', laid: 'boards',
  fixture: (b, f, w, d) => ALLIANCE[f.kind]?.(b, w, d),
  more: hung,
  hung: [{ side: 'west', at: 8, model: emblem }, { side: 'east', at: 8.5, model: emblem }],
  lamps: [[3.5, 2.5, 3], [13, 2.5, 3], [22, 2.5, 3], [13, 2.5, 8.5], [5, 2.5, 8]],
}
