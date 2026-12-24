// What tells from afar which buildings one can go into: a lit way in is one that leads somewhere (doors.ts), and no
// other is lit. Light comes out of its hall by day and by night, its glass and its sign shine, and the ground before it
// is lit by a real light. All of it follows from the list of doors: the land is not made anew for it.

import * as T from 'three'

import type { Door } from './doors'
import { drawBox, drawPiece, drawSlope, type Face, type FineSquare, isSolid, openingOf, type Tone } from './fine'
import { CHUNK, cornerOf, Grid, HEIGHT, squaresIn } from './grid'
import type { Land } from './land'
import { Gate, type Frame, type GateLook } from './gateModel'
import { Builder } from './model'
import { drawSign, SHUT_SIGNS, SIGNS, WALL_SIGNS } from './signs'
import { weatTuning } from './tuning'

const TUNED = weatTuning.values
type Piece = FineSquare['pieces'][number]
/** A drawn way in this near a door is that door's (m). */
const SAME = 1.2
/** How far into its wall a hall is seen, and that of a way in for cars (m). */
const HALL_D = 0.88
const GATE_D = 0.95
const HALL_LEAST_D = 0.26
/** Where a hall's own sides begin, behind the glass of its leaves. */
const SIDE_D = 0.18
/** How high what is seen of a hall is where no way in is drawn. */
const OPEN_H = 2.1
/** How far behind the wall's face what opens in it stands: a door's leaves, and a shutter (m). */
const LEAVES_D = 0.2
const SHUTTER_D: Partial<Record<Piece['kind'], number>> = { gate: 0.3, garage: 0.3, dock: 0.2 }
/** Laid so far over what it lights (m). */
const OVER = 0.012
/** The land's tones that letters over a door are in (weat_block.py, weat_costco.py), and what they shine in. */
const SIGN_TONES: Record<string, string> = { dba63f: '#ffc247', e3e2da: '#ffeccb', cf2a3c: '#ff4a55', '2563a6': '#4b9cf0' }
/** A sign over a door: so high over its foot, no farther out, its middle no farther to a side than the door's edge and this (m); its letters no farther apart. */
const SIGN = { from: 1.8, to: 9, out: 2.6, aside: 1.2, gap: 1 }
const [WALL, FENDER, FLOOR, LAMP, GLASS] = ['#ffc27a', '#a8744a', '#c98f58', '#fff3d6', '#ffd292']
/** The same with the light out in it: what each is made of. */
const UNLIT: Record<string, string> = { [WALL]: '#6f6b64', [FENDER]: '#5c5750', [FLOOR]: '#5a564f', [LAMP]: '#8a8c8d', [GLASS]: '#3f494f' }

/** Where a door's light comes from: over the middle of its foot, the way it faces, and how wide it is. */
export type Shine = { x: number; y: number; z: number; nx: number; nz: number; w: number }

