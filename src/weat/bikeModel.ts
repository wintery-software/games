// What goes on two wheels, as it is drawn: a frame that stands still, and all that turns on it, which is one mesh more
// (bikeWheels.ts moves its corners): the wheels, the fork and the bars that are steered, the cranks and the pedals. By
// the measures of real ones (bikeFit.ts, bikes.ts), with no maker's name or mark. Its front to +z, its left to +x.

import * as T from 'three'

import { bikeOf, BIKES, paintOf, type BikeKind } from './bikes'
import { FITS, type Fit } from './bikeFit'
import type { CarHarm } from './carHarm'
import { Builder } from './model'

type Corner = readonly [x: number, y: number, z: number]
/** What moves together, and how: with a wheel's axle; with the bars; with the cranks; or a pedal at the end of one, that stays level. */
export type Moving = 'rear' | 'front' | 'steers' | 'cranks' | 'pedalR' | 'pedalL'
export type BikeMoving = { geometry: T.BufferGeometry; each: readonly { is: Moving; from: number; to: number }[]; kind: BikeKind }
/** `brakes`: what is lit as it slows. */
export type BikeParts = { body: T.BufferGeometry; brakes: T.BufferGeometry; moving: BikeMoving }

const [RUBBER, BLACK, DARK, METAL, BRIGHT] = ['#1b1c1e', '#232528', '#33373b', '#8d959b', '#b9bfc3']
const LENS = '#fff4d8'
const RED = '#c22a20'
/** The frame's colour, and what goes with it. */
const COLOURS: Record<BikeKind, readonly (readonly [string, string])[]> = {
  roadBike: [['#b8342c', '#e8e6e0'], ['#2f5f8f', '#dfe4e6'], ['#e3e1da', '#2b2e31'], ['#2d3134', '#c9a13a']],
  mountainBike: [['#3f7d56', '#e0ddd2'], ['#cf6a2b', '#25282b'], ['#3a4a63', '#d5b04c'], ['#6a6f73', '#b8342c']],
  electricBike: [['#4d5a5f', '#7fc4c0'], ['#8a3b34', '#25282b'], ['#c8c3b4', '#3f7d56'], ['#2f4f6d', '#d8d4c8']],
  scooter: [['#d9dcdc', '#3f9d6c'], ['#2c2f32', '#e0b23a'], ['#d9dcdc', '#d0603a'], ['#2c2f32', '#5aa3c7']],
  motorcycle: [['#8e2b26', '#d9d5ca'], ['#2b3c50', '#c9ccce'], ['#2a2c2e', '#b7862f'], ['#5c6552', '#d3cfc2']],
}
const BURNT = ['#3a322d', '#2a2523', '#4a3228'] as const

const V = (p: Corner) => new T.Vector3(...p)

