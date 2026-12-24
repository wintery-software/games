// One of the finely made cars (carDesigns.ts) with everything on it: each lamp, gap, spoke and wiper a shape of its own.
// It is never drawn in the game. Its pictures, from its side, from above, from before and from behind, are what the
// game's cars are painted with (carSkin.ts, scripts/weat-car-skins.mjs); those have hardly any shapes (carBody.ts).

import { archOf, INSIDE, type Lines, linesOf, mirrored, seats, SILL_Y, STEEL, TRIM, wheelOf } from './carBody'
import { type CarDesign, LID_SLITS, type Patch } from './carDesigns'
import { along, type Corner, type Flat, mixed, CarMaker } from './carShapes'
import { AXLE, sizeOf } from './cars'
import type { Builder } from './model'

const GLASS = '#26333b'
const CRACK = '#b9cad1'
const DARK = '#0f1113'
const ALLOY = '#a9afb4'
const RUBBER = '#1c1d1f'
const PLATE = '#dfe3e4'
const CHAR = '#2a2523'
/** What the paint of a burnt one has become, in patches: char, bare steel gone to rust, and ash. */
export const BURNT = ['#2c2624', '#352b27', '#432f27', '#523629', '#5f3f2d', '#694a37', '#6a5749', '#77706a'] as const
const LAMP = '#6f7b82'
const TAIL_LAMP = '#96211f'

const TURN = Math.PI * 2

/** A patch on both its sides, or one: a lamp, a grille, a gap. */
function patch(m: CarMaker, l: Lines, c: string, { u, low, high }: Patch, off: number, sides: readonly number[] = [1, -1]) {
  const us = [u[0], ...l.us.filter((v) => v > u[0] + 0.02 && v < u[1] - 0.02), u[1]]
  const k = (v: number) => (v - u[0]) / (u[1] - u[0])
  const steps = Math.max(1, Math.ceil((high[0] - low[0]) / 0.05))
  for (const s of sides) m.sheet(c, Array.from({ length: steps + 1 }, (_, h) => us.map((v) => mirrored(l.on(v, mixed(mixed(low[0], low[1], k(v)), mixed(high[0], high[1], k(v)), h / steps), off), s))), [0, 0.6, 0])
}