/** What is lit of the land's doors, as one model, where their light falls from, and what opens in each. */
export function entranceModel(land: Land, doors: readonly Door[]): { model: Builder; shines: Shine[]; frames: Frame[] } {
  const model = new Builder(7)
  const grid = new Grid(land.chunk)
  const known = new Map<number, FineSquare | null>()
  const fineOf = (c: number) => (known.has(c) ? known.get(c)! : (known.set(c, land.fineOf(c)), known.get(c)!))
  /** The squares round a door, each with its corner. */
  const squaresAt = ({ x, z }: Door) => {
    const all: { fine: FineSquare; x0: number; z0: number }[] = []
    for (const c of squaresIn(x - CHUNK, z - CHUNK, x + CHUNK, z + CHUNK)) {
      const fine = fineOf(c)
      const [x0, z0] = cornerOf(c)
      if (fine) all.push({ fine, x0, z0 })
    }
    return all
  }
  let isDark = false
  const quad = (c: string, glow: number, at: readonly number[], n: readonly number[]) => {
    if (isDark) [c, glow] = [UNLIT[c] ?? c, 0]
    const corner = (i: number) => at.slice(i * 3, i * 3 + 3)
    model.faces(c, [0, 1, 2, 0, 2, 3].flatMap(corner), [0, 1, 2, 3, 4, 5].flatMap(() => n), glow)
  }
  const shines: Shine[] = []
  const frames: Frame[] = []

  for (const d of doors) {
    isDark = !!d.isDark
    const squares = squaresAt(d)
    const [ux, uz] = [d.nz, -d.nx]
    let [mine, near]: [{ p: Piece; x0: number; z0: number } | null, number] = [null, SAME]
    for (const { fine, x0, z0 } of squares)
      for (const p of fine.pieces) {
        if (p.isElsewhere || !openingOf(p)) continue
        const far = Math.hypot(x0 + (p.ax + p.bx) / 2 - d.x, z0 + (p.az + p.bz) / 2 - d.z)
        if (far < near && (d.y < 0 || Math.abs(p.y - d.y) < 2)) [mine, near] = [{ p, x0, z0 }, far]
      }
    const y = d.y >= 0 ? d.y : grid.floorUnder(d.x + d.nx * 1.7, d.z + d.nz * 1.7, HEIGHT)
    if (mine) {
      const { p, x0, z0 } = mine
      const { from, to, foot, top } = openingOf(p)!
      const W = Math.hypot(p.bx - p.ax, p.bz - p.az)
      const [vx, vz] = [(p.bx - p.ax) / W, (p.bz - p.az) / W]
      const n = [-vz, 0, vx]
      const at = (u: number, v: number, o: number) => [x0 + p.ax + vx * u + n[0] * o, p.y + v, z0 + p.az + vz * u + n[2] * o]
      const front = (c: string, glow: number, a: number, b: number, v0: number, v1: number, o: number) => quad(c, glow, [...at(a, v0, o), ...at(b, v0, o), ...at(b, v1, o), ...at(a, v1, o)], n)
      const back = SHUTTER_D[p.kind] ?? LEAVES_D
      const [x, , z] = at((from + to) / 2, 0, -back)
      frames.push({ x, y: p.y + foot, z, turn: Math.atan2(n[0], n[2]), w: to - from, h: top - foot, rise: foot, kind: d.kind, isSolid: isSolid(p), isDark })
      const isGate = p.kind !== 'door'
      const deep = -Math.max(back + 0.04, clear(at, from, to, top, isGate ? GATE_D : HALL_D))
      const k = isGate ? 0.75 : 1
      front(WALL, k, from, to, foot, top, deep)
      // (Where cars go in, what they would run against is of another colour.)
      if (isGate) front(FENDER, k * 0.6, from, to, foot, foot + 0.9, deep + OVER), front(LAMP, 0.5, from, to, foot + 0.9, foot + 0.98, deep + OVER)
      const lamps = isGate ? Math.max(1, Math.round((to - from) / 2.6)) : 1
      const each = (to - from) / lamps
      for (let i = 0; i < lamps; i++) front(LAMP, 2, from + each * (i + 0.2), from + each * (i + 0.8), top - 0.3, top - 0.16, deep + OVER)
      quad(FLOOR, k * 0.5, [...at(from, foot + 0.03, -0.05), ...at(to, foot + 0.03, -0.05), ...at(to, foot + 0.03, deep), ...at(from, foot + 0.03, deep)], [0, 1, 0])
      for (const [u, way] of [[from + OVER, 1], [to - OVER, -1]] as const) {
        const [a, b] = way > 0 ? [-SIDE_D, deep] : [deep, -SIDE_D]
        quad(WALL, k * 0.7, [...at(u, foot, a), ...at(u, foot, b), ...at(u, top, b), ...at(u, top, a)], [vx * way, 0, vz * way])
      }
      if (!isGate) {
        // The glass round it, and beside it where the same glass goes on.
        const meets = (q: Piece, qx: number, qz: number) => [[q.ax, q.az, p.bx, p.bz], [q.bx, q.bz, p.ax, p.az]].some(([a, b, c, e]) => Math.hypot(qx + a - x0 - c, qz + b - z0 - e) < 0.15)
        for (const s of squares) for (const q of s.fine.pieces) if (!q.isElsewhere && (q === p || (q.kind === 'glass' && q.y === p.y && meets(q, s.x0, s.z0)))) drawPiece((c, m, t, _, variant) => t === land.trims.glass && quad(GLASS, 0.55 + variant * 0.09, c.map((v, i) => v + m[i % 3] * OVER), m), q, land.tones, land.trims, s.x0, s.z0)
      }
    } else {
      // No way in is drawn there: one in the wall's face, in a frame.
      let o = 1
      while (o > -1.5 && !grid.get(Math.floor(d.x + d.nx * o), Math.floor(y) + 1, Math.floor(d.z + d.nz * o))) o -= 0.05
      const half = Math.min(1.2, d.w / 2 - 0.1)
      const face = o + 0.12
      const front = (c: string, glow: number, a: number, b: number, v0: number, v1: number, more: number) => quad(c, glow, [[a, v0], [b, v0], [b, v1], [a, v1]].flatMap(([u, v]) => [d.x + ux * u + d.nx * (face + more), y + v, d.z + uz * u + d.nz * (face + more)]), [d.nx, 0, d.nz])
      front('#303338', 0, -half - 0.1, half + 0.1, 0, OPEN_H + 0.1, 0)
      front(WALL, 1, -half, half, 0.02, OPEN_H, OVER)
      front(LAMP, 2, -half * 0.6, half * 0.6, OPEN_H - 0.3, OPEN_H - 0.16, OVER * 2)
      const out = face + 0.05
      frames.push({ x: d.x + d.nx * out, y, z: d.z + d.nz * out, turn: Math.atan2(d.nx, d.nz), w: half * 2, h: OPEN_H, rise: 0, kind: d.kind, isDark })
    }
    if (!isDark) shine(d, y, squares)
    if (d.place in SIGNS) drawSign(model, isDark ? { ...SIGNS[d.place], isDark } : SIGNS[d.place], y)
    if (!isDark) shines.push({ x: d.x, y, z: d.z, nx: d.nx, nz: d.nz, w: d.w })
  }

  /** How deep a hall may be: up to the first of the land's own cubes that stands in it, and `most`. */
  function clear(at: (u: number, v: number, o: number) => number[], from: number, to: number, top: number, most: number) {
    let deep = most
    for (let u = from + 0.05; u < to; u += 0.1)
      for (let v = 0.5; v < top; v++) {
        let isOpen = false
        for (let o = 0; o < deep; o += 0.02) {
          const [x, y, z] = at(u, v, -o)
          const isFull = grid.get(Math.floor(x), Math.floor(y), Math.floor(z)) !== 0
          if (isFull && isOpen) deep = Math.max(HALL_LEAST_D, o - 0.04)
          isOpen = !isFull
        }
      }
    return deep
  }

  /** The letters over a door, lit. */
  function shine(d: Door, foot: number, squares: ReturnType<typeof squaresAt>) {
    type Part = { u: number; y: number; hex: string; draw: (f: Face) => void }
    const parts: Part[] = []
    const add = (x: number, y: number, z: number, tone: Tone, draw: Part['draw']) => {
      const hex = new T.Color().fromArray(tone.color).getHexString()
      const [dx, dz] = [x - d.x, z - d.z]
      const out = dx * d.nx + dz * d.nz
      const up = y - foot
      if (hex in SIGN_TONES && out > -0.4 && out < SIGN.out && up > SIGN.from && up < SIGN.to) parts.push({ u: dx * d.nz - dz * d.nx, y, hex, draw })
    }
    for (const { fine, x0, z0 } of squares) {
      for (const b of fine.boxes) add(x0 + b.x, b.y, z0 + b.z, land.tones[b.tone], (f) => drawBox(f, b, b.y, land.tones, x0, z0))
      for (const s of fine.slopes) {
        const mid = [0, 1, 2].map((j) => s.at.reduce((sum, v, i) => sum + (i % 3 === j ? v : 0), 0) / (s.at.length / 3))
        add(x0 + mid[0], mid[1], z0 + mid[2], land.tones[s.tone], (f) => drawSlope(f, s, land.tones, x0, z0))
      }
    }
    // One sign: letters of one colour, side by side.
    const left = new Set(parts)
    for (const first of parts) {
      if (!left.delete(first)) continue
      const all = [first]
      for (const p of all) for (const q of left) if (q.hex === p.hex && Math.abs(q.u - p.u) < SIGN.gap && Math.abs(q.y - p.y) < SIGN.gap) left.delete(q), all.push(q)
      const [a, b] = [Math.min(...all.map((p) => p.u)), Math.max(...all.map((p) => p.u))]
      if (all.length < 3 || Math.abs(a + b) / 2 > d.w / 2 + SIGN.aside) continue
      for (const p of all) p.draw((at, n) => quad(SIGN_TONES[p.hex], 1, at.map((v, i) => v + n[i % 3] * OVER), n))
    }
  }
  return { model, shines, frames }
}