/** Builds what round and bent pipes, wheels and shells are made of, with as few corners as they are seen round by. */
class BikeMaker {
  constructor(
    private readonly b: Builder,
    private readonly burnt = false,
  ) {}
  glow = 0
  private tone = (c: string) => (this.burnt ? BURNT[c === RUBBER || c === BLACK ? 1 : c === METAL || c === BRIGHT ? 2 : 0] : c)
  private tri(c: string, p: readonly T.Vector3[], n: readonly T.Vector3[]) {
    const flat = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]))
    if (flat.lengthSq() < 1e-14) return
    const [i, j] = flat.dot(n[0].clone().add(n[1]).add(n[2])) < 0 ? [2, 1] : [1, 2]
    this.b.faces(this.tone(c), [p[0], p[i], p[j]].flatMap((v) => v.toArray()), [n[0], n[i], n[j]].flatMap((v) => v.toArray()), this.glow)
  }
  /** Rows of points round a line, each joined to the next. */
  private skin(c: string, rows: readonly (readonly T.Vector3[])[], normals: readonly (readonly T.Vector3[])[], isRound = true) {
    for (let r = 1; r < rows.length; r++)
      for (let i = 0, n = rows[r].length; i < (isRound ? n : n - 1); i++) {
        const k = (i + 1) % n
        this.tri(c, [rows[r - 1][i], rows[r - 1][k], rows[r][k]], [normals[r - 1][i], normals[r - 1][k], normals[r][k]])
        this.tri(c, [rows[r - 1][i], rows[r][k], rows[r][i]], [normals[r - 1][i], normals[r][k], normals[r][i]])
      }
  }
  /** A pipe along some points; `r`: how thick, all along or at each; `flat`: so many times as wide across as it is high; `isOpen`: its ends are not seen. */
  pipe(c: string, points: readonly Corner[], r: number | readonly number[], n = 6, flat = 1, isOpen = false) {
    const at = points.map(V)
    const thick = (i: number) => (typeof r === 'number' ? r : r[i])
    const ways = at.map((_, i) => at[Math.min(at.length - 1, i + 1)].clone().sub(at[Math.max(0, i - 1)]).normalize())
    const across = new T.Vector3(1, 0, 0)
    const [rows, normals]: T.Vector3[][][] = [[], []]
    let side = Math.abs(ways[0].x) > 0.9 ? new T.Vector3(0, 0, 1) : across
    ways.forEach((way, i) => {
      side = side.clone().addScaledVector(way, -side.dot(way)).normalize()
      const up = way.clone().cross(side)
      const [row, out]: T.Vector3[][] = [[], []]
      for (let k = 0; k < n; k++) {
        const a = ((k + 0.5) / n) * Math.PI * 2
        const [x, y] = [Math.cos(a) * flat, Math.sin(a)]
        out.push(side.clone().multiplyScalar(Math.cos(a) / flat).addScaledVector(up, y).normalize())
        row.push(at[i].clone().addScaledVector(side, x * thick(i)).addScaledVector(up, y * thick(i)))
      }
      rows.push(row)
      normals.push(out)
    })
    this.skin(c, rows, normals)
    if (isOpen) return
    for (const [i, s] of [[0, -1], [rows.length - 1, 1]] as const) {
      const out = ways[i].clone().multiplyScalar(s)
      for (let k = 1; k < n - 1; k++) this.tri(c, [rows[i][0], rows[i][k], rows[i][k + 1]], [out, out, out])
    }
  }
  /** What is turned about an axle across it, its middle at (x, y, z): how far out to its left, and how far from the axle, for each ring. */
  turned(c: string, [x, y, z]: Corner, rings: readonly (readonly [out: number, r: number])[], n: number, from = 0, share = 1) {
    const m = Math.ceil(n * share)
    const isWhole = share === 1
    const rows = rings.map(([out, r]) => Array.from({ length: isWhole ? m : m + 1 }, (_, i) => {
      const a = from + (i / n) * Math.PI * 2
      return new T.Vector3(x + out, y + Math.sin(a) * r, z + Math.cos(a) * r)
    }))
    const normals = rings.map((_, k) => {
      const [p, q] = [rings[Math.max(0, k - 1)], rings[Math.min(rings.length - 1, k + 1)]]
      const [dOut, dR] = [q[0] - p[0], q[1] - p[1]]
      const l = Math.hypot(dOut, dR) || 1
      return rows[k].map((_, i) => {
        const a = from + (i / n) * Math.PI * 2
        return new T.Vector3(-dR / l, (Math.sin(a) * dOut) / l, (Math.cos(a) * dOut) / l)
      })
    })
    this.skin(c, rows, normals, isWhole)
  }
  /** A tyre: a ring of rubber, its rim inside it, spokes or a few broad arms, and a hub. */
  wheel(z: number, r: number, thick: number, { n = 20, spokes, rim, hub, colour = METAL, isBroad = false, squash = 0 }: { n?: number; spokes: number; rim: number; hub: number; colour?: string; isBroad?: boolean; /** Flat, it is lower by so much. */ squash?: number }) {
    const at: Corner = [0, r, z]
    const t = thick * (1 - squash * 0.5)
    const mid = r - thick
    // (One as thin as a road bicycle's is round enough with a single ring outermost.)
    const out: [number, number][] = thick < 0.02 ? [[0, r]] : [[-t * 0.62, mid + t * 0.78], [t * 0.62, mid + t * 0.78]]
    this.turned(RUBBER, at, [[-t * 0.55, mid - thick * 0.85], [-t, mid], ...out, [t, mid], [t * 0.55, mid - thick * 0.85]], n)
    const inner = mid - thick * 0.8
    this.turned(colour, at, isBroad ? [[t * 0.55, inner], [t * 0.5, inner - rim], [-t * 0.5, inner - rim], [-t * 0.55, inner]] : [[t * 0.55, inner], [0, inner - rim], [-t * 0.55, inner]], n)
    this.turned(DARK, at, [[-hub * 1.6, 0], [-hub * 1.2, hub], [hub * 1.2, hub], [hub * 1.6, 0]], 6)
    const outer = inner - rim * 0.6
    for (let i = 0; i < spokes; i++) {
      const a = (i / spokes) * Math.PI * 2
      const [s, c] = [Math.sin(a), Math.cos(a)]
      if (isBroad) {
        this.pipe(colour, [[0, r + s * hub * 0.7, z + c * hub * 0.7], [0, r + s * outer, z + c * outer]], [t * 0.42, t * 0.3], 4, 1.2, true)
        continue
      }
      // (A wire: three faces of it are enough. One leans to the left, the next to the right.)
      const side = (i % 2 ? 1 : -1) * hub * 1.2
      const off = (i % 4 < 2 ? 1 : -1) * 0.35
      this.pipe(BRIGHT, [[side, r + Math.sin(a + off) * hub, z + Math.cos(a + off) * hub], [0, r + s * outer, z + c * outer]], 0.0026, 3, 1, true)
    }
  }
  /** A slab with round edges through some rings, each a height and an outline: x and z half as large, and where its middle is along z. */
  shell(c: string, rings: readonly { y: number; w: number; l: number; z: number }[], n = 10, x = 0) {
    const round = (v: number) => Math.sign(v) * Math.abs(v) ** 0.7
    const rows = rings.map(({ y, w, l, z }) => Array.from({ length: n }, (_, i) => {
      const a = ((i + 0.5) / n) * Math.PI * 2
      return new T.Vector3(x + round(Math.cos(a)) * w, y, z + round(Math.sin(a)) * l)
    }))
    const mid = rows.map((row) => row.reduce((s, p) => s.add(p), new T.Vector3()).multiplyScalar(1 / n))
    const normals = rows.map((row, k) => row.map((p) => {
      const [low, high] = [rings[Math.max(0, k - 1)], rings[Math.min(rings.length - 1, k + 1)]]
      const out = p.clone().sub(mid[k])
      const slope = (low.w + low.l - high.w - high.l) / 2 / (high.y - low.y || 1)
      out.normalize()
      return out.setY(Math.max(-3, Math.min(3, slope))).normalize()
    }))
    this.skin(c, rows, normals)
    for (const [k, s] of [[0, -1], [rows.length - 1, 1]] as const) for (let i = 1; i < n - 1; i++) this.tri(c, [rows[k][0], rows[k][i], rows[k][i + 1]], [0, 0, 0].map(() => new T.Vector3(0, s, 0)))
  }
}

