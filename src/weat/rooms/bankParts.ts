// What both banks have in them (bankModel.ts, escapeModel.ts): glass to serve through and to sit behind, machines that
// gave out money, a vault's boxes. Each a model of its real size (m), its foot on the floor under its middle and its
// front to +z.

import type { Builder } from '../model'
import type { RoomPlan, Fixture } from '../rooms'
import { TURN } from '../spots'
import { BLACK, box, light, STEEL, STEEL_DARK } from './shopParts'

export type Make = (b: Builder, w: number, d: number, f: Fixture) => void
/** What of a kind is clear glass: drawn where each of that kind stands. */
export const glassOf = (kinds: Record<string, Make>) => (b: Builder, plan: RoomPlan) => {
  for (const f of plan.fixtures) {
    const isTurned = f.faces === 'east' || f.faces === 'west'
    if (f.kind in kinds) b.in(f.x + f.w / 2, 0, f.z + f.d / 2, TURN[f.faces], () => kinds[f.kind](b, isTurned ? f.d : f.w, isTurned ? f.w : f.d, f))
  }
}

export const GLASS = '#bfe6f0'
const SCREEN = '#22303b'
const PAPER = '#ecebe4'
const NOTES = ['#8aa37a', '#7b9670', '#9cb08c'] as const

/** A round slab about (x, y, z), its foot there: `r` to its edge, `high`, standing on it; `isUp`: on its edge, as a wheel stands, its face to +z. `k`: how deep it is of how wide. */
export function disc(b: Builder, c: string, x: number, y: number, z: number, r: number, high: number, { isUp = false, k = 1 } = {}) {
  const n = 20
  const [at, normal]: [number[], number[]] = [[], []]
  // (Made with its face to +z, and laid down where it is not to stand up.)
  const put = (to: number[], u: number, v: number, w: number) => (isUp ? to.push(u, v, w) : to.push(u, w, -v))
  const edge = (i: number) => [Math.cos((i / n) * Math.PI * 2), Math.sin((i / n) * Math.PI * 2)]
  for (let i = 0; i < n; i++) {
    const [[a, e], [f, g]] = [edge(i), edge(i + 1)]
    for (const [u, v] of [[0, 0], [a, e], [f, g]]) (put(at, u * r, v * r * k, high), put(normal, 0, 0, 1))
    for (const [u, v, w] of [[a, e, 0], [f, g, 0], [f, g, high], [a, e, 0], [f, g, high], [a, e, high]]) (put(at, u * r, v * r * k, w), put(normal, u, v, 0))
  }
  b.in(x, y, z, 0, () => b.faces(c, at, normal))
}
/** Paper money nobody picks up any more. */
export const notes: Make = (b, w, d) => {
  for (let i = 0; i < w * d * 9; i++) b.box(0.17, 0.004, 0.075, b.pick(NOTES), b.span(-w / 2 + 0.1, w / 2 - 0.1), 0.003 + i * 0.002, b.span(-d / 2 + 0.1, d / 2 - 0.1), b.span(0, 6), 0.05)
}
/** Bundles of it, in a heap on `y`. */
export const bundles = (b: Builder, n: number, y: number, w: number, d: number) => {
  for (let i = 0; i < n; i++) {
    const at = [b.span(-w / 2, w / 2), y + (i % 3) * 0.045, b.span(-d / 2, d / 2)] as const
    b.in(...at, b.span(0, 6), () => (box(b, 0.17, 0.045, 0.08, b.pick(NOTES), 0, 0, 0), box(b, 0.04, 0.047, 0.082, PAPER, 0, 0, 0)))
  }
}
/** A screen on its foot, on `y`; dead, unless it has a light. */
export const screen = (b: Builder, x: number, y: number, z: number, ry: number, glow?: string) =>
  b.in(x, y, z, ry, () => {
    box(b, 0.2, 0.02, 0.15, BLACK, 0, 0, 0)
    box(b, 0.05, 0.14, 0.03, BLACK, 0, 0.02, -0.01)
    box(b, 0.5, 0.31, 0.03, BLACK, 0, 0.13, 0)
    if (glow) light(b, 0.46, 0.27, 0.01, glow, 0, 0.15, 0.017, 0.7)
    else box(b, 0.46, 0.27, 0.01, SCREEN, 0, 0.15, 0.017)
  })
