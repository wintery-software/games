// One of the cars (carDesigns.ts) as the game draws it, whole or harmed (wreckModel.ts `Harm`): its outline, of as few
// shapes as it takes, painted with pictures of the finely made one (carSkin.ts), windows, lamps, gaps, wheels and all.
// The one a player drives is a little rounder, and has windows one sees through, and what is behind them.

import { designs, type CarDesign } from './carDesigns'
import { CarMaker, along, type Corner, type Flat, hinge, mixed } from './carShapes'
import { skinOf } from './carSkin'
import { AXLE, sizeOf } from './cars'
import type { Builder } from './model'
import type { Harm } from './wreckModel'

/** Glass one sees through. */
const GLASS = '#2c4350'
const CRACK = '#b9cad1'
const DARK = '#0f1113'
export const TRIM = '#1c1f22'
export const INSIDE = '#1d2124'
export const STEEL = '#55585b'
const SEAT = '#34383c'
const RUBBER = '#1c1d1f'
const CHAR = '#2a2523'

export const SILL_Y = 0.2
export const FLOOR_Y = 0.28
export const WHEEL_R = 0.33
const ARCH_R = 0.392
/** How large a design's wheels are, and the arches over them. */
export const wheelOf = (d: CarDesign) => d.wheelR ?? WHEEL_R
export const archOf = (d: CarDesign) => wheelOf(d) + ARCH_R - WHEEL_R
const TURN = Math.PI * 2

/** The lines of a design, along the half of it at its left: `u`, how far round it from the middle of its nose (m). */
export class Lines {
  readonly us: number[] = [0]
  readonly end: number
  constructor(readonly d: CarDesign) {
    d.plan.slice(1).forEach(([x, z], i) => this.us.push(this.us[i] + Math.hypot(x - d.plan[i][0], z - d.plan[i][1])))
    this.end = this.us.at(-1)!
  }
  /** Those of its corners by which its outline is known, to so much (m). */
  corners(within: number) {
    const { plan } = this.d
    const kept = [0, plan.length - 1]
    const far = (i: number, a: Flat, b: Flat) => Math.abs((plan[i][0] - a[0]) * (b[1] - a[1]) - (plan[i][1] - a[1]) * (b[0] - a[0])) / (Math.hypot(b[0] - a[0], b[1] - a[1]) || 1)
    const split = (a: number, b: number) => {
      let most = [within, -1]
      for (let i = a + 1; i < b; i++) if (far(i, plan[a], plan[b]) > most[0]) most = [far(i, plan[a], plan[b]), i]
      if (most[1] < 0) return
      kept.push(most[1])
      split(a, most[1])
      split(most[1], b)
    }
    split(0, plan.length - 1)
    return kept.sort((p, q) => p - q).map((i) => this.us[i])
  }
  /** Where along its side it is so far to its front. */
  at = (z: number) => {
    const { plan } = this.d
    let i = 1
    while (i < plan.length - 1 && plan[i][1] > z) i++
    const [a, b] = [plan[i - 1][1], plan[i][1]]
    return mixed(this.us[i - 1], this.us[i], Math.max(0, Math.min(1, (z - a) / (b - a))))
  }
  private spot(u: number) {
    const { plan } = this.d
    let i = 1
    while (i < plan.length - 1 && this.us[i] < u) i++
    const k = Math.max(0, Math.min(1, (u - this.us[i - 1]) / (this.us[i] - this.us[i - 1])))
    const [a, b] = [plan[i - 1], plan[i]]
    return { x: mixed(a[0], b[0], k), z: mixed(a[1], b[1], k), i, k }
  }
  /** The way out of it there, seen from above. */
  private out(u: number): Flat {
    const { plan } = this.d
    const { i, k } = this.spot(u)
    const of = (n: number): Flat => {
      const [a, b] = [plan[Math.max(0, n - 1)], plan[Math.min(plan.length - 1, n + 1)]]
      const l = Math.hypot(b[0] - a[0], b[1] - a[1])
      return n === 0 ? [0, 1] : n === plan.length - 1 ? [0, -1] : [(a[1] - b[1]) / l, (b[0] - a[0]) / l]
    }
    const [p, q] = [of(i - 1), of(i)]
    const [x, z] = [mixed(p[0], q[0], k), mixed(p[1], q[1], k)]
    const l = Math.hypot(x, z)
    return [x / l, z / l]
  }
  /** How high the edge of its hood, its waist or its trunk is there. */
  top = (u: number) => along(this.d.top, this.spot(u).z)
  /** On its side, so high over the ground, `off` before it. */
  on(u: number, y: number, off = 0): Corner {
    const { x, z } = this.spot(u)
    const [ox, oz] = this.out(u)
    const h = (y - SILL_Y) / (this.top(u) - SILL_Y)
    // (How much of its end, and how much of its side, it is.)
    const end = oz * oz
    const inward = along(this.d.side, h) * (1 - end) + along(oz > 0 ? this.d.nose : this.d.tail, h) * end - off
    return [Math.max(0, x - ox * inward), y, z - oz * inward]
  }
  edge = (u: number) => this.on(u, this.top(u))
}
const sorted = (us: number[]) => us.sort((p, q) => p - q).filter((u, i, a) => !i || u - a[i - 1] > 0.04)
/** Of how many corners its sides are: how far round it, and how high (0: its sill, to 1). */
type Hull = { us: number[]; heights: readonly number[] }
const hullOf = (l: Lines, isStruck: boolean, isFull: boolean): Hull => ({
  us: sorted([...l.corners(isFull ? 0.02 : 0.06), ...(isStruck ? [1.75, 1.2, 0.4, -0.15, -0.7, -1.3, -1.8].map(l.at) : [])]),
  heights: isFull ? [0, 0.14, 0.45, 0.76, 0.9, 1] : isStruck ? [0, 0.45, 0.8, 1] : [0, l.d.bendsAt ?? 0.55, 1],
})
const made = new Map<CarDesign, Lines>()
export const linesOf = (d: CarDesign) => made.get(d) ?? (made.set(d, new Lines(d)), made.get(d)!)
export const mirrored = ([x, y, z]: Corner, s: number): Corner => [x * s, y, z]