/** The signs on the stores that are shut, unlit, and the letters on the land's buildings. */
export function drawWallSigns(model: Builder, land: Land) {
  for (const sign of WALL_SIGNS) drawSign(model, sign, sign.foot)
  const grid = new Grid(land.chunk)
  for (const sign of Object.values(SHUT_SIGNS).flat()) {
    const [[ax, az], [bx, bz]] = sign.wall
    const long = Math.hypot(bx - ax, bz - az)
    const [ux, uz] = [(bx - ax) / long, (bz - az) / long]
    // (Over the ground before the wall.)
    drawSign(model, sign, grid.floorUnder(ax + ux * sign.along - uz * 1.7, az + uz * sign.along + ux * 1.7, HEIGHT))
  }
}

/** So many doors, the nearest, light the ground before them; one is chosen no farther off than this, and grows dim toward it and toward the next to be chosen (m). */
const LIGHTS = 3
const LIGHTS_ON_PHONE = 2
const SEEN = 32
const DIM = 6
const REACH = 9

/** The lit doors of the land in the scene. */
export class Entrances {
  readonly group = new T.Group()
  readonly lights: T.SpotLight[]
  private mesh: T.Mesh | null = null
  private shines: Shine[] = []
  /** What opens in each door, as in the list of them. */
  gates: Gate[] = []