/** Slips and forms on `y`. */
export const slips = (b: Builder, n: number, y: number, w: number, d: number) => {
  for (let i = 0; i < n; i++) b.box(b.pick([0.2, 0.17]), 0.004, b.pick([0.28, 0.08]), PAPER, b.span(-w / 2, w / 2), y + i * 0.003, b.span(-d / 2, d / 2), b.span(-1, 1), 0.03)
}
/** An armchair of `c`, on feet of `foot`. */
export const armchair = (b: Builder, c: string, foot: string) => {
  for (const x of [-1, 1]) for (const z of [-1, 1]) box(b, 0.04, 0.14, 0.04, foot, x * 0.31, 0, z * 0.28)
  box(b, 0.72, 0.16, 0.68, c, 0, 0.14, 0)
  b.box(0.52, 0.13, 0.54, c, 0, 0.3, 0.05, 0, 0.1)
  for (const s of [-1, 1]) box(b, 0.11, 0.32, 0.66, c, s * 0.31, 0.28, 0.01)
  b.part('box', c, 0, 0.58, -0.28, 0.72, 0.58, 0.14, -0.14, 0, 0, 0, 0)
}
/** A chair on a wheeled foot, at a desk. */
export const deskChair = (b: Builder, c: string) => {
  for (let i = 0; i < 5; i++) b.beam([0, 0.07, 0], [Math.cos(i * 1.256) * 0.26, 0.04, Math.sin(i * 1.256) * 0.26], 0.04, BLACK)
  box(b, 0.05, 0.38, 0.05, STEEL_DARK, 0, 0.07, 0)
  box(b, 0.48, 0.08, 0.46, c, 0, 0.44, 0)
  b.part('box', c, 0, 0.82, -0.24, 0.45, 0.56, 0.06, -0.1, 0, 0, 0, 0)
}
/** The machines that gave out money, side by side in a wall of `wall`: `of`, the colours of their faces and of the band over them; one of them forced. */
export const machines = (b: Builder, w: number, d: number, of: { wall: string; face: string; band: string; glow: string; forced: number }, high = 2.15) => {
  const n = Math.floor(w / 1.2)
  const front = d / 2 - 0.3
  box(b, w, high, d - 0.4, of.wall, 0, 0, -0.1)
  box(b, w + 0.04, 0.34, d - 0.3, of.band, 0, high - 0.36, -0.08)
  light(b, w - 0.2, 0.04, 0.03, of.glow, 0, high - 0.42, front + 0.03, 1.5)
  for (let i = 0; i < n; i++)
    b.in(-w / 2 + (w / n) * (i + 0.5), 0, front, 0, () => {
      const isForced = i === of.forced
      box(b, 0.78, 1.52, 0.1, of.face, 0, 0.1, 0.03)
      if (isForced) box(b, 0.62, 0.58, 0.02, BLACK, 0, 0.16, 0.085)
      else box(b, 0.62, 0.56, 0.02, of.wall, 0, 0.16, 0.085)
      // (Its door, prised out of its frame, and the drawers behind it.)
      if (isForced) {
        b.part('box', of.wall, 0.42, 0.42, 0.32, 0.05, 0.6, 0.58, 0.06, -0.35, 0.05, 0, 0)
        for (const y of [0.22, 0.38, 0.54]) box(b, 0.5, 0.1, 0.05, STEEL, 0, y, 0.09)
        b.beam([-0.1, 0.02, 0.62], [0.5, 0.03, 0.86], 0.035, '#8a4038')
      }
      // The ledge with its keys, the screen over it, and what cards and notes go through.
      box(b, 0.7, 0.05, 0.24, STEEL_DARK, 0, 0.82, 0.16)
      b.part('box', STEEL, -0.08, 0.88, 0.17, 0.24, 0.02, 0.17, 0.2, 0, 0, 0, 0)
      for (let k = 0; k < 6; k++) b.part('box', BLACK, -0.15 + (k % 3) * 0.07, 0.895, 0.14 + Math.floor(k / 3) * 0.07, 0.045, 0.015, 0.045, 0.2, 0, 0, 0, 0)
      box(b, 0.5, 0.4, 0.02, BLACK, -0.06, 1.06, 0.08)
      if (isForced) box(b, 0.44, 0.34, 0.01, SCREEN, -0.06, 1.09, 0.093)
      else light(b, 0.44, 0.34, 0.01, of.glow, -0.06, 1.09, 0.093, 0.8)
      box(b, 0.12, 0.05, 0.05, BLACK, 0.28, 1.3, 0.09)
      light(b, 0.12, 0.015, 0.03, '#6fd08a', 0.28, 1.25, 0.09, 1)
      box(b, 0.36, 0.05, 0.03, BLACK, -0.02, 0.75, 0.09)
    })
}

// ── The vault ──