/** How far it has been pushed in where: the same for all that is on it. */
function bent({ front = 0, back = 0, left = 0, right = 0 }: Harm, end: number, isBurnt: boolean) {
  if (!front && !back && !left && !right && !isBurnt) return undefined
  const [from, to] = [0.8, -1]
  return ([x, y, z]: Corner): Corner => {
    let [px, py, pz] = [x, y, z]
    const wave = Math.sin(z * 11 + x * 4) * 0.6 + Math.sin(x * 9 - y * 7) * 0.4
    if (front && z > from) {
      const k = (z - from) / (end - from)
      pz = z - front * 0.75 * k * (1 + 0.18 * wave) - front * 0.12 * k * x
      py += front * k * (y > 0.6 ? 0.1 * wave + 0.07 * Math.sin(k * Math.PI) : 0.03 * wave)
      px *= 1 - front * 0.1 * k
    }
    if (back && z < to) {
      const k = (z - to) / (-end - to)
      pz = z + back * 0.65 * k * (1 + 0.18 * wave) + back * 0.1 * k * x
      py += back * k * 0.09 * wave
      px *= 1 - back * 0.08 * k
    }
    const struck = x > 0 ? left : right
    if (struck && Math.abs(x) > 0.3) {
      // (The deepest between its wheels, about the height of what ran into it; its roof hardly.)
      const near = Math.exp(-(((z + 0.15) / 0.85) ** 2)) * Math.max(0.12, 1 - Math.abs(y - 0.6) / 0.75)
      px -= Math.sign(x) * struck * near * (0.36 + 0.08 * wave)
    }
    if (isBurnt && y > 1) py -= (y - 1) * 0.12 * (1 + wave)
    return [px, py, pz]
  }
}