  constructor(isPhone: boolean) {
    this.lights = Array.from({ length: isPhone ? LIGHTS_ON_PHONE : LIGHTS }, () => new T.SpotLight('#ffb45e', 0, REACH, 0.9, 1, 1.2))
    this.group.add(...this.lights, ...this.lights.map((l) => l.target))
  }
  set(land: Land, doors: readonly Door[], material: T.Material, layer: number) {
    this.mesh?.geometry.dispose()
    if (this.mesh) this.group.remove(this.mesh)
    for (const g of this.gates) this.group.remove(g.group), g.end()
    const { model, shines, frames } = entranceModel(land, doors)
    drawWallSigns(model, land)
    const hex = ({ color }: Tone) => `#${new T.Color().fromArray(color).getHexString()}`
    const look: GateLook = { frame: hex(land.trims.frame), slat: hex(land.trims.shutter), glass: GLASS }
    const lookOf = (f: Frame): GateLook => ({ ...look, ...(f.isSolid && { boards: hex(land.trims.coping) }), ...(f.isDark && { glass: UNLIT[GLASS], isDark: true }) })
    this.gates = frames.map((f) => new Gate(f, lookOf(f), (g) => {
      const mesh = new T.Mesh(g, material)
      mesh.castShadow = mesh.receiveShadow = true
      mesh.layers.enable(layer)
      return mesh
    }))
    this.group.add(...this.gates.map((g) => g.group))
    this.shines = shines
    this.mesh = new T.Mesh(model.geometry(), material)
    this.mesh.layers.enable(layer)
    this.group.add(this.mesh)
  }
  /** As bright as it is (`day`, 1 by day, 0 by night) before the doors nearest to what is looked at; null: no land is seen. */
  light(day: number | null, look: { x: number; z: number }) {
    if (this.mesh) this.mesh.visible = day !== null
    for (const g of this.gates) g.group.visible = day !== null
    const near = day === null ? [] : this.shines.map((s) => ({ s, far: Math.hypot(s.x - look.x, s.z - look.z) })).sort((a, b) => a.far - b.far)
    const end = Math.min(SEEN, near[this.lights.length]?.far ?? SEEN)
    this.lights.forEach((l, i) => {
      const at = near[i]
      l.intensity = at ? (TUNED.doorNight + (TUNED.doorDay - TUNED.doorNight) * day!) * Math.max(0, Math.min(1, (end - at.far) / DIM)) : 0
      if (!at) return
      const { x, y, z, nx, nz, w } = at.s
      l.position.set(x - nx * 0.6, y + 2, z - nz * 0.6)
      l.target.position.set(x + nx * 1.7, y, z + nz * 1.7)
      l.angle = Math.min(1.15, Math.atan((w / 2 + 0.6) / 2))
    })
  }
}