/** A point along the line it is steered about, so far up it from where that is told, and so far before it. */
const onSteer = ({ steers: { y, z, back } }: Fit, up: number, before = 0, x = 0): Corner => [x, y + Math.cos(back) * up + Math.sin(back) * before, z - Math.sin(back) * up + Math.cos(back) * before]
const mirrored = (points: readonly Corner[], s: number): Corner[] => points.map(([x, y, z]) => [x * s, y, z])

type Made = { frame: BikeMaker; brakes: BikeMaker; /** Its lamp's glass, on what is steered: lit while it is ridden. */ lens: (m: BikeMaker, glow: number, from: Corner, to: Corner, r: number, n?: number) => void; /** What is built meanwhile moves so. */ moves: (is: Moving, f: (m: BikeMaker) => void) => void; paint: string; trim: string; flat: number }

function saddle(m: BikeMaker, { y, z }: { y: number; z: number }, w: number, l: number) {
  m.shell(BLACK, [{ y: y - 0.045, w: w * 0.22, l: l * 0.36, z }, { y: y - 0.022, w: w * 0.44, l: l * 0.48, z: z - 0.01 }, { y, w: w * 0.34, l: l * 0.44, z: z - 0.01 }], 8)
  m.pipe(BLACK, [[0, y - 0.022, z + l * 0.3], [0, y - 0.012, z + l * 0.56]], [w * 0.2, w * 0.12], 5, 1.2)
}
/** Chainring, cranks and pedals; the chain from there to the back wheel. */
function drive({ frame, moves }: Made, kind: BikeKind, ring: number) {
  const { pedals } = FITS[kind]
  const { axle, r } = BIKES[kind]
  const { y, z, crank, x } = pedals!
  moves('cranks', (m) => {
    m.turned(DARK, [-0.045, y, z], [[0.004, 0], [0.004, ring], [-0.004, ring], [-0.004, 0]], 14)
    m.turned(METAL, [-0.045, y, z], [[-0.005, ring * 0.72], [-0.007, ring * 0.6], [-0.007, 0]], 10)
    for (const s of [-1, 1]) m.pipe(METAL, [[s * 0.062, y, z], [s * (x - 0.03), y - s * crank, z]], [0.014, 0.01], 5)
  })
  for (const s of [-1, 1]) moves(s < 0 ? 'pedalR' : 'pedalL', (m) => m.shell(BLACK, [{ y: y - s * crank - 0.012, w: 0.045, l: 0.04, z }, { y: y - s * crank + 0.012, w: 0.045, l: 0.04, z }], 6, s * (x + 0.015)))
  for (const up of [1, -1]) frame.pipe(DARK, [[-0.05, y + up * ring, z], [-0.05, r + up * 0.032, -axle]], 0.0045, 3)
  moves('rear', (m) => m.turned(METAL, [-0.045, r, -axle], [[0.014, 0.05], [0.004, 0.038], [-0.006, 0.026], [-0.006, 0]], 10))
}
/** A disc brake's disc on a wheel. */
const disc = (m: BikeMaker, z: number, r: number, size: number, x: number) => m.turned(BRIGHT, [x, r, z], [[0.002, size * 0.55], [0.002, size], [-0.002, size], [-0.002, size * 0.55]], 14)
/** What it leans on when it stands. */
const stand = (m: BikeMaker, y: number, z: number, x = 0.06) => m.pipe(DARK, [[x * 0.6, y, z], [x + 0.13, 0.005, z - 0.09]], 0.008, 4)