/** Its seats, and what is before them. */
export function seats(m: CarMaker, d: CarDesign, isBurnt = false) {
  const { cabin } = d
  const { w, l } = sizeOf(d.look)
  const seat = isBurnt ? '#3b3531' : SEAT
  const [bx, back0] = [w / 2 - 0.13, cabin[3][0] < -1.9 ? 0.15 - l / 2 : -1.3]
  m.quad(INSIDE, [-bx, FLOOR_Y, back0], [bx, FLOOR_Y, back0], [bx, FLOOR_Y, cabin[0][0]], [-bx, FLOOR_Y, cabin[0][0]], [0, 1, 0])
  m.box(isBurnt ? CHAR : INSIDE, 0, 0.74, cabin[0][0] - 0.24, w - 0.3, 0.3, 0.42, 0.1)
  for (const x of [0.38, -0.38]) {
    m.box(seat, x, 0.47, 0.12, 0.48, 0.2, 0.48, -0.08)
    m.box(seat, x, 0.86, -0.18, 0.45, 0.68, 0.13, -0.2)
  }
  if (d.isCab) {
    // (Behind them is where the luggage goes; before them only a screen, which looks at whoever sits there.)
    m.box(isBurnt ? CHAR : INSIDE, 0, 0.62, -0.75, w - 0.4, 0.68, 0.6)
    m.box(isBurnt ? CHAR : TRIM, 0, 0.96, cabin[0][0] - 0.46, 0.5, 0.3, 0.03, 0.1)
    if (isBurnt) return
    m.glow = 2
    m.quad('#ff2412', [-0.23, 0.83, cabin[0][0] - 0.49], [0.23, 0.83, cabin[0][0] - 0.49], [0.23, 1.09, cabin[0][0] - 0.46], [-0.23, 1.09, cabin[0][0] - 0.46], [0, 0, -1])
    m.glow = 0
    return
  }
  m.box(seat, 0, 0.47, -0.82, w - 0.5, 0.2, 0.48, -0.08)
  m.box(seat, 0, 0.8, -1.1, w - 0.52, 0.52, 0.13, -0.25)
}

/** A window one sees through, cracked (`gone` under a half), or broken out, with what still stands in its frame. */
function pane(m: CarMaker, to: Builder, edge: readonly Flat[], on: (p: Flat, off?: number) => Corner, out: Corner, gone: number) {
  const { b } = m
  const n = edge.length
  const mid = edge.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0])
  const at = (i: number, k: number, inward: number): Flat => {
    const [p, q] = [edge[i], edge[(i + 1) % n]]
    return [mixed(mixed(p[0], q[0], k), mid[0], inward), mixed(mixed(p[1], q[1], k), mid[1], inward)]
  }
  if (gone >= 0.5) {
    for (let i = 0; i < n; i++) for (const k of [0.25, 0.7]) if (b.rnd() < 0.7) m.piece(GLASS, [at(i, k - 0.2, 0), at(i, k + 0.2, 0), at(i, k + b.span(-0.15, 0.15), b.span(0.15, 0.4))], on, out)
    return
  }
  m.piece(GLASS, edge, on, out, [], to)
  if (gone > 0.02)
    for (let i = 0; i < 7; i++) {
      // From where it was struck to its edges.
      const [p, q] = [at(0, 0.5, 1), at(i % n, b.span(0.1, 0.9), 0)]
      const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
      const [x, y] = [(-(q[1] - p[1]) / l) * 0.012, ((q[0] - p[0]) / l) * 0.012]
      m.piece(CRACK, [[p[0] - x, p[1] - y], [p[0] + x, p[1] + y], q], (r) => on(r, 0.01), out)
    }
}

/** A wheel that rolls: which of the corners are its own, the middle of its face, and how large it is. */
export type WheelAt = { from: number; to: number; x: number; y: number; z: number; r: number; isFront: boolean }
/** Where the wheels of one that goes are put, to be turned (carWheels.ts). */
export type WheelsTo = { b: Builder; each: WheelAt[] }

