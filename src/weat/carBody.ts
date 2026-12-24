// One of the finely made cars (carDesigns.ts), whole or harmed (wreckModel.ts `Harm`), put together from its lines: in
// full or simply (carShapes.ts). Its lamps are laid on it a second time, as meshes of their own that are lit (carModel.ts).

import type { CarDesign, Patch } from './carDesigns'
import { along, type Colour, type Corner, type Flat, hinge, mixed, CarMaker } from './carShapes'
import { AXLE, sizeOf } from './cars'
import type { Builder } from './model'
import type { Harm } from './wreckModel'

const GLASS = '#26333b'
/** Seen through, it is a little lighter. */
const GLASS_THIN = '#2c4350'
const CRACK = '#b9cad1'
const TRIM = '#1c1f22'
const DARK = '#0f1113'
const INSIDE = '#1d2124'
const SEAT = '#34383c'
const STEEL = '#55585b'
const ALLOY = '#a9afb4'
const RUBBER = '#1c1d1f'
const PLATE = '#dfe3e4'
const CHAR = '#2a2523'
/** What a burnt one is, in patches: char, bare steel gone to rust, and ash. */
const BURNT = ['#2c2624', '#352b27', '#432f27', '#523629', '#5f3f2d', '#694a37', '#6a5749', '#77706a'] as const
export const LAMP = '#b9c4ca'
export const TAIL_LAMP = '#96211f'

const SILL_Y = 0.2
const FLOOR_Y = 0.28
const WHEEL_R = 0.33
const ARCH_R = 0.392
const TURN = Math.PI * 2