function roadBike(made: Made) {
  const { frame: m, moves, paint, trim, flat } = made
  const fit = FITS.roadBike
  const { axle: a, r } = BIKES.roadBike
  const [bb, seat] = [fit.pedals!, fit.seat!]
  const back = (up: number): Corner => [0, bb.y + 0.959 * up, bb.z - 0.284 * up]
  const spec = { spokes: 16, rim: 0.028, hub: 0.017, colour: BLACK, n: 22 }
  moves('rear', (w) => w.wheel(-a, r, 0.0145, { ...spec, squash: flat & 2 ? 1 : 0 }))
  moves('front', (w) => w.wheel(a, r, 0.0145, { ...spec, squash: flat & 1 ? 1 : 0 }))
  m.pipe(paint, [[0, bb.y, bb.z], onSteer(fit, 0.02)], [0.022, 0.02], 7)
  m.pipe(paint, [back(0.485), onSteer(fit, 0.12)], [0.014, 0.017], 6)
  m.pipe(paint, [[0, bb.y, bb.z], back(0.5)], [0.018, 0.0155], 6)
  m.pipe(paint, [onSteer(fit, -0.01), onSteer(fit, 0.145)], 0.0225, 7)
  m.turned(DARK, [0, bb.y, bb.z], [[-0.045, 0], [-0.045, 0.024], [0.045, 0.024], [0.045, 0]], 8)
  for (const s of [-1, 1]) {
    m.pipe(paint, [[s * 0.022, bb.y, bb.z - 0.02], [s * 0.045, bb.y + 0.02, bb.z - 0.14], [s * 0.062, r, -a]], [0.012, 0.01, 0.0075], 5)
    m.pipe(paint, [[s * 0.014, ...(back(0.45).slice(1) as [number, number])], [s * 0.062, r, -a]], 0.0075, 5)
  }
  m.pipe(BLACK, [back(0.49), [0, seat.y - 0.04, seat.z]], 0.0135, 6)
  saddle(m, seat, 0.145, 0.26)
  m.pipe(trim, [onSteer(fit, 0.02, -0.06), onSteer(fit, 0.02, -0.06)].map(([x, y, z], i): Corner => [x, y - 0.12 - i * 0.16, z - 0.12 - i * 0.14]), 0.034, 7)
  drive(made, 'roadBike', 0.098)
  moves('steers', (f) => {
    f.pipe(paint, [onSteer(fit, -0.015), onSteer(fit, -0.05)], 0.021, 6, 1.7)
    for (const s of [-1, 1]) f.pipe(paint, [onSteer(fit, -0.045, 0, s * 0.032), onSteer(fit, -0.2, 0.004, s * 0.043), [s * 0.05, r, a]], [0.0145, 0.012, 0.008], 5)
    f.pipe(BLACK, [onSteer(fit, 0.14), onSteer(fit, 0.185)], 0.017, 6)
    const [, by, bz]: Corner = onSteer(fit, 0.17, 0.115)
    f.pipe(BLACK, [onSteer(fit, 0.165), [0, by, bz]], 0.015, 6)
    f.pipe(BLACK, [[-0.205, by, bz], [0.205, by, bz]], 0.0125, 6)
    for (const s of [-1, 1]) {
      f.pipe(trim, mirrored([[0.2, by, bz], [0.21, by, bz + 0.075], [0.213, by - 0.05, bz + 0.112], [0.215, by - 0.11, bz + 0.075], [0.215, by - 0.128, bz - 0.03]], s), 0.0145, 6)
      f.pipe(BLACK, mirrored([[0.211, by - 0.006, bz + 0.05], [0.211, by + 0.022, bz + 0.11], [0.211, by + 0.045, bz + 0.128]], s), [0.017, 0.018, 0.013], 6)
      f.pipe(DARK, mirrored([[0.212, by + 0.012, bz + 0.125], [0.216, by - 0.09, bz + 0.128]], s), [0.008, 0.005], 4)
    }
  })
}