/** `paint`: its colour, whatever has become of it since told already (dust, wear). `glassTo`: it is a player's, and there goes its glass. `wheelsTo`: it goes, and there go its wheels, all but those without air. */
export function carBody(b: Builder, d: CarDesign, paint: string, harm: Harm = {}, glassTo: Builder | null = null, wheelsTo: WheelsTo | null = null) {
  const { burnt = 0, front = 0, back = 0, left = 0, right = 0, hood = 0, trunk = 0, tyres = [0, 0, 0, 0], doors = [0, 0, 0, 0] } = harm
  const isFull = !!glassTo
  const isBurnt = burnt > 0.5
  const { w, l: length } = sizeOf(d.look)
  const [half, end] = [w / 2, length / 2]
  const l = linesOf(d)
  const skin = skinOf(designs, d)
  const m = new CarMaker(b, bent(harm, end, isBurnt), skin)
  const [whole, open] = isBurnt ? (['burnt', 'burntOpen'] as const) : (['whole', 'open'] as const)
  m.state = whole
  const glass = { front: 0, back: 0, left: 0, right: 0, ...harm.glass }
  const stateOf = (gone: number) => (isBurnt ? 'burnt' : gone >= 0.5 ? 'broken' : gone > 0.02 ? 'cracked' : 'whole')
  const isOpen = (i: number) => doors[i] > 0.05
  const [isHoodUp, isTailOpen] = [hood > 0.05, trunk > 0.05]
  const isStruck = !!(front || back || left || right)
  // It sits lower on what is left of its wheels.
  const sunk = Math.min(1, tyres.reduce((a, t) => a + t, 0) / 4 + (isBurnt ? 0.8 : 0)) * 0.13

  b.in(0, -sunk, 0, 0, () => {
    const { cabin, doorsAt } = d
    const waist = (z: number) => along(d.top, z)

    // ── Its sides, from the middle of its nose to the middle of its tail ──
    const isAnyOut = [isOpen(0) || isOpen(1), isOpen(2) || isOpen(3)]
    const kinds = doorsAt.map((_, k) => k)
    const lidU = l.end - 0.72
    const { us, heights } = hullOf(l, isStruck, isFull)
    const stations = sorted([
      ...us,
      ...doorsAt.flatMap((at, i) => (isAnyOut[i] ? at.map(l.at) : [])),
      ...(d.isHatch && isTailOpen ? [lidU] : []),
    ])
    stations[stations.length - 1] = l.end
    const rows = (s: number) => heights.map((h) => stations.map((u) => mirrored(l.on(u, mixed(SILL_Y, l.top(u), h)), s)))
    const middle: Corner = [0, 0.6, 0]
    const isWithin = (i: number, k: number) => {
      const u = (stations[i] + stations[i + 1]) / 2
      return u > l.at(doorsAt[k][0]) && u < l.at(doorsAt[k][1])
    }
    const isLid = (i: number) => d.isHatch && stations[i] >= lidU - 0.05
    const swung = (k: number, s: number) => hinge([s * (half - 0.03), 0, doorsAt[k][0]], 'y', -s * doors[k * 2 + (s > 0 ? 0 : 1)] * 1.15)
    const lifted = d.isHatch ? hinge([0, cabin[2][1], cabin[2][0]], 'x', trunk * 1.35) : hinge([0, waist(cabin[3][0]), cabin[3][0]], 'x', trunk * 1.15)
    m.isUpright = true
    for (const s of [1, -1]) {
      const all = rows(s)
      const isOut = (k: number) => isOpen(k * 2 + (s > 0 ? 0 : 1))
      m.sheet(paint, all, middle, undefined, (_row, i) => (kinds.some((k) => isOut(k) && isWithin(i, k)) || (isTailOpen && isLid(i)) ? open : whole))
      for (const k of kinds)
        if (isOut(k))
          m.moved(swung(k, s), () => {
            const [z0, z1] = doorsAt[k]
            m.sheet(paint, all, middle, (_row, i) => !isWithin(i, k))
            // The inside of it.
            const x = s * (half - 0.09)
            m.as(null, () => m.quad(isBurnt ? CHAR : INSIDE, [x, SILL_Y + 0.08, z0], [x, waist(z0), z0], [x, waist(z1), z1], [x, SILL_Y + 0.08, z1], [-s, 0, 0]))
          })
    }

    m.isUpright = false

    // ── What is over them, from one side to the other: the hood, and the trunk ──
    const across = isFull ? [-1, -0.5, 0, 0.5, 1] : isStruck ? [-1, 0, 1] : [-1, 1]
    const over = (u: number, q: number): Corner => {
      const [x, y, z] = l.edge(u)
      return [x * q, y + (1 - q * q) * d.crown * Math.min(1, x / 0.4), z]
    }
    const deck = (from: number, to: number, isUp: boolean, place: (p: Corner) => Corner) => {
      const all = sorted([from, ...stations.filter((u) => u > from && u < to), to]).map((u) => across.map((q) => over(u, q)))
      m.as(isUp ? open : whole, () => m.sheet(paint, all, [0, -9, 0]))
      if (!isUp) return
      m.moved(place, () => {
        m.sheet(paint, all, [0, -9, 0])
        m.as(null, () => m.sheet(isBurnt ? CHAR : TRIM, all.map((r) => r.map(([x, y, z]): Corner => [x, y - 0.03, z])), [0, 9, 0]))
      })
    }
    deck(0, l.at(cabin[0][0] - 0.03), isHoodUp, hinge([0, waist(cabin[0][0]), cabin[0][0]], 'x', -hood * 1.05))
    if (!d.isHatch) deck(l.at(cabin[3][0] + 0.02), l.end, isTailOpen, lifted)
    if (isTailOpen && harm.isPacked) {
      const [y, z] = d.isHatch ? [0.75, -1.95] : [0.8, (cabin[3][0] - end) / 2]
      m.as(null, () => (m.box('#7a3f36', -0.3, y, z, 0.6, 0.3, 0.4), m.box('#3d5a72', 0.36, y + 0.02, z, 0.45, 0.34, 0.36)))
    }

    // ── The cabin ──
    const [low, high] = [cabin[0][1], cabin[1][1]]
    const wide = (y: number) => mixed(d.cabinW[0], d.cabinW[1], (y - low) / (high - low))
    // (One arch of many points keeps one more of them.)
    const roof = isFull ? d.roof : [d.roof[0], d.roof[1], ...(d.roof.length > 5 ? [d.roof[3]] : []), d.roof.at(-1)!]
    // (Its feet are in line with the windows at its front and its back, a little under them, and it goes down behind its sides: nothing is seen between.)
    const under = (foot: Flat, head: Flat): Flat => [mixed(foot[0], head[0], -0.08), mixed(foot[1], head[1], -0.08)]
    const outline: Flat[] = [under(cabin[0], cabin[1]), ...roof, under(cabin[3], cabin[2]), [-0.4, low - 0.1]]
    for (const s of [1, -1]) {
      const on = (p: Flat, off = 0): Corner => [s * (wide(p[1]) + off), p[1], p[0]]
      const [out, inward]: Corner[] = [[s, 0.25, 0], [-s, 0, 0]]
      const gone = s > 0 ? glass.left : glass.right
      const isOut = (k: 0 | 1 | null) => k !== null && isOpen(k * 2 + (s > 0 ? 0 : 1))
      m.as(isFull ? whole : stateOf(gone), () => m.piece(paint, outline, on, out, isFull ? d.windows.map(({ edge }) => edge) : []))
      if (isFull) m.as(null, () => (m.piece(INSIDE, outline, (p) => on(p, -0.03), inward, d.windows.map(({ edge }) => edge)), d.windows.forEach(({ edge }) => pane(m, glassTo!, edge, on, out, gone))))
      for (const { edge, door } of d.windows)
        if (isOut(door)) {
          m.as(open, () => m.piece(paint, edge, (p) => on(p, 0.01), out))
          // (An open door is seen from within, too, and its window goes with it.)
          m.moved(swung(door!, s), () => {
            if (isBurnt || gone >= 0.5) return m.as(null, () => [out, inward].forEach((way) => m.ring(isBurnt ? CHAR : TRIM, edge, 0.05, on, way)))
            m.as(stateOf(gone), () => m.piece(paint, edge, on, out))
            m.as(null, () => m.piece(TRIM, edge, on, inward))
          })
        }
      // Its mirrors, on the front doors.
      if ((s > 0 ? left : right) >= 0.6 || isBurnt || d.isCab) continue
      const mirror = () => {
        const [x, y, z] = [s * (half - 0.02), waist(0.6) + 0.085, cabin[0][0] - 0.32]
        const at = (i: number, j: number, k: number): Corner => [x + s * i * 0.1, y + j * 0.065, z + k * 0.05]
        m.quad(paint, at(1, -1, 1), at(1, 1, 1), at(-1, 1, 1), at(-1, -1, 1), [0, 0, 1])
        m.quad(paint, at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1), at(-1, 1, 1), [0, 1, 0])
        m.quad(paint, at(1, -1, 1), at(1, 1, 1), at(1, 1, -1), at(1, -1, -1), [s, 0, 0])
        m.quad(gone >= 0.5 ? DARK : '#8fa2ad', at(1, -1, -1), at(1, 1, -1), at(-1, 1, -1), at(-1, -1, -1), [0, 0, -1])
      }
      m.as(null, () => (isOut(0) ? m.moved(swung(0, s), mirror) : mirror()))
    }
    /** The front window, or the back one: between two of the corners of its side. */
    const slant = (foot: Flat, head: Flat, gone: number, isFront: boolean) => {
      const isShut = !!d.isCab && !isFront
      const on = ([x, k]: Flat, off = 0): Corner => [x, mixed(foot[1], head[1], k) + off * 0.7, mixed(foot[0], head[0], k) + (isFront ? off : -off) * 0.7]
      const out: Corner = [0, 0.5, isFront ? 1 : -1]
      const loop = (k0: number, k1: number, inset: number) => [[-1, k0], [1, k0], [1, k1], [-1, k1]].map(([x, k]): Flat => [x * (wide(mixed(foot[1], head[1], k)) - inset), k])
      const [all, edge] = [loop(-0.08, 1, 0), loop(0.05, 0.94, 0.065)]
      m.as(isFull ? whole : stateOf(gone), () => m.piece(paint, all, on, out, isFull && !isShut ? [edge] : []))
      if (isFull && !isShut) m.as(null, () => pane(m, glassTo!, edge, on, out, gone))
    }
    slant(cabin[0], cabin[1], glass.front, true)
    const tail = () => slant(cabin[3], cabin[2], glass.back, false)
    if (d.isHatch) {
      const foot = [l.at(cabin[3][0] + 0.02), l.end].map((u) => [-1, 1].map((q) => over(u, q)))
      if (!isTailOpen) tail(), m.sheet(paint, foot, [0, -9, 0])
      else {
        // What is seen behind it; and all of it, lifted.
        const z = cabin[2][0] + 0.02
        m.as(open, () => (m.view = 'back', m.quad(paint, [-0.8, 0.5, -end + 0.1], [0.8, 0.5, -end + 0.1], [d.cabinW[1], high, z], [-d.cabinW[1], high, z], [0, 0, -1]), (m.view = null)))
        m.moved(lifted, () => {
          tail()
          m.isUpright = true
          for (const s of [1, -1]) m.sheet(paint, rows(s), middle, (_row, i) => !isLid(i))
          m.isUpright = false
          m.as(null, () => m.quad(isBurnt ? CHAR : INSIDE, [-0.68, 0.3, -end + 0.14], [0.68, 0.3, -end + 0.14], [d.cabinW[1], high - 0.05, cabin[2][0]], [-d.cabinW[1], high - 0.05, cabin[2][0]], [0, 0, 1]))
        })
      }
    } else tail()
    // Its roof, a little round.
    m.sheet(paint, roof.map(([z, y], i) => (isFull ? [-1, -0.6, 0, 0.6, 1] : [-1, 0, 1]).map((q): Corner => [q * wide(y), y + (i && i < roof.length - 1 ? (1 - q ** 4) * d.roofUp : 0), z])), [0, 0, 0])
    if (isFull) m.as(null, () => seats(m, d))

    // Its lamps, broken with what they are on.
    if (!isBurnt) m.as(null, () => [[front, d.lamp], [back, d.tailLamp]].forEach(([k, at]) => lampSides(k as number).gone.forEach((s) => patch(m, l, hullOf(l, isStruck, isFull), DARK, at as CarDesign['lamp'], 0.03, s))))
  })
  // Its wheels stand on the ground, whatever has become of the rest.
  ;[[1, AXLE], [-1, AXLE], [1, -AXLE], [-1, -AXLE]].forEach(([s, axle], i) => {
    const [z, r] = [axle - (axle > 0 ? front * 0.22 : -back * 0.2), wheelOf(d)]
    const isRolling = !!wheelsTo && !isBurnt && !tyres[i]
    const to = isRolling ? wheelsTo.b : b
    const from = to.count
    wheel(new CarMaker(to, undefined, skin), half, s, z, isBurnt ? 1 : tyres[i], isBurnt, isFull ? 14 : isRolling ? 10 : 8, r, isRolling)
    if (isRolling) wheelsTo.each.push({ from, to: to.count, x: s * (half + WHEEL_OUT), y: r, z, r, isFront: axle > 0 })
  })
}