/** The lines of a design, along the half of it at its left: `u`, how far round it from the middle of its nose (m). */
class Lines {
  readonly us: number[] = [0]
  readonly few: readonly number[]
  readonly end: number
  constructor(readonly d: CarDesign) {
    d.plan.slice(1).forEach(([x, z], i) => this.us.push(this.us[i] + Math.hypot(x - d.plan[i][0], z - d.plan[i][1])))
    this.end = this.us.at(-1)!
    // (Those of its corners alone that its outline is known by.)
    const { plan } = d
    this.few = this.us.filter((_, i) => {
      if (!i || i === plan.length - 1) return true
      const [a, p, z] = [plan[i - 1], plan[i], plan[i + 1]]
      return Math.abs((p[0] - a[0]) * (z[1] - a[1]) - (p[1] - a[1]) * (z[0] - a[0])) / Math.hypot(z[0] - a[0], z[1] - a[1]) > 0.02
    })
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
const made = new Map<CarDesign, Lines>()
const linesOf = (d: CarDesign) => made.get(d) ?? (made.set(d, new Lines(d)), made.get(d)!)
const mirrored = ([x, y, z]: Corner, s: number): Corner => [x * s, y, z]

/** A patch on both its sides, or one: a lamp, a grille, a gap. */
function patch(m: CarMaker, l: Lines, c: string, { u, low, high }: Patch, off: number, sides: readonly number[] = [1, -1]) {
  const us = [u[0], ...l.us.filter((v) => v > u[0] + 0.02 && v < u[1] - 0.02), u[1]]
  const k = (v: number) => (v - u[0]) / (u[1] - u[0])
  const steps = m.isFull ? Math.max(1, Math.ceil((high[0] - low[0]) / 0.07)) : high[0] - low[0] > 0.2 ? 2 : 1
  const heights = Array.from({ length: steps + 1 }, (_, i) => i / steps)
  for (const s of sides) m.sheet(c, heights.map((h) => us.map((v) => mirrored(l.on(v, mixed(mixed(low[0], low[1], k(v)), mixed(high[0], high[1], k(v)), h), m.isFull ? off : off + 0.012), s))), [0, 0.6, 0])
}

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

type Pane = { edge: readonly Flat[]; on: (p: Flat, off: number) => Corner; out: Corner }
/** One of its windows: whole (`gone` 0), cracked all over, or broken out from a half on, with what still stands in its frame. */
function glaze(m: CarMaker, { edge, on, out }: Pane, gone: number) {
  const { b, isFull } = m
  const flat = (off: number) => (p: Flat) => on(p, off)
  if (gone < 0.5) m.piece(m.glass ? GLASS_THIN : GLASS, edge, flat(-0.012), out, [], m.glass ?? b)
  if (gone <= 0.02) return
  const n = edge.length
  const mid = edge.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0])
  if (gone >= 0.5) {
    // (Of one burnt out there is none left at all.)
    if (gone > 1) return
    for (let i = 0; i < n; i++) {
      const [p, q] = [edge[i], edge[(i + 1) % n]]
      const l = Math.hypot(q[0] - p[0], q[1] - p[1])
      const many = Math.max(1, Math.round(l / (isFull ? 0.13 : 0.3)))
      for (let j = 0; j < many; j++) {
        if (b.rnd() < 0.3) continue
        const at = (k: number, inward: number): Flat => {
          const [x, y] = [mixed(p[0], q[0], k), mixed(p[1], q[1], k)]
          return [mixed(x, mid[0], inward), mixed(y, mid[1], inward)]
        }
        const w = b.span(0.6, 1)
        m.piece(b.rnd() < 0.3 ? CRACK : GLASS, [at((j + 0.5 - w / 2) / many, 0), at((j + 0.5 + w / 2) / many, 0), at((j + b.span(0.2, 0.8)) / many, b.span(0.14, 0.42))], flat(-0.012), out)
      }
    }
    return
  }
  // From where it was struck to its edges, each crack with a bend in it; and round about it.
  const hit: Flat = [mid[0] + b.span(-0.12, 0.12), mid[1] + b.span(-0.05, 0.05)]
  const w = isFull ? 0.016 : 0.032
  const line = (p: Flat, q: Flat, wide: number) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    const [x, y] = [(-(q[1] - p[1]) / l) * wide, ((q[0] - p[0]) / l) * wide]
    m.piece(CRACK, [[p[0] - x / 2, p[1] - y / 2], [p[0] + x / 2, p[1] + y / 2], [q[0] + x / 4, q[1] + y / 4], [q[0] - x / 4, q[1] - y / 4]], flat(0.004), out)
  }
  const rays = isFull ? 11 : 6
  const [total, lengths] = [{ l: 0 }, edge.map((p, i) => Math.hypot(edge[(i + 1) % n][0] - p[0], edge[(i + 1) % n][1] - p[1]))]
  total.l = lengths.reduce((a, l) => a + l, 0)
  const bends: Flat[] = []
  for (let r = 0; r < rays; r++) {
    let far = ((r + b.span(0.1, 0.9)) / rays) * total.l
    let i = 0
    while (i < n - 1 && far > lengths[i]) far -= lengths[i++]
    const [p, q] = [edge[i], edge[(i + 1) % n]]
    const rim: Flat = [mixed(p[0], q[0], far / lengths[i]), mixed(p[1], q[1], far / lengths[i])]
    const k = b.span(0.35, 0.6)
    const at: Flat = [mixed(hit[0], rim[0], k) + b.span(-0.03, 0.03), mixed(hit[1], rim[1], k) + b.span(-0.03, 0.03)]
    bends.push(at)
    line(hit, at, w)
    line(at, rim, w)
  }
  if (isFull) for (const k of [0.45, 1]) bends.forEach((p, i) => b.rnd() < 0.75 && line([mixed(hit[0], p[0], k), mixed(hit[1], p[1], k)], [mixed(hit[0], bends[(i + 1) % rays][0], k), mixed(hit[1], bends[(i + 1) % rays][1], k)], w * 0.8))
}

function wheel(m: CarMaker, d: CarDesign, s: number, z: number, flat: number, isBurnt: boolean) {
  const { isFull } = m
  const out = sizeOf(d.look).w / 2 - 0.03
  const n = isFull ? 20 : 8
  const metal = isBurnt ? '#5b524b' : ALLOY
  // (Its tyre gone, it stands on its rim.)
  if (flat > 0.95) {
    m.turned(isBurnt ? '#4a413b' : '#74797d', s, 0.215, z, [[out - 0.2, 0.215], [out - 0.03, 0.215]], n, 0)
    return m.turned(DARK, s, 0.215, z, [[out - 0.05, 0.2], [out - 0.06, 0]], n, 0)
  }
  // Without air it lies on the ground, wide.
  const y = WHEEL_R - flat * 0.1
  const wide = flat * 0.035
  if (!isFull) {
    m.turned(RUBBER, s, y, z, [[out - 0.2, WHEEL_R], [out + wide, WHEEL_R]], n, 0)
    m.turned(RUBBER, s, y, z, [[out + wide, WHEEL_R], [out + wide, 0]], n, 0)
    return m.turned(metal, s, y, z, [[out + wide + 0.006, 0.215], [out + wide + 0.006, 0]], n)
  }
  m.turned(RUBBER, s, y, z, [[out - 0.21, WHEEL_R - 0.02], [out - 0.18, WHEEL_R], [out - 0.03, WHEEL_R], [out + wide, WHEEL_R - 0.03], [out + wide * 0.6, 0.232]], n, 0)
  m.turned(metal, s, y, z, [[out + 0.002, 0.236], [out + 0.002, 0.208], [out - 0.05, 0.2]], n)
  m.turned(DARK, s, y, z, [[out - 0.05, 0.215], [out - 0.05, 0]], n)
  m.turned(STEEL, s, y, z, [[out - 0.045, 0.15], [out - 0.045, 0.06]], 10)
  m.turned(metal, s, y, z, [[out, 0.052], [out + 0.006, 0]], 8)
  const { spokes } = d
  for (let i = 0; i < spokes.many; i++)
    for (const by of spokes.isTwin ? [-0.17, 0.17] : [0]) {
      const a = (i / spokes.many) * TURN + 0.3
      const at = (r: number, side: number, turn: number): Corner => {
        const [c, k] = [Math.cos(a + turn), Math.sin(a + turn)]
        return [s * (out - (r > 0.1 ? 0.004 : 0)), y + k * r + c * side, z + c * r - k * side]
      }
      const w = spokes.w / 2
      m.quad(metal, at(0.035, -w, 0), at(0.215, -w * 0.8, by), at(0.215, w * 0.8, by), at(0.035, w, 0), [s, 0, 0])
    }
}