/** `isElectric`: with a motor at its cranks, and its battery in a thicker frame. */
function mountainBike(made: Made, isElectric: boolean) {
  const { frame: m, lens, moves, paint, trim, flat } = made
  const kind = isElectric ? 'electricBike' : 'mountainBike'
  const fit = FITS[kind]
  const { axle: a, r } = BIKES[kind]
  const [bb, seat] = [fit.pedals!, fit.seat!]
  const back = (up: number): Corner => [0, bb.y + 0.955 * up, bb.z - 0.27 * up]
  const spec = { spokes: 14, rim: 0.02, hub: 0.022, colour: BLACK, n: 20 }
  const tyre = (w: BikeMaker, z: number, isFlat: boolean) => w.wheel(z, r, 0.031, { ...spec, squash: isFlat ? 1 : 0 })
  moves('rear', (w) => (tyre(w, -a, !!(flat & 2)), disc(w, -a, r, 0.09, 0.052)))
  moves('front', (w) => (tyre(w, a, !!(flat & 1)), disc(w, a, r, 0.09, 0.052)))
  // (A hump where the motor is; and the battery in the pipe up to the front.)
  if (isElectric) {
    m.turned(BLACK, [0, bb.y + 0.01, bb.z + 0.015], [[-0.055, 0], [-0.058, 0.075], [-0.045, 0.088], [0.045, 0.088], [0.058, 0.075], [0.055, 0]], 10)
    m.pipe(paint, [[0, bb.y + 0.06, bb.z + 0.05], [0, bb.y + 0.2, bb.z + 0.17], onSteer(fit, 0.01, -0.02)], [0.05, 0.046, 0.036], 7, 0.85)
    for (const s of [-1, 1]) m.pipe(trim, [[s * 0.036, bb.y + 0.17, bb.z + 0.15], [s * 0.032, bb.y + 0.37, bb.z + 0.335]], 0.011, 4)
  } else m.pipe(paint, [[0, bb.y, bb.z], [0, bb.y + 0.2, bb.z + 0.2], onSteer(fit, 0.01)], [0.027, 0.029, 0.026], 7)
  m.pipe(paint, [back(0.4), [0, fit.steers.y - 0.03, -0.02], onSteer(fit, 0.09)], [0.017, 0.019, 0.022], 6)
  m.pipe(paint, [[0, bb.y, bb.z], back(0.42)], [0.022, 0.019], 6)
  m.pipe(paint, [onSteer(fit, -0.012), onSteer(fit, 0.112)], 0.028, 7)
  if (!isElectric) m.turned(DARK, [0, bb.y, bb.z], [[-0.045, 0], [-0.045, 0.027], [0.045, 0.027], [0.045, 0]], 8)
  for (const s of [-1, 1]) {
    m.pipe(paint, [[s * 0.03, bb.y, bb.z - 0.02], [s * 0.06, bb.y + 0.02, bb.z - 0.16], [s * 0.078, r, -a]], [0.016, 0.0135, 0.011], 5)
    m.pipe(paint, [[s * 0.018, ...(back(0.36).slice(1) as [number, number])], [s * 0.05, r + 0.23, -a + 0.13], [s * 0.078, r, -a]], [0.011, 0.01, 0.009], 5)
  }
  m.pipe(BLACK, [back(0.41), [0, seat.y - 0.04, seat.z]], 0.0155, 6)
  saddle(m, seat, 0.15, 0.25)
  if (!isElectric) m.pipe(trim, [[0, bb.y + 0.21, bb.z + 0.13], [0, bb.y + 0.36, bb.z + 0.27]], 0.035, 7)
  drive(made, kind, 0.068)
  moves('steers', (f) => {
    // (Two crowns' width: the upper legs of the fork go down into the thicker lower ones.)
    f.pipe(BLACK, [onSteer(fit, -0.03, 0, -0.07), onSteer(fit, -0.03, 0, 0.07)], 0.021, 6)
    const [, wy, wz]: Corner = [0, r, a]
    for (const s of [-1, 1]) {
      const [low, top] = [[s * 0.068, wy, wz - 0.02] as const, onSteer(fit, -0.03, 0.015, s * 0.068)]
      const at = (k: number): Corner => [s * 0.068, low[1] + (top[1] - low[1]) * k, low[2] + (top[2] - low[2]) * k]
      f.pipe(BRIGHT, [at(0.55), at(1)], 0.0165, 6)
      f.pipe(paint === BLACK ? DARK : BLACK, [at(-0.03), at(0.62)], [0.018, 0.022], 6)
      f.pipe(DARK, [at(0), [s * 0.05, wy, wz]], 0.013, 4)
    }
    f.pipe(BLACK, [[-0.068, wy + r * 0.93, wz - 0.05], [0, wy + r * 1.13, wz - 0.1], [0.068, wy + r * 0.93, wz - 0.05]], 0.011, 4)
    const { x: hx, y: hy, z: hz } = fit.hands
    f.pipe(BLACK, [onSteer(fit, 0.11), onSteer(fit, 0.14)], 0.021, 6)
    f.pipe(BLACK, [onSteer(fit, 0.13), [0, hy - 0.02, hz + 0.055]], 0.021, 6)
    f.pipe(DARK, [[-hx - 0.055, hy, hz], [-0.15, hy, hz + 0.045], [-0.05, hy - 0.02, hz + 0.055], [0.05, hy - 0.02, hz + 0.055], [0.15, hy, hz + 0.045], [hx + 0.055, hy, hz]], 0.013, 6)
    for (const s of [-1, 1]) {
      f.pipe(RUBBER, mirrored([[hx - 0.06, hy, hz + 0.007], [hx + 0.06, hy, hz]], s), 0.0175, 6)
      f.pipe(DARK, mirrored([[hx - 0.09, hy - 0.008, hz + 0.035], [hx + 0.02, hy - 0.016, hz + 0.055]], s), [0.008, 0.005], 4)
    }
    if (!isElectric) return
    f.shell(BLACK, [{ y: hy - 0.005, w: 0.032, l: 0.024, z: hz + 0.04 }, { y: hy + 0.014, w: 0.03, l: 0.02, z: hz + 0.034 }], 6)
    f.pipe(BLACK, [[0, hy - 0.045, hz + 0.07], [0, hy - 0.045, hz + 0.105]], [0.018, 0.024], 7)
    lens(f, 1.7, [0, hy - 0.045, hz + 0.106], [0, hy - 0.045, hz + 0.11], 0.019)
  })
}