/** So far out of the car's side its wheels' faces are (m). */
const WHEEL_OUT = 0.004
/** One of its wheels: its tyre without air (`flat`), or gone from about 1 on. Only what of it is not in the car is drawn, but of one that rolls all. */
function wheel(m: CarMaker, half: number, s: number, z: number, flat: number, isBurnt: boolean, n: number, whole: number, isRolling: boolean) {
  const isBare = flat > 0.95
  const r = isBare ? 0.215 : whole
  // Without air it lies on the ground, wide.
  const y = isBare ? r : whole - flat * 0.1
  const x = s * (half + WHEEL_OUT + (isBare ? -0.05 : flat * 0.035))
  const at = (i: number, x: number): Corner => {
    const a = ((i + 0.5) / n) * TURN
    return [x, Math.max(0.002, y + Math.sin(a) * r), z + Math.cos(a) * r]
  }
  m.state = isBurnt ? 'burnt' : 'whole'
  m.view = isBare ? 'rim' : 'wheel'
  const own = new CarMaker(m.b)
  m.disc(Array.from({ length: n }, (_, i) => at(i, x)), [x, y, z], [s, 0, 0])
  // (Of its tread only the lower half: the rest is within.)
  for (let i = isRolling ? 0 : Math.floor(n / 2) - 1; i < n; i++) {
    const a = ((i + 1) / n) * TURN
    own.quad(isBare ? STEEL : RUBBER, at(i, x), at(i + 1, x), at(i + 1, x - s * 0.2), at(i, x - s * 0.2), [0, Math.sin(a), Math.cos(a)])
  }
}