type Pane = { edge: readonly Flat[]; on: (p: Flat, off: number) => Corner; out: Corner }
/** One of its windows: whole (`gone` 0), cracked all over, or broken out from a half on, with what still stands in its frame. */
function glaze(m: CarMaker, { edge, on, out }: Pane, gone: number) {
  const { b } = m
  const flat = (off: number) => (p: Flat) => on(p, off)
  if (gone < 0.5) m.piece(GLASS, edge, flat(-0.012), out)
  if (gone <= 0.02) return
  const n = edge.length
  const mid = edge.reduce((a, p) => [a[0] + p[0] / n, a[1] + p[1] / n], [0, 0])
  if (gone >= 0.5) {
    // (Of one burnt out there is none left at all.)
    if (gone > 1) return
    for (let i = 0; i < n; i++) {
      const [p, q] = [edge[i], edge[(i + 1) % n]]
      const l = Math.hypot(q[0] - p[0], q[1] - p[1])
      const many = Math.max(1, Math.round(l / 0.13))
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
  const w = 0.02
  const line = (p: Flat, q: Flat, wide: number) => {
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1
    const [x, y] = [(-(q[1] - p[1]) / l) * wide, ((q[0] - p[0]) / l) * wide]
    m.piece(CRACK, [[p[0] - x / 2, p[1] - y / 2], [p[0] + x / 2, p[1] + y / 2], [q[0] + x / 4, q[1] + y / 4], [q[0] - x / 4, q[1] - y / 4]], flat(0.004), out)
  }
  const rays = 11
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
  for (const k of [0.45, 1]) bends.forEach((p, i) => b.rnd() < 0.75 && line([mixed(hit[0], p[0], k), mixed(hit[1], p[1], k)], [mixed(hit[0], bends[(i + 1) % rays][0], k), mixed(hit[1], bends[(i + 1) % rays][1], k)], w * 0.8))
}

/** One of its wheels, its tyre on it or gone, about the middle of the ground. */
export function fineWheel(b: Builder, d: CarDesign, isBare: boolean, isBurnt: boolean) {
  const m = new CarMaker(b)
  const r = wheelOf(d)
  const [s, y, z, out, n] = [1, r, 0, 0.21, 28]
  const lip = r - 0.098
  const metal = isBurnt ? '#5b524b' : (d.alloy ?? ALLOY)
  if (isBare) {
    m.turned(isBurnt ? '#4a413b' : '#74797d', s, 0.215, z, [[out - 0.03, 0.215], [out - 0.03, 0.18]], n)
    m.turned(DARK, s, 0.215, z, [[out - 0.05, 0.19], [out - 0.06, 0]], n)
    return m.turned(STEEL, s, 0.215, z, [[out - 0.045, 0.07], [out - 0.045, 0]], 12)
  }
  m.turned(RUBBER, s, y, z, [[out - 0.21, r - 0.02], [out - 0.18, r], [out - 0.03, r], [out, r - 0.03], [out, lip]], n)
  if (d.hasLids) {
    m.turned(metal, s, y, z, [[out + 0.002, r - 0.045], [out + 0.002, 0]], n)
    m.turned(DARK, s, y, z, [[out + 0.004, r - 0.062], [out + 0.004, r - 0.07]], n)
    m.turned(DARK, s, y, z, [[out + 0.004, 0.185], [out + 0.004, 0.177]], n)
    // (Slits, by which one sees it turn.)
    for (let i = 0; i < LID_SLITS; i++) {
      const [c, k] = [Math.cos((i / LID_SLITS) * TURN), Math.sin((i / LID_SLITS) * TURN)]
      const at = (r: number, side: number): Corner => [s * (out + 0.004), y + k * r + c * side, z + c * r - k * side]
      m.quad(DARK, at(0.2, -0.014), at(r - 0.075, -0.02), at(r - 0.075, 0.02), at(0.2, 0.014), [s, 0, 0])
    }
    return m.turned(DARK, s, y, z, [[out + 0.004, 0.03], [out + 0.004, 0]], 10)
  }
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

/** What each picture of it shows: whole; its windows cracked, or broken out; burnt out; and with its doors, its hood and its trunk away, for what is behind them, not burnt and burnt. */
export const STATES = ['whole', 'cracked', 'broken', 'burnt', 'open', 'burntOpen'] as const
export type SkinState = (typeof STATES)[number]

/** All of it but its wheels and its mirrors. */
export function fineCar(b: Builder, d: CarDesign, paint: string, state: SkinState) {
  const isBurnt = state === 'burnt' || state === 'burntOpen'
  const isOpen = state === 'open' || state === 'burntOpen'
  const gone = isBurnt ? 2 : state === 'broken' ? 1 : state === 'cracked' ? 0.3 : 0
  const { w, l: length } = sizeOf(d.look)
  const [half, end] = [w / 2, length / 2]
  const l = linesOf(d)
  const m = new CarMaker(b)
// (Of one burnt out, what the paint was is told by the baker: BURNT.)
  const c = paint
  const trim = isBurnt ? CHAR : TRIM
  const { cabin, doorsAt } = d
  const waist = (z: number) => along(d.top, z)
  const middle: Corner = [0, 0.6, 0]

  // ── Its sides, from the middle of its nose to the middle of its tail ──
  const heights = [0, 0.06, 0.12, 0.21, 0.3, 0.41, 0.52, 0.6, 0.66, 0.72, 0.78, 0.83, 0.88, 0.96, 1]
  type Station = { u: number; low: number }
  const [ARCH_R, WHEEL_R] = [archOf(d), wheelOf(d)]
  const arch = (z: number): Station[] => [{ u: l.at(z + ARCH_R), low: SILL_Y }, ...Array.from({ length: 13 }, (_, i) => ({ u: l.at(z + Math.cos((i / 12) * Math.PI) * ARCH_R), low: WHEEL_R + Math.sin((i / 12) * Math.PI) * ARCH_R })), { u: l.at(z - ARCH_R), low: SILL_Y }]
  const isFree = (u: number) => [AXLE, -AXLE].every((z) => u < l.at(z + ARCH_R) - 0.03 || u > l.at(z - ARCH_R) + 0.03)
  const cuts = doorsAt.flat().map(l.at)
  const lidU = l.end - (d.isHatch ? 0.72 : 0)
  const plain = [...Array.from({ length: 60 }, (_, i) => (i / 60) * l.end), ...l.us, ...cuts, lidU].filter(isFree)
  const between = (from: number, to: number) => plain.filter((u) => u > from && u < to).sort((p, q) => p - q).map((u) => ({ u, low: SILL_Y }))
  const stations = [{ u: 0, low: SILL_Y }, ...between(0.001, l.at(AXLE)), ...arch(AXLE), ...between(l.at(AXLE), l.at(-AXLE)), ...arch(-AXLE), ...between(l.at(-AXLE), l.end + 1)]
  const isDoor = (i: number) => {
    const u = (stations[i].u + stations[i + 1].u) / 2
    return doorsAt.some(([a, z]) => u > l.at(a) && u < l.at(z))
  }
  for (const s of [1, -1]) {
    m.sheet(c, heights.map((h) => stations.map(({ u, low }) => mirrored(l.on(u, Math.max(low, mixed(SILL_Y, l.top(u), h))), s))), middle, (row, i) => isOpen && ((row > 1 && isDoor(i)) || (d.isHatch && row > 1 && stations[i].u >= lidU - 1e-6)))
    if (!isBurnt && !isOpen && d.handle !== 'none')
      for (const [, z1] of doorsAt) {
        // Its handles.
        const u = l.at(z1 + 0.17)
        if (d.handle === 'flush') {
          patch(m, l, TRIM, { u: [u - 0.1, u + 0.1], low: [d.handleY, d.handleY + 0.004], high: [d.handleY + 0.022, d.handleY + 0.026] }, 0.004, [s])
          continue
        }
        patch(m, l, d.handle === 'paint' ? paint : TRIM, { u: [u - 0.09, u + 0.09], low: [d.handleY, d.handleY + 0.008], high: [d.handleY + 0.035, d.handleY + 0.043] }, 0.022, [s])
        patch(m, l, trim, { u: [u - 0.08, u + 0.08], low: [d.handleY - 0.03, d.handleY - 0.022], high: [d.handleY, d.handleY + 0.008] }, 0.004, [s])
      }
    // The dark behind its wheels.
    for (const z of [AXLE, -AXLE]) m.quad(DARK, [s * (half - 0.27), 0.2, z - 0.42], [s * (half - 0.27), WHEEL_R + 0.43, z - 0.42], [s * (half - 0.27), WHEEL_R + 0.43, z + 0.42], [s * (half - 0.27), 0.2, z + 0.42], [s, 0, 0])
  }

  // ── What is over them, from one side to the other: the hood, and the trunk ──
  const over = (u: number, q: number, up = 0): Corner => {
    const [x, y, z] = l.edge(u)
    return [x * q, y + up + (1 - q * q) * d.crown * Math.min(1, x / 0.4), z]
  }
  const across = [-1, -0.86, -0.7, -0.5, -0.25, 0, 0.25, 0.5, 0.7, 0.86, 1]
  const isRim = (i: number) => i === 0 || i === across.length - 2
  const deck = (us: number[]) => {
    m.sheet(c, us.map((u) => across.map((q) => over(u, q))), [0, -9, 0], (_r, i) => isOpen && !isRim(i))
    if (!isBurnt && !isOpen) for (const s of [1, -1]) m.sheet(DARK, us.map((u) => [0.845, 0.875].map((q) => mirrored(over(u, q, 0.005), s))), [0, -9, 0])
  }
  const [cowl, foot] = [l.at(cabin[0][0] - 0.03), l.at(cabin[3][0] + 0.02)]
  const every = (from: number, to: number) => [from, ...plain.filter((u) => u > from + 0.02 && u < to - 0.02).sort((p, q) => p - q), to]
  deck(every(0, cowl))
  if (!d.isHatch) deck(every(foot, l.end))
  else if (!isOpen) m.sheet(c, every(foot, l.end).map((u) => [-1, 0, 1].map((q) => over(u, q))), [0, -9, 0])
  if (isOpen) {
    // What is under the one, and in the other.
    const z = (cabin[0][0] + end) / 2 - 0.05
    m.box(DARK, 0, 0.5, z, w - 0.42, 0.42, end - cabin[0][0] - 0.3)
    m.box(isBurnt ? CHAR : STEEL, -0.1, 0.74, z - 0.12, 0.62, 0.1, 0.46)
    m.box(isBurnt ? '#3d3531' : TRIM, -0.1, 0.8, z - 0.12, 0.34, 0.05, 0.36)
    m.box(isBurnt ? '#4a3b32' : '#3b3f43', 0.48, 0.74, z - 0.3, 0.24, 0.12, 0.2)
    m.box(isBurnt ? '#4a3b32' : '#8d9296', -0.52, 0.73, z + 0.22, 0.16, 0.08, 0.16)
    if (!d.isHatch) m.quad(INSIDE, [-half + 0.2, 0.42, cabin[3][0]], [half - 0.2, 0.42, cabin[3][0]], [half - 0.2, 0.42, -end + 0.12], [-half + 0.2, 0.42, -end + 0.12], [0, 1, 0])
  }

  // ── The cabin: its sides lean in to the roof; the windows are cut from them ──
  const [low, high] = [cabin[0][1], cabin[1][1]]
  const wide = (y: number) => mixed(d.cabinW[0], d.cabinW[1], (y - low) / (high - low))
  const outline: Flat[] = [[cabin[0][0], low - 0.06], cabin[0], ...d.roof, cabin[3], [cabin[3][0], cabin[3][1] - 0.06]]
  for (const s of [1, -1]) {
    const on = (p: Flat, off = 0): Corner => [s * (wide(p[1]) + off), p[1], p[0]]
    const out: Corner = [s, 0.25, 0]
    m.piece(c, outline, (p) => on(p), out, d.windows.map(({ edge }) => edge))
    for (const { edge, door } of d.windows) {
      if (!isOpen || door === null) glaze(m, { edge, on, out }, gone)
      m.ring(trim, edge, 0.022, (p) => on(p, 0.003), out)
    }
    if (!isBurnt) for (const z of d.posts) {
      const top = along(d.roof.toReversed(), z) - 0.04
      m.quad(TRIM, on([z + 0.05, low], 0.004), on([z + 0.05, top], 0.004), on([z - 0.05, top], 0.004), on([z - 0.05, low], 0.004), out)
    }
  }
  /** The front window, or the back one: between two of the corners of its side. */
  const slant = (foot: Flat, head: Flat, isFront: boolean) => {
    const isShut = !!d.isCab && !isFront
    const on = ([x, k]: Flat, off = 0): Corner => [x, mixed(foot[1], head[1], k) + off * 0.7, mixed(foot[0], head[0], k) + (isFront ? off : -off) * 0.7]
    const out: Corner = [0, 0.5, isFront ? 1 : -1]
    const at = (x: number, k: number, inset: number): Flat => [x * (wide(mixed(foot[1], head[1], k)) - inset), k]
    const loop = (k0: number, k1: number, inset: number) => [at(-1, k0, inset), at(1, k0, inset), at(1, k1, inset), at(-1, k1, inset)]
    const edge = loop(0.05, 0.94, 0.065)
    m.piece(c, loop(-0.08, 1, 0), on, out, isShut ? [] : [edge])
    if (isShut) return on
    // (A roof of glass goes on from it without a frame.)
    if (d.isGlassRoof && !isBurnt) m.piece(GLASS, loop(0.9, 1, 0.065), (p) => on(p, 0.002), out)
    glaze(m, { edge, on, out }, gone)
    m.ring(trim, edge, 0.02, (p) => on(p, 0.003), out)
    return on
  }
  const wind = slant(cabin[0], cabin[1], true)
  if (!isBurnt)
    for (const [x, by] of [[0.14, 0.5], [-0.42, 0.5]]) {
      // Its wipers.
      const [p, q] = [wind([x, 0.05], 0.02), wind([x + by, 0.11], 0.02)]
      m.quad(TRIM, p, q, [q[0], q[1] + 0.03, q[2] - 0.03], [p[0], p[1] + 0.03, p[2] - 0.03], [0, 0.6, 1])
    }
  if (!d.isHatch || !isOpen) slant(cabin[3], cabin[2], false)
  // Its roof, a little round; one of glass has its paint only along its sides.
  const roofAt = (qs: readonly number[]) => d.roof.map(([z, y], i) => qs.map((q): Corner => [q * wide(y), y + (i && i < d.roof.length - 1 ? (1 - q ** 4) * d.roofUp : 0), z]))
  const isGlass = d.isGlassRoof && !isBurnt
  m.sheet(isGlass ? GLASS : c, roofAt([-1, -0.8, -0.4, 0, 0.4, 0.8, 1]), [0, 0, 0])
  if (isGlass) for (const s of [1, -1]) m.sheet(c, roofAt([0.88, 1]).map((r) => r.map(([x, y, z]): Corner => [s * x, y + 0.006, z])), [0, 0, 0])
  if (d.hasRails && !isBurnt) {
    const [a, z] = [d.roof[0][0] - 0.12, d.roof.at(-1)![0] + 0.1]
    for (const s of [1, -1]) m.box(d.rail, s * (d.cabinW[1] - 0.05), high + 0.075, (a + z) / 2, 0.05, 0.035, a - z)
  }

  // ── Within ──
  if (isOpen || gone >= 0.5) seats(m, d, isBurnt)

  // ── What is on it ──
  if (isBurnt) return
  for (const p of d.trims) if (!isOpen || !d.isHatch || p.u[0] < 4.5 || p.high[0] < 0.5) patch(m, l, p.c, p, p.off ?? 0.006)
  patch(m, l, LAMP, d.lamp, 0.012)
  patch(m, l, TAIL_LAMP, d.tailLamp, 0.012)
  for (const p of [...d.lampLines, ...d.tailLines]) patch(m, l, p.c, p, p.off ?? 0.018)
  const plate = (y: number, up: number, s: 1 | -1) => {
    const at = (x: number, yy: number): Corner => [x, yy, l.on(s > 0 ? 0 : l.end, yy, 0.022)[2]]
    m.quad(PLATE, at(-0.16, y), at(0.16, y), at(0.16, y + up), at(-0.16, y + up), [0, 0, s])
  }
  if (!d.isCab) plate(0.4, 0.1, 1)
  if (isOpen) return
  plate(d.plateY, 0.12, -1)
  // The gaps of its doors.
  const gap = (z: number) => patch(m, l, DARK, { u: [l.at(z) - 0.014, l.at(z) + 0.014], low: [0.31, 0.31], high: [waist(z) - 0.01, waist(z) - 0.01] }, 0.005)
  for (const z of new Set(doorsAt.flat())) gap(z)
  patch(m, l, DARK, { u: [l.at(doorsAt[0][0]), l.at(doorsAt.at(-1)![1])], low: [0.295, 0.295], high: [0.32, 0.32] }, 0.005)
}