function scooter(made: Made) {
  const { frame: m, lens, brakes, moves, paint, trim, flat } = made
  const fit = FITS.scooter
  const { axle: a, r } = BIKES.scooter
  const spec = { spokes: 5, rim: 0.016, hub: 0.036, colour: DARK, isBroad: true, n: 16 }
  moves('rear', (w) => w.wheel(-a, r, 0.03, { ...spec, squash: flat & 2 ? 1 : 0 }))
  moves('front', (w) => w.wheel(a, r, 0.03, { ...spec, squash: flat & 1 ? 1 : 0 }))
  // The deck, the battery in it, what is stood on; up to the front, and round the back wheel.
  m.shell(paint, [{ y: 0.075, w: 0.078, l: 0.27, z: -0.05 }, { y: 0.1, w: 0.092, l: 0.295, z: -0.05 }, { y: 0.158, w: 0.092, l: 0.3, z: -0.05 }], 10)
  m.shell(BLACK, [{ y: 0.158, w: 0.084, l: 0.285, z: -0.05 }, { y: 0.166, w: 0.082, l: 0.28, z: -0.05 }], 10)
  for (const s of [-1, 1]) m.shell(trim, [{ y: 0.112, w: 0.004, l: 0.2, z: -0.05 }, { y: 0.136, w: 0.004, l: 0.2, z: -0.05 }], 4, s * 0.092)
  m.pipe(paint, [[0, 0.125, 0.22], [0, 0.17, 0.3], onSteer(fit, 0.09)], [0.045, 0.042, 0.034], 7)
  m.pipe(paint, [onSteer(fit, 0.03), onSteer(fit, 0.14)], 0.032, 7)
  for (const s of [-1, 1]) m.pipe(paint, [[s * 0.055, 0.125, -0.3], [s * 0.055, r, -a]], [0.02, 0.016], 5)
  m.turned(BLACK, [0, r, -a], [[-0.04, r + 0.018], [-0.034, r + 0.03], [0.034, r + 0.03], [0.04, r + 0.018]], 16, Math.PI * 0.3, 0.5)
  brakes.glow = 2
  brakes.shell('#ff3424', [{ y: r + 0.05, w: 0.022, l: 0.008, z: -a - r * 0.98 }, { y: r + 0.075, w: 0.022, l: 0.008, z: -a - r * 0.94 }], 6)
  m.shell(RED, [{ y: r + 0.05, w: 0.022, l: 0.007, z: -a - r * 0.97 }, { y: r + 0.075, w: 0.022, l: 0.007, z: -a - r * 0.93 }], 6)
  moves('steers', (f) => {
    for (const s of [-1, 1]) f.pipe(paint, [onSteer(fit, 0.035, 0, s * 0.03), [s * 0.055, r + 0.07, a - 0.012], [s * 0.055, r, a]], [0.016, 0.016, 0.014], 5)
    f.turned(BLACK, [0, r, a], [[-0.04, r + 0.014], [-0.034, r + 0.026], [0.034, r + 0.026], [0.04, r + 0.014]], 16, Math.PI * 0.3, 0.44)
    f.pipe(paint, [onSteer(fit, 0.13), onSteer(fit, 0.9)], [0.03, 0.024], 7)
    f.pipe(trim, [onSteer(fit, 0.42), onSteer(fit, 0.62)], [0.0285, 0.0272], 7, 1, true)
    const { x: hx, y: hy, z: hz } = fit.hands
    f.pipe(BLACK, [onSteer(fit, 0.9), [0, hy, hz]], 0.024, 6)
    f.pipe(DARK, [[-hx - 0.05, hy, hz], [hx + 0.05, hy, hz]], 0.014, 6)
    for (const s of [-1, 1]) {
      f.pipe(RUBBER, mirrored([[hx - 0.055, hy, hz], [hx + 0.055, hy, hz]], s), 0.019, 6)
      f.pipe(DARK, mirrored([[hx - 0.08, hy - 0.008, hz + 0.03], [hx + 0.02, hy - 0.015, hz + 0.05]], s), [0.008, 0.005], 4)
    }
    f.shell(BLACK, [{ y: hy + 0.012, w: 0.042, l: 0.036, z: hz - 0.004 }, { y: hy + 0.03, w: 0.036, l: 0.03, z: hz - 0.01 }], 8)
    f.pipe(BLACK, [onSteer(fit, 0.82, 0.02), onSteer(fit, 0.82, 0.05)], [0.02, 0.026], 7)
    lens(f, 1.8, onSteer(fit, 0.82, 0.05), onSteer(fit, 0.82, 0.055), 0.021)
  })
}