/** A lamp, over the one that is painted there: it lies on the sides as they are made, not as the design has them. */
function patch(m: CarMaker, l: Lines, { us, heights }: Hull, c: string, { u, low, high }: CarDesign['lamp'], off: number, s: number) {
  const on = (v: number, y: number): Corner => {
    const i = Math.max(1, us.findIndex((w) => w >= v))
    const k = (v - us[i - 1]) / (us[i] - us[i - 1])
    const h = Math.min(1, (y - SILL_Y) / (mixed(l.top(us[i - 1]), l.top(us[i]), k) - SILL_Y))
    const j = Math.max(1, heights.findIndex((w) => w >= h))
    const n = (h - heights[j - 1]) / (heights[j] - heights[j - 1])
    const at = (a: number, b: number) => l.on(us[a], mixed(SILL_Y, l.top(us[a]), heights[b]))
    const [p, q, r, t] = [at(i - 1, j - 1), at(i, j - 1), at(i - 1, j), at(i, j)]
    const [x, yy, z] = [0, 1, 2].map((a) => mixed(mixed(p[a], q[a], k), mixed(r[a], t[a], k), n))
    // (Out from the middle of its end of the car.)
    const [dx, dz] = [x, z - Math.sign(z) * 1.2]
    const far = off / (Math.hypot(dx, dz) || 1)
    return [s * (x + dx * far), yy, z + dz * far]
  }
  const all = [u[0], ...us.filter((v) => v > u[0] + 0.05 && v < u[1] - 0.05), u[1]]
  const top = l.top((u[0] + u[1]) / 2)
  const [from, to] = [low, high].map(([a, b]) => (a + b) / 2)
  const folds = heights.map((h) => (mixed(SILL_Y, top, h) - from) / (to - from)).filter((k) => k > 0.05 && k < 0.95)
  m.sheet(c, [0, ...folds, 1].map((h) => all.map((v) => {
    const k = (v - u[0]) / (u[1] - u[0])
    return on(v, mixed(mixed(low[0], low[1], k), mixed(high[0], high[1], k), h))
  })), [0, 0.6, 0])
}
/** Which of the two at an end pushed in so far are still there. */
const lampSides = (k: number) => ({ there: [1, -1].filter((s) => k < 0.35 || (s < 0 && k < 0.7)), gone: [1, -1].filter((s) => !(k < 0.35 || (s < 0 && k < 0.7))) })
/** Its tail lamps by night glow far less than as it brakes. */
const TAIL_GLOW = 0.3
/** Half as wide as its high brake lamp is, and from where to where that is down its back window (m). */
const HIGH_LAMP = { half: 0.19, down: [0.02, 0.075] } as const
/** Its lamps, lit, just over the unlit ones: into one mesh and another. `harm`, `isFull`: as it is. `always`: they are red, before too, and never go out. */
export function carLamps(d: CarDesign, harm: Harm, isFull: boolean, lamps: Builder, brakes: Builder, always: Builder | null = null) {
  const { front = 0, back = 0 } = harm
  const bend = bent(harm, sizeOf(d.look).l / 2, false)
  const l = linesOf(d)
  const hull = hullOf(l, !!(front || back || harm.left || harm.right), isFull)
  const lit = (b: Builder, glow: number, c: string, at: CarDesign['lamp'], off: number, k: number) => {
    const m = new CarMaker(b, bend)
    m.glow = glow
    for (const s of lampSides(k).there) patch(m, l, hull, c, at, off, s)
  }
  if (always) for (const [at, k] of [[d.lamp, front], [d.tailLamp, back]] as const) lit(always, 2, '#ff2412', at, 0.02, k)
  else lit(lamps, 2.2, '#fff3d0', d.lamp, 0.02, front), lit(lamps, TAIL_GLOW, '#c01c14', d.tailLamp, 0.02, back)
  lit(brakes, 2.4, '#ff2a1c', d.tailLamp, 0.03, back)
  // The third of its brake lamps, in the middle at the head of its back window: the one that is seen from above.
  if (lampSides(back).gone.length) return
  const m = new CarMaker(brakes, bend)
  m.glow = 2.4
  const [[z0, y0], [z1, y1]] = [d.cabin[2], d.cabin[3]]
  const far = Math.hypot(z1 - z0, y1 - y0)
  const [az, ay] = [(z1 - z0) / far, (y1 - y0) / far]
  // (Just off the glass, up and back.)
  m.sheet('#ff2a1c', HIGH_LAMP.down.map((v) => [-1, 1].map((q): Corner => [q * HIGH_LAMP.half, y0 + ay * v - az * 0.02, z0 + az * v + ay * 0.02])), [0, 0.6, 0])
}