/** `paint`: its colour, whatever has become of it since told already (dust, wear). */
export function carBody(b: Builder, d: CarDesign, paint: string, harm: Harm = {}, isFull = false, glassTo: Builder | null = null) {
  const { burnt = 0, front = 0, back = 0, left = 0, right = 0, hood = 0, trunk = 0, tyres = [0, 0, 0, 0], doors = [0, 0, 0, 0] } = harm
  const isBurnt = burnt > 0.5
  const broken = { front: 0, back: 0, left: 0, right: 0, ...harm.glass }
  if (isBurnt) broken.front = broken.back = broken.left = broken.right = 2
  const { w, l: length } = sizeOf(d.look)
  const [half, end] = [w / 2, length / 2]
  const l = linesOf(d)
  const m = new CarMaker(b, isFull, bent(harm, end, isBurnt), glassTo)
  const turned = b.rnd() * 9
  const c = isBurnt ? ([x, y, z]: Corner) => BURNT[Math.floor(Math.max(0, Math.min(0.99, 0.42 + 0.3 * Math.sin(z * 2.6 + x * 1.9 + turned) * Math.cos(y * 3.7 - x * 1.3 + turned) + 0.16 * Math.sin(z * 7 - y * 5 + turned) + b.span(-0.1, 0.1))) * BURNT.length)] : paint
  const trim = isBurnt ? CHAR : TRIM
  const isOpen = (i: number) => doors[i] > 0.05
  const isTailOpen = trunk > 0.05
  /** Whether what is within is to be seen. */
  const isSeen = !!glassTo || Object.values(broken).some((g) => g >= 0.5) || doors.some((o) => o > 0.05) || (d.isHatch && isTailOpen)
  // It sits lower on what is left of its wheels.
  const sunk = Math.min(1, tyres.reduce((a, t) => a + t, 0) / 4 + (isBurnt ? 0.8 : 0)) * 0.13

  b.in(0, -sunk, 0, 0, () => {
    const { cabin, doorsAt } = d
    const waist = (z: number) => along(d.top, z)

    // ── Its sides, from the middle of its nose to the middle of its tail ──
    const heights = isFull ? [0, 0.12, 0.3, 0.52, 0.66, 0.78, 0.88, 0.96, 1] : [0, 0.14, 0.8, 1]
    type Station = { u: number; low: number }
    const stations: Station[] = []
    const arch = (z: number) => {
      const n = isFull ? 10 : 4
      stations.push({ u: l.at(z + ARCH_R), low: SILL_Y })
      for (let i = 0; i <= n; i++) stations.push({ u: l.at(z + Math.cos((i / n) * Math.PI) * ARCH_R), low: WHEEL_R + Math.sin((i / n) * Math.PI) * ARCH_R })
      stations.push({ u: l.at(z - ARCH_R), low: SILL_Y })
    }
    const isFree = (u: number) => [AXLE, -AXLE].every((z) => u < l.at(z + ARCH_R) - 0.03 || u > l.at(z - ARCH_R) + 0.03)
    const cuts = doorsAt.flat().map(l.at)
    const plain = (isFull ? l.us : l.few).filter((u) => isFree(u) && cuts.every((v) => Math.abs(u - v) > 0.03))
    for (const u of plain.filter((v) => v < l.at(AXLE))) stations.push({ u, low: SILL_Y })
    arch(AXLE)
    for (const u of [...plain.filter((v) => v > l.at(AXLE) && v < l.at(-AXLE)), ...cuts].sort((p, q) => p - q)) stations.push({ u, low: SILL_Y })
    arch(-AXLE)
    for (const u of plain.filter((v) => v > l.at(-AXLE))) stations.push({ u, low: SILL_Y })
    /** Its lid, or its back door, from here on. */
    const lidU = l.end - (d.isHatch ? 0.72 : 0)
    if (d.isHatch) stations.push({ u: lidU, low: SILL_Y }), stations.sort((p, q) => p.u - q.u || 0)
    const rows = (s: number) => heights.map((h) => stations.map(({ u, low }) => mirrored(l.on(u, Math.max(low, mixed(SILL_Y, l.top(u), h))), s)))
    const middle: Corner = [0, 0.6, 0]
    const doorOf = (i: number) => {
      const u = (stations[i].u + stations[i + 1].u) / 2
      return doorsAt.findIndex(([a, z]) => u > l.at(a) && u < l.at(z))
    }
    const isInTail = (row: number, i: number) => d.isHatch && row > 0 && stations[i].u >= lidU - 1e-6
    const swung = (i: number, s: number) => hinge([s * (half - 0.03), 0, doorsAt[i][0]], 'y', -s * doors[i + i + (s > 0 ? 0 : 1)] * 1.15)
    const roofBack = cabin[2]
    const lifted = d.isHatch ? hinge([0, roofBack[1], roofBack[0]], 'x', trunk * 1.35) : hinge([0, waist(cabin[3][0]), cabin[3][0]], 'x', trunk * 1.15)

    for (const s of [1, -1]) {
      const all = rows(s)
      const number = (i: number) => i + i + (s > 0 ? 0 : 1)
      m.sheet(c, all, middle, (row, i) => (row > 0 && doorOf(i) >= 0 && isOpen(number(doorOf(i)))) || (isTailOpen && isInTail(row, i)))
      const inner = (row: number, i: number, k: number) => row === 0 || doorOf(i) !== k
      doorsAt.forEach(([z0, z1], k) => {
        const isOut = isOpen(number(k))
        const within = () => {
          if (isOut) {
            m.sheet(c, all, middle, (row, i) => inner(row, i, k))
            // The inside of it.
            const x = s * (half - 0.11)
            const [low, a, z] = [mixed(SILL_Y, waist(z0), heights[1]), z0 - 0.01, z1 + 0.01]
            m.quad(isBurnt ? c : INSIDE, [x, low, a], [x, waist(z0) - 0.01, a], [x, waist(z1) - 0.01, z], [x, low, z], [-s, 0, 0])
            for (const [zz, way] of [[a, 1], [z, -1]]) m.quad(c, [x, low, zz], [s * (half - 0.01), low, zz], [s * (half - 0.06), waist(zz) - 0.01, zz], [x, waist(zz) - 0.01, zz], [0, 0, way])
          }
          if (isFull && !isBurnt) {
            // Its handle.
            const u = l.at(z1 + 0.17)
            patch(m, l, d.handle === 'paint' ? paint : TRIM, { u: [u - 0.09, u + 0.09], low: [d.handleY, d.handleY + 0.008], high: [d.handleY + 0.035, d.handleY + 0.043] }, 0.022, [s])
            patch(m, l, trim, { u: [u - 0.08, u + 0.08], low: [d.handleY - 0.022, d.handleY - 0.014], high: [d.handleY, d.handleY + 0.008] }, 0.004, [s])
          }
        }
        if (isOut) m.moved(swung(k, s), within)
        else within()
      })
      // The dark behind its wheels.
      for (const z of [AXLE, -AXLE]) m.quad(DARK, [s * (half - 0.27), 0.2, z - 0.66], [s * (half - 0.27), 0.76, z - 0.66], [s * (half - 0.27), 0.76, z + 0.66], [s * (half - 0.27), 0.2, z + 0.66], [s, 0, 0])
    }

    // ── What is over them, from one side to the other: the hood, and the trunk ──
    const over = (u: number, q: number, up = 0): Corner => {
      const [x, y, z] = l.edge(u)
      return [x * q, y + up + (1 - q * q) * d.crown * Math.min(1, x / 0.4), z]
    }
    const across = isFull ? [-1, -0.86, -0.5, 0, 0.5, 0.86, 1] : [-1, -0.86, 0, 0.86, 1]
    const deck = (us: number[], isUp: boolean, place: (p: Corner) => Corner, a: Colour) => {
      const all = us.map((u) => across.map((q) => over(u, q)))
      const isRim = (i: number) => i === 0 || i === across.length - 2
      if (!isUp) return m.sheet(a, all, [0, -9, 0])
      m.sheet(a, all, [0, -9, 0], (_r, i) => !isRim(i))
      m.moved(place, () => {
        m.sheet(a, all, [0, -9, 0], (_r, i) => isRim(i))
        m.sheet(isBurnt ? a : trim, all.map((r) => r.map(([x, y, z]): Corner => [x, y - 0.04, z])), [0, 9, 0], (_r, i) => isRim(i))
      })
    }
    const cowl = l.at(cabin[0][0] - 0.03)
    const noseUs = [...plain.filter((u) => u < cowl - 0.05 && u > 0), l.at(AXLE), cowl].sort((p, q) => p - q)
    const isHoodUp = hood > 0.05
    deck([0, ...noseUs], isHoodUp, hinge([0, waist(cabin[0][0]), cabin[0][0]], 'x', -hood * 1.05), c)
    if (isHoodUp || isBurnt) {
      // What is under it.
      const z = (cabin[0][0] + end) / 2 - 0.05
      m.box(DARK, 0, 0.5, z, w - 0.42, 0.42, end - cabin[0][0] - 0.3)
      m.box(isBurnt ? c : STEEL, -0.1, 0.74, z - 0.12, 0.62, 0.1, 0.46)
      m.box(isBurnt ? c : TRIM, -0.1, 0.8, z - 0.12, 0.34, 0.05, 0.36)
      m.box(isBurnt ? c : '#3b3f43', 0.48, 0.74, z - 0.3, 0.24, 0.12, 0.2)
      m.box(isBurnt ? c : '#8d9296', -0.52, 0.73, z + 0.22, 0.16, 0.08, 0.16)
    }
    const foot = l.at(cabin[3][0] + 0.02)
    const tailUs = [foot, ...plain.filter((u) => u > foot + 0.05 && u < l.end), l.end]
    if (!d.isHatch) {
      deck(tailUs, isTailOpen, lifted, c)
      if (isTailOpen) {
        const z = (cabin[3][0] - end) / 2
        m.quad(INSIDE, [-half + 0.2, 0.42, cabin[3][0]], [half - 0.2, 0.42, cabin[3][0]], [half - 0.2, 0.42, -end + 0.12], [-half + 0.2, 0.42, -end + 0.12], [0, 1, 0])
        for (const s of [-1, 1]) m.quad(INSIDE, [s * (half - 0.2), 0.42, cabin[3][0]], [s * (half - 0.14), 0.9, cabin[3][0]], [s * (half - 0.14), 0.9, -end + 0.12], [s * (half - 0.2), 0.42, -end + 0.12], [-s, 0, 0])
        m.quad(INSIDE, [-half + 0.2, 0.42, -end + 0.1], [half - 0.2, 0.42, -end + 0.1], [half - 0.2, 0.86, -end + 0.1], [-half + 0.2, 0.86, -end + 0.1], [0, 0, 1])
        if (harm.isPacked) m.box('#7a3f36', -0.3, 0.57, z, 0.6, 0.3, 0.4), m.box('#3d5a72', 0.36, 0.59, z, 0.45, 0.34, 0.36)
      }
    }

    // ── The cabin ──
    // Its sides lean in to the roof; the windows are cut from them.
    const [low, high] = [cabin[0][1], cabin[1][1]]
    const wide = (y: number) => mixed(d.cabinW[0], d.cabinW[1], (y - low) / (high - low))
    const roofEdge = d.roof
    const outline: Flat[] = [[cabin[0][0], low - 0.06], cabin[0], ...roofEdge, cabin[3], [cabin[3][0], cabin[3][1] - 0.06]]
    const frame = d.windows.map(({ edge }) => edge)
    for (const s of [1, -1]) {
      const on = (p: Flat, off = 0): Corner => [s * (wide(p[1]) + off), p[1], p[0]]
      const out: Corner = [s, 0.25, 0]
      m.piece(c, outline, (p) => on(p), out, frame)
      if (isSeen) m.piece(isBurnt ? c : INSIDE, outline, (p) => on(p, -0.03), [-s, 0, 0], frame)
      d.windows.forEach(({ edge, door }) => {
        const k = door === null ? -1 : door
        const isOut = k >= 0 && isOpen(k * 2 + (s > 0 ? 0 : 1))
        const draw = () => {
          const gone = s > 0 ? broken.left : broken.right
          glaze(m, { edge, on, out }, gone)
          // A dark line about each.
          if (isFull) m.ring(trim, edge, 0.022, (p) => on(p, 0.003), out)
          if (!isOut) return
          // (An open door is seen from within, too, and its frame goes with it.)
          const inward: Corner = [-s, 0, 0]
          if (gone < 0.5) m.piece(GLASS, edge, (p) => on(p, -0.02), inward)
          for (const way of [out, inward]) m.ring(way === out ? c : trim, edge, 0.05, on, way)
        }
        if (isOut) m.moved(swung(k, s), draw)
        else draw()
      })
      if (isFull && !isBurnt) for (const z of d.posts) m.quad(TRIM, on([z + 0.05, low], 0.004), on([z + 0.05, high - 0.08], 0.004), on([z - 0.05, high - 0.08], 0.004), on([z - 0.05, low], 0.004), out)
      // Its mirrors, on the front doors.
      const mirror = () => {
        const [x, y, z] = [s * (half + 0.045), waist(0.6) + 0.085, cabin[0][0] - 0.32]
        m.box(c, x, y, z, 0.2, 0.13, 0.1)
        if (!isFull) return
        m.box(trim, x - s * 0.1, y - 0.08, z, 0.14, 0.045, 0.06)
        m.quad(broken[s > 0 ? 'left' : 'right'] >= 0.5 ? DARK : '#8fa2ad', [x - 0.085, y - 0.05, z - 0.052], [x + 0.085, y - 0.05, z - 0.052], [x + 0.085, y + 0.05, z - 0.052], [x - 0.085, y + 0.05, z - 0.052], [0, 0, -1])
      }
      if ((s > 0 ? left : right) < 0.6 && !isBurnt) {
        if (isOpen(s > 0 ? 0 : 1)) m.moved(swung(0, s), mirror)
        else mirror()
      }
    }
    /** Seen from above they are round, so far out in the middle. */
    const round = (x: number, k: number) => (isFull ? Math.max(0, 1 - (x / 0.72) ** 2) * mixed(0.09, 0.05, k) : 0)
    /** The front window, or the back one: between two of the corners of its side. */
    const slant = (foot: Flat, head: Flat, gone: number, isFront: boolean) => {
      const bulge = (x: number, k: number) => (isFront ? 1 : -1) * round(x, k)
      const on = ([x, k]: Flat, off = 0): Corner => [x, mixed(foot[1], head[1], k) + off * 0.7, mixed(foot[0], head[0], k) + bulge(x, k) + (isFront ? off : -off) * 0.7]
      const out: Corner = [0, 0.5, isFront ? 1 : -1]
      const at = (x: number, k: number, inset: number): Flat => [x * (wide(mixed(foot[1], head[1], k)) - inset), k]
      const xs = isFull ? [-1, -0.5, 0, 0.5, 1] : [-1, 1]
      const loop = (k0: number, k1: number, inset: number) => [...xs.map((x) => at(x, k0, inset)), ...xs.toReversed().map((x) => at(x, k1, inset))]
      const edge = loop(0.05, 0.94, 0.065)
      m.piece(c, loop(-0.08, 1, 0), on, out, [edge])
      glaze(m, { edge, on, out }, gone)
      if (isFull) m.ring(trim, edge, 0.02, (p) => on(p, 0.003), out)
      return on
    }
    const wind = slant(cabin[0], cabin[1], broken.front, true)
    if (isFull && !isBurnt)
      for (const [x, by] of [[0.32, 0.5], [-0.24, 0.5]]) {
        // Its wipers.
        const [p, q] = [wind([x, 0.05], 0.02), wind([x + by, 0.11], 0.02)]
        m.quad(TRIM, p, q, [q[0], q[1] + 0.02, q[2] - 0.02], [p[0], p[1] + 0.02, p[2] - 0.02], [0, 0.6, 1])
      }
    const tailGlass = () => slant(cabin[3], cabin[2], broken.back, false)
    if (d.isHatch && isTailOpen) {
      m.moved(lifted, () => {
        tailGlass()
        for (const s of [1, -1]) {
          m.sheet(c, rows(s), middle, (row, i) => !isInTail(row, i))
          m.quad(INSIDE, [0, 0.42, -end + 0.12], [s * 0.66, 0.42, -end + 0.14], [s * 0.7, cabin[3][1], cabin[3][0] + 0.03], [0, cabin[3][1], cabin[3][0] + 0.03], [0, 0, 1])
        }
      })
      if (harm.isPacked) m.box('#7a3f36', -0.3, 0.75, -1.85, 0.6, 0.32, 0.5), m.box('#3d5a72', 0.36, 0.77, -1.85, 0.45, 0.36, 0.4)
    } else tailGlass()
    if (d.isHatch) m.sheet(c, tailUs.map((u) => (isFull ? [-1, 0, 1] : [-1, 1]).map((q) => over(u, q))), [0, -9, 0], () => isTailOpen)
    // Its roof, a little round.
    const roofAcross = isFull ? [-1, -0.8, -0.4, 0, 0.4, 0.8, 1] : [-1, 0, 1]
    const roofs = isFull ? [roofEdge[0], [roofEdge[0][0] - 0.07, roofEdge[0][1] + 0.008] as const, ...roofEdge.slice(1, -1), [roofEdge.at(-1)![0] + 0.07, roofEdge.at(-1)![1] + 0.008] as const, roofEdge.at(-1)!] : roofEdge
    m.sheet(c, roofs.map(([z, y], i) => roofAcross.map((q): Corner => {
      const isEnd = i === 0 || i === roofs.length - 1
      const x = q * wide(y)
      return [x, y + (isEnd ? 0 : (1 - q ** 4) * d.roofUp), z + (isEnd ? (i ? -1 : 1) * round(x, 1) : 0)]
    })), [0, 0, 0])
    if (d.hasRails && !isBurnt)
      for (const s of [1, -1]) {
        const [a, z] = [roofEdge[0][0] - 0.12, roofEdge.at(-1)![0] + 0.1]
        const x = s * (d.cabinW[1] - 0.05)
        m.box(d.rail, x, high + 0.075, (a + z) / 2, 0.045, 0.035, a - z)
        for (const zz of isFull ? [a - 0.06, (a + z) / 2, z + 0.06] : []) m.box(d.rail, x, high + 0.04, zz, 0.045, 0.06, 0.12)
      }

    // ── Within ──
    if (isSeen) {
      const seat = isBurnt ? STEEL : SEAT
      const [bx, back0] = [half - 0.13, cabin[3][0] < -1.9 ? -end + 0.15 : -1.3]
      m.quad(INSIDE, [-bx, FLOOR_Y, back0], [bx, FLOOR_Y, back0], [bx, FLOOR_Y, cabin[0][0]], [-bx, FLOOR_Y, cabin[0][0]], [0, 1, 0])
      for (const s of [1, -1])
        for (const [i, a, z] of [[0, cabin[0][0], doorsAt[0][1]], [1, doorsAt[1][0], doorsAt[1][1]], [2, doorsAt[1][1], back0]] as const) if (i > 1 || !isOpen(i * 2 + (s > 0 ? 0 : 1))) m.quad(INSIDE, [s * bx, FLOOR_Y, a], [s * bx, waist(a) - 0.02, a], [s * bx, waist(z) - 0.02, z], [s * bx, FLOOR_Y, z], [-s, 0, 0])
      m.box(isBurnt ? STEEL : INSIDE, 0, 0.74, cabin[0][0] - 0.24, w - 0.3, 0.3, 0.42, 0.1)
      for (const x of [0.38, -0.38]) {
        m.box(seat, x, 0.47, 0.12, 0.48, 0.2, 0.48, -0.08)
        m.box(seat, x, 0.82, -0.17, 0.45, 0.58, 0.13, -0.2)
        if (isFull) m.box(seat, x, 1.18, -0.25, 0.25, 0.15, 0.09, -0.15)
      }
      m.box(seat, 0, 0.47, -0.82, w - 0.5, 0.2, 0.48, -0.08)
      m.box(seat, 0, 0.8, -1.1, w - 0.52, 0.52, 0.13, -0.25)
      if (isFull && !isBurnt) {
        for (const x of [0.38, -0.38]) m.box(seat, x, 1.12, -1.2, 0.24, 0.13, 0.08, -0.2)
        m.box(TRIM, 0, 0.5, 0.2, 0.2, 0.24, 0.8)
        m.box('#0b1a22', -0.02, 0.94, cabin[0][0] - 0.44, 0.3, 0.16, 0.02, -0.2)
        m.box('#0b1a22', 0.38, 0.93, cabin[0][0] - 0.44, 0.28, 0.1, 0.02, -0.2)
      }
    }

    // ── What is on it ──
    if (!isBurnt) {
      const has = (k: number) => [1, -1].filter((s) => k < 0.35 || (s < 0 && k < 0.7))
      for (const p of d.trims) if (isFull || !p.isFine) patch(m, l, p.c === 'paint' ? paint : p.c, p, p.off ?? 0.006)
      patch(m, l, LAMP, d.lamp, 0.012, has(front))
      patch(m, l, TAIL_LAMP, d.tailLamp, 0.012, has(back))
      if (isFull) {
        for (const p of d.lampLines) patch(m, l, p.c, p, 0.018, has(front))
        for (const p of d.tailLines) patch(m, l, p.c, p, 0.018, has(back))
        // The gaps of its doors, its hood and its trunk.
        const gap = (z: number, from: number, i: number) => i < 0 || !isOpen(i) ? patch(m, l, DARK, { u: [l.at(z) - 0.011, l.at(z) + 0.011], low: [from, from], high: [waist(z) - 0.01, waist(z) - 0.01] }, 0.004, [i % 2 ? -1 : 1]) : undefined
        for (const s of [0, 1]) gap(doorsAt[0][0], 0.31, s), gap(doorsAt[0][1], 0.31, s), gap(doorsAt[1][1], 0.31, 2 + s)
        for (const s of [0, 1]) if (!isOpen(s) && !isOpen(2 + s)) patch(m, l, DARK, { u: [l.at(doorsAt[0][0]), l.at(doorsAt[1][1])], low: [0.3, 0.3], high: [0.318, 0.318] }, 0.004, [s ? -1 : 1])
        const lines = (us: number[], isUp: boolean) => {
          if (!isUp) for (const s of [1, -1]) m.sheet(DARK, us.map((u) => [0.85, 0.872].map((q) => mirrored(over(u, q, 0.005), s))), [0, -9, 0])
        }
        lines(noseUs, isHoodUp)
        if (!d.isHatch) lines(tailUs.slice(0, -1), isTailOpen)
      }
      if (back < 0.6) {
        const y = d.plateY
        const at = (x: number, yy: number): Corner => [x, yy, l.on(l.end, yy, 0.014)[2]]
        if (!(d.isHatch && isTailOpen)) m.quad(PLATE, at(-0.16, y), at(0.16, y), at(0.16, y + 0.12), at(-0.16, y + 0.12), [0, 0, -1])
      }
      if (isFull && front < 0.6) {
        const at = (x: number, y: number): Corner => [x, y, l.on(0, y, 0.02)[2]]
        m.quad(PLATE, at(-0.15, 0.4), at(0.15, 0.4), at(0.15, 0.5), at(-0.15, 0.5), [0, 0, 1])
        // A fin for its radio, and where it breathes out.
        const [fz, fy] = roofEdge.at(-1)!
        m.box(isFull && d.hasRails ? TRIM : paint, 0, fy + d.roofUp + 0.03, fz + 0.12, 0.04, 0.06, 0.14)
        for (const x of d.exhausts) m.box(ALLOY, x, 0.23, -end + 0.03, 0.09, 0.05, 0.08)
      }
    }
  })
  // Its wheels stand on the ground, whatever has become of the rest.
  const whole = new CarMaker(b, isFull)
  ;[[1, AXLE], [-1, AXLE], [1, -AXLE], [-1, -AXLE]].forEach(([s, z], i) => wheel(whole, d, s, z - (z > 0 ? front * 0.22 : -back * 0.2), isBurnt ? 1 : tyres[i], isBurnt))
}
/** Its lamps, lit, just over the unlit ones: into one mesh and another. `harm`: as it is. */
export function carLamps(d: CarDesign, harm: Harm, lamps: Builder, brakes: Builder) {
  const { front = 0, back = 0 } = harm
  const l = linesOf(d)
  const bend = bent(harm, sizeOf(d.look).l / 2, false)
  const lit = (b: Builder, glow: number) => new CarMaker(Object.assign(Object.create(b), { faces: (c: string, at: readonly number[], n: readonly number[]) => b.faces(c, at, n, glow) }) as Builder, false, bend)
  const has = (k: number) => [1, -1].filter((s) => k < 0.35 || (s < 0 && k < 0.7))
  patch(lit(lamps, 2.2), l, '#fff3d0', d.lamp, 0.024, has(front))
  patch(lit(lamps, 0.9), l, '#c01c14', d.tailLamp, 0.024, has(back))
  patch(lit(brakes, 2.4), l, '#ff2a1c', d.tailLamp, 0.034, has(back))
}