function motorcycle(made: Made) {
  const { frame: m, lens, brakes, moves, paint, trim, flat } = made
  const fit = FITS.motorcycle
  const { axle: a, r } = BIKES.motorcycle
  moves('rear', (w) => (w.wheel(-a, r, 0.075, { spokes: 5, rim: 0.03, hub: 0.05, colour: DARK, isBroad: true, n: 20, squash: flat & 2 ? 1 : 0 }), disc(w, -a, r, 0.11, 0.1), w.turned(METAL, [-0.095, r, -a], [[0.006, 0.1], [-0.006, 0.1], [-0.006, 0]], 14)))
  moves('front', (w) => (w.wheel(a, r, 0.058, { spokes: 5, rim: 0.03, hub: 0.045, colour: DARK, isBroad: true, n: 20, squash: flat & 1 ? 1 : 0 }), disc(w, a, r, 0.15, 0.075), disc(w, a, r, 0.15, -0.075)))
  // The engine: its case, two cylinders with their fins, and the covers at its sides.
  m.shell(DARK, [{ y: 0.2, w: 0.12, l: 0.2, z: -0.02 }, { y: 0.27, w: 0.16, l: 0.25, z: -0.02 }, { y: 0.4, w: 0.155, l: 0.24, z: -0.02 }, { y: 0.455, w: 0.12, l: 0.2, z: -0.01 }], 10)
  for (const s of [-1, 1]) {
    m.turned(METAL, [s * 0.15, 0.33, -0.09], s > 0 ? [[-0.02, 0.105], [0.025, 0.1], [0.04, 0.07], [0.04, 0]] : [[0.02, 0.105], [-0.025, 0.1], [-0.04, 0.07], [-0.04, 0]].map(([o, q]) => [o, q] as const), 12)
    m.turned(DARK, [s * 0.15, 0.34, 0.1], s > 0 ? [[-0.02, 0.075], [0.02, 0.07], [0.028, 0]] : [[0.02, 0.075], [-0.02, 0.07], [-0.028, 0]], 10)
  }
  for (let i = 0; i < 6; i++) {
    const y = 0.45 + i * 0.033
    m.shell(i % 2 ? METAL : DARK, [{ y, w: i % 2 ? 0.145 : 0.125, l: i % 2 ? 0.1 : 0.085, z: 0.06 + i * 0.008 }, { y: y + 0.02, w: i % 2 ? 0.145 : 0.125, l: i % 2 ? 0.1 : 0.085, z: 0.06 + i * 0.008 }], 8)
  }
  m.shell(METAL, [{ y: 0.645, w: 0.13, l: 0.095, z: 0.11 }, { y: 0.69, w: 0.115, l: 0.075, z: 0.115 }], 8)
  // Its exhaust: down before the engine, under it, and back along the right.
  for (const x of [-0.05, 0.05]) m.pipe(BRIGHT, [[x, 0.6, 0.18], [x, 0.54, 0.29], [x - 0.02, 0.36, 0.33], [x - 0.05, 0.22, 0.24], [-0.13, 0.19, 0.05], [-0.15, 0.21, -0.2]], 0.021, 6)
  m.pipe(METAL, [[-0.15, 0.21, -0.18], [-0.165, 0.27, -0.42], [-0.18, 0.37, -0.74], [-0.183, 0.38, -0.78]], [0.03, 0.05, 0.052, 0.036], 8)
  // The frame, the arm the back wheel is on, and its springs.
  for (const s of [-1, 1]) {
    m.pipe(BLACK, [onSteer(fit, 0.06, -0.02, s * 0.03), [s * 0.12, 0.7, 0.18], [s * 0.13, 0.62, -0.08], [s * 0.12, 0.36, -0.24]], 0.02, 6)
    m.pipe(BLACK, [onSteer(fit, -0.03, -0.02, s * 0.03), [s * 0.09, 0.5, 0.33], [s * 0.1, 0.24, 0.24], [s * 0.1, 0.2, 0.05]], 0.016, 6)
    m.pipe(BLACK, [[s * 0.12, 0.64, -0.1], [s * 0.11, 0.7, -0.42], [s * 0.09, 0.745, -0.78]], 0.015, 5)
    m.pipe(DARK, [[s * 0.115, 0.38, -0.22], [s * 0.125, r + 0.01, -a + 0.06], [s * 0.125, r, -a - 0.03]], [0.026, 0.024, 0.02], 6, 0.8)
    m.pipe(BRIGHT, [[s * 0.145, r + 0.06, -a + 0.09], [s * 0.125, 0.7, -0.46]], 0.012, 5)
    m.pipe(trim, [[s * 0.142, r + 0.11, -a + 0.108], [s * 0.129, 0.63, -0.483]], 0.026, 7)
    // Footrests, and what turns after them.
    m.pipe(BLACK, [[s * 0.12, 0.33, -0.18], [s * 0.25, 0.325, -0.18]], [0.012, 0.016], 5)
    m.pipe(paint, [[s * 0.118, 0.66, -0.12], [s * 0.128, 0.6, -0.25], [s * 0.11, 0.66, -0.37]], [0.05, 0.065, 0.03], 7, 0.45)
    m.pipe('#d98324', [[s * 0.13, 0.76, -0.88], [s * 0.19, 0.76, -0.885]], [0.012, 0.018], 5)
  }
  m.pipe(DARK, [[-0.11, r + 0.1, -a], [-0.11, 0.4, -0.2]], 0.005, 3)
  m.pipe(DARK, [[-0.11, r - 0.1, -a], [-0.11, 0.26, -0.2]], 0.005, 3)
  // The tank, the seat for two, its tail and mudguard; the radiator.
  m.shell(paint, [{ y: 0.72, w: 0.1, l: 0.2, z: 0.1 }, { y: 0.78, w: 0.145, l: 0.265, z: 0.11 }, { y: 0.87, w: 0.15, l: 0.27, z: 0.12 }, { y: 0.93, w: 0.11, l: 0.215, z: 0.14 }, { y: 0.95, w: 0.05, l: 0.12, z: 0.15 }], 12)
  m.pipe(BRIGHT, [[0, 0.945, 0.17], [0, 0.962, 0.17]], 0.032, 8)
  for (const s of [-1, 1]) m.pipe(trim, [[s * 0.151, 0.83, -0.02], [s * 0.153, 0.845, 0.24]], [0.012, 0.022], 5, 0.4)
  m.shell(BLACK, [{ y: 0.715, w: 0.1, l: 0.3, z: -0.39 }, { y: 0.76, w: 0.135, l: 0.335, z: -0.38 }, { y: 0.8, w: 0.11, l: 0.31, z: -0.38 }], 12)
  m.shell(BLACK, [{ y: 0.79, w: 0.115, l: 0.14, z: -0.57 }, { y: 0.845, w: 0.095, l: 0.12, z: -0.58 }], 10)
  m.shell(paint, [{ y: 0.72, w: 0.06, l: 0.08, z: -0.76 }, { y: 0.785, w: 0.085, l: 0.1, z: -0.77 }, { y: 0.81, w: 0.06, l: 0.08, z: -0.78 }], 8)
  m.turned(BLACK, [0, r, -a], [[-0.085, r + 0.03], [-0.07, r + 0.05], [0.07, r + 0.05], [0.085, r + 0.03]], 20, Math.PI * 0.4, 0.26)
  m.pipe(RED, [[-0.045, 0.755, -0.872], [0.045, 0.755, -0.872]], 0.017, 5)
  brakes.glow = 2.2
  brakes.pipe('#ff3424', [[-0.046, 0.755, -0.876], [0.046, 0.755, -0.876]], 0.0185, 5)
  m.shell(DARK, [{ y: 0.42, w: 0.13, l: 0.02, z: 0.375 }, { y: 0.64, w: 0.13, l: 0.02, z: 0.335 }], 6)
  moves('steers', (f) => {
    const along = (k: number, s: number): Corner => {
      const [low, top] = [[s * 0.1, r, a] as const, onSteer(fit, 0.17, 0.06, s * 0.1)]
      return [s * 0.1, low[1] + (top[1] - low[1]) * k, low[2] + (top[2] - low[2]) * k]
    }
    for (const s of [-1, 1]) {
      f.pipe(BRIGHT, [along(0.42, s), along(1, s)], 0.02, 7)
      f.pipe(DARK, [along(-0.03, s), along(0.46, s)], [0.026, 0.029], 7)
    }
    for (const up of [-0.03, 0.12]) f.pipe(DARK, [onSteer(fit, up, 0.055, -0.115), onSteer(fit, up, 0.055, 0.115)], 0.026, 6)
    f.turned(paint, [0, r, a], [[-0.068, r + 0.012], [-0.055, r + 0.034], [0.055, r + 0.034], [0.068, r + 0.012]], 20, Math.PI * 0.28, 0.34)
    const { x: hx, y: hy, z: hz } = fit.hands
    f.pipe(BLACK, [[-hx - 0.07, hy, hz], [-0.2, hy + 0.012, hz + 0.05], [-0.07, hy - 0.035, hz + 0.1], [0.07, hy - 0.035, hz + 0.1], [0.2, hy + 0.012, hz + 0.05], [hx + 0.07, hy, hz]], 0.0145, 6)
    for (const s of [-1, 1]) {
      f.pipe(RUBBER, mirrored([[hx - 0.06, hy, hz + 0.01], [hx + 0.07, hy, hz]], s), 0.021, 6)
      f.pipe(METAL, mirrored([[hx - 0.09, hy - 0.005, hz + 0.045], [hx + 0.07, hy - 0.012, hz + 0.065]], s), [0.009, 0.006], 4)
      f.pipe(BLACK, mirrored([[hx - 0.07, hy + 0.01, hz + 0.02], [hx - 0.03, hy + 0.13, hz + 0.03]], s), 0.006, 4)
      f.pipe(BLACK, mirrored([[hx - 0.085, hy + 0.15, hz + 0.034], [hx + 0.045, hy + 0.15, hz + 0.034]], s), 0.034, 7)
      f.pipe(METAL, mirrored([[hx - 0.075, hy + 0.15, hz + 0.02], [hx + 0.035, hy + 0.15, hz + 0.02]], s), 0.0265, 7)
    }
    // The lamp in its shell, and the dials over it.
    const [, ly, lz] = onSteer(fit, 0.05, 0.13)
    f.pipe(paint, [[0, ly, lz - 0.03], [0, ly, lz + 0.03], [0, ly, lz + 0.085]], [0.045, 0.085, 0.092], 10)
    f.pipe(BRIGHT, [[0, ly, lz + 0.08], [0, ly, lz + 0.092]], 0.094, 10)
    lens(f, 2, [0, ly, lz + 0.088], [0, ly, lz + 0.097], 0.08, 10)
    f.pipe(BLACK, [[0, ly + 0.11, lz + 0.005], [0, ly + 0.15, lz - 0.02]], [0.045, 0.05], 8)
  })
}