/** Little steel doors from the floor up, two keys to each; some of them forced, and drawn out. */
export const deposit = (body: string, front: string): Make => (b, w, d) => {
  const [H, rows, cols] = [2, 7, Math.round(w * 2.5)]
  box(b, w, H, d - 0.35, body, 0, 0, -0.17)
  const [cw, ch, z] = [w / cols, (H - 0.1) / rows, d / 2 - 0.34]
  for (let i = 0; i < cols; i++)
    for (let j = 0; j < rows; j++) {
      const [x, y] = [-w / 2 + cw * (i + 0.5), 0.05 + ch * j]
      if (b.rnd() < 0.16) {
        box(b, cw - 0.04, ch - 0.04, 0.012, BLACK, x, y + 0.02, z)
        if (b.rnd() < 0.6) b.part('box', front, x - cw / 2 + 0.03, y + ch / 2, z + 0.15, 0.02, ch - 0.05, cw - 0.06, 0, 0.35, 0, 0, 0)
        else box(b, cw - 0.09, 0.1, 0.3, STEEL, x, y + 0.03, z + 0.12)
      } else {
        b.box(cw - 0.025, ch - 0.025, 0.02, front, x, y + 0.0125, z, 0, 0.05)
        box(b, 0.09, 0.035, 0.012, '#b99a4e', x + cw * 0.18, y + ch * 0.45, z + 0.014)
      }
    }
}
/** A safe as high as a waist, its door ajar. */
export const safe: Make = (b, w, d) => {
  const [W, H, D] = [w - 0.7, 1.35, d - 0.3]
  box(b, W, H, D, '#3b454c', 0, 0, -0.06)
  box(b, W - 0.16, H - 0.18, 0.02, BLACK, 0, 0.09, D / 2 - 0.05)
  for (const y of [0.5, 0.9]) box(b, W - 0.18, 0.03, 0.02, STEEL, 0, y, D / 2 - 0.035)
  b.in(-W / 2 + 0.02, 0, D / 2 - 0.04, -0.85, () => {
    box(b, W - 0.04, H - 0.06, 0.1, '#4a565e', W / 2 - 0.02, 0.03, 0.05)
    b.tube(STEEL, W / 2 + 0.05, 0.85, 0.13, 0.1, 0.05, Math.PI / 2)
    b.beam([W / 2 - 0.12, 0.55, 0.14], [W / 2 + 0.22, 0.55, 0.14], 0.04, STEEL)
  })
}
/** A cart of canvas and steel, with bundles in it. */
export const cart: Make = (b, w, d) => {
  const [W, D] = [w - 0.4, d - 0.35]
  for (const x of [-1, 1]) for (const z of [-1, 1]) (box(b, 0.04, 0.95, 0.04, STEEL, (x * W) / 2, 0.08, (z * D) / 2), b.tube(BLACK, (x * W) / 2, 0.05, (z * D) / 2, 0.05, 0.05, 0, Math.PI / 2))
  for (const y of [0.18, 0.7]) box(b, W, 0.03, D, STEEL_DARK, 0, y, 0)
  bundles(b, 14, 0.73, W - 0.25, D - 0.2)
  for (let i = 0; i < 3; i++) b.part('ball', '#a08f6a', -W / 3 + i * (W / 3), 0.38, 0, 0.17, 0.2, 0.17)
}

// ── Before the counters ──

/** Posts with a belt of `c` from one to the next; `down`: the last has fallen. */
export const rails = (b: Builder, w: number, c: string, post = '#33393f') => {
  const n = Math.max(1, Math.round(w / 1.7))
  for (let i = 0; i <= n; i++) {
    const x = -w / 2 + 0.2 + ((w - 0.4) * i) / n
    b.tube(post, x, 0.02, 0, 0.17, 0.04)
    b.tube(post, x, 0.5, 0, 0.035, 0.96)
    b.tube(STEEL, x, 0.99, 0, 0.045, 0.04)
    if (i < n) box(b, (w - 0.4) / n - 0.06, 0.06, 0.015, c, x + (w - 0.4) / n / 2, 0.86, 0)
  }
}
/** One of them on its side, its belt let out over the floor. */
export const railDown = (b: Builder, c: string, post = '#33393f') => b.in(0, 0, 0, 0.5, () => {
  b.beam([-0.45, 0.06, 0], [0.45, 0.04, 0], 0.06, post)
  b.part('tube', post, -0.47, 0.17, 0, 0.17, 0.04, 0.17, 0, 0, Math.PI / 2)
  b.part('box', c, 0.75, 0.01, 0.16, 0.8, 0.012, 0.06, 0, -0.4, 0, 0, 0)
})
/** A great window, its sill low, in a frame of `c`; `planks`: boarded up. */
export const windowOf = (w: number, c: string, planks = false) => (b: Builder) => {
  const [y, h] = [0.45, 2]
  b.pane(w, h, 0, y, 0.022, planks ? 0.15 : 1)
  for (const s of [-1, 1]) box(b, 0.07, h + 0.14, 0.06, c, s * (w / 2 + 0.035), y - 0.07, 0.03)
  for (const at of [y - 0.07, y + h]) box(b, w, 0.07, 0.06, c, 0, at, 0.03)
  if (w > 2) box(b, 0.05, h, 0.05, c, 0, y, 0.03)
  if (planks) for (let i = 0; i < 5; i++) b.part('box', b.pick(['#8a6a43', '#7b5d3a']), 0, y + 0.22 + i * 0.4, 0.075, w + 0.2, 0.27, 0.03, 0, 0, b.span(-0.05, 0.05))
}