const BUILDS: Record<BikeKind, (made: Made) => void> = { roadBike, mountainBike: (m) => mountainBike(m, false), electricBike: (m) => mountainBike(m, true), scooter, motorcycle }
/** Where its stand is hinged, along it (m), and how high. */
const STANDS: Record<BikeKind, readonly [y: number, z: number]> = { roadBike: [0.31, -0.42], mountainBike: [0.3, -0.42], electricBike: [0.3, -0.43], scooter: [0.09, 0.1], motorcycle: [0.24, -0.1] }

/** How one looks that has been harmed so: the same for all the harm that is seen the same. */
export const seenBike = (h: CarHarm) => `${h.isWreck ? 'wreck' : ''} ${h.flat & 3} ${h.driver === 'player'} ${!!h.isFallen}`
const made = new Map<string, BikeParts>()
/** It in that state: kept, as there are few. */
export function bikeParts(look: number, harm?: CarHarm): BikeParts {
  const key = `${look} ${harm ? seenBike(harm) : ''}`
  const known = made.get(key)
  if (known) return known
  const kind = bikeOf(look)!
  const [body, brakes, moving] = [1, 1, 1].map((seed) => new Builder(seed))
  const isRidden = harm?.driver === 'player'
  const isBurnt = !!harm?.isWreck && BIKES[kind].goesBy === 'fuel'
  const each: { is: Moving; from: number; to: number }[] = []
  const colours = COLOURS[kind]
  const [paint, trim] = colours[paintOf(look) % colours.length]
  const [frame, moves] = [new BikeMaker(body, isBurnt), new BikeMaker(moving, isBurnt)]
  BUILDS[kind]({
    frame,
    brakes: new BikeMaker(brakes),
    moves: (is, f) => {
      const from = moving.count
      f(moves)
      each.push({ is, from, to: moving.count })
    },
    lens: (m, glow, from, to, r, n = 7) => {
      m.glow = isRidden ? glow : 0
      m.pipe(isRidden ? LENS : '#dfe6e8', [from, to], r, n)
      m.glow = 0
    },
    paint,
    trim,
    flat: harm?.flat ?? 0,
  })
  if (!isRidden && !harm?.isFallen) stand(frame, ...STANDS[kind])
  const parts: BikeParts = { body: body.geometry(), brakes: brakes.geometry(), moving: { geometry: moving.geometry(), each, kind } }
  made.set(key, parts)
  return parts
}
export const isBikePart = (g: T.BufferGeometry) => [...made.values()].some((p) => p.body === g || p.brakes === g)
