// What the robots' shells are made of: the colours each kind left its factory in, and the three ways it looks since,
// by its level: as it was made, worn by months in a city at war, or rebuilt by The Creator out of others.

import { Builder } from './model'
import type { RobotKind } from './robots'

export const STYLES = ['made', 'worn', 'remade'] as const
export type Style = (typeof STYLES)[number]
/** From which level on each is seen. */
const FROM: Record<Style, number> = { made: 1, worn: 5, remade: 10 }
export const styleFrom = (style: Style) => FROM[style]
export const styleOf = (level: number): Style => (level >= FROM.remade ? 'remade' : level >= FROM.worn ? 'worn' : 'made')

type Paint = { shell: string; shade: string; mark: string; joint: string; face: string; metal: string }
const PAINT: Record<RobotKind, readonly [Paint, Partial<Paint>]> = {
  humanoid: [{ shell: '#dfe3e4', shade: '#b4bcc0', mark: '#4f9c84', joint: '#2b3036', face: '#14181d', metal: '#8b959c' }, { shell: '#c3cdd6', shade: '#8f9ca8', mark: '#d98a3a' }],
  courier: [{ shell: '#f0efe9', shade: '#c9cac5', mark: '#3c7fc4', joint: '#2b2f34', face: '#171b20', metal: '#8a9298' }, { shell: '#e6e2d4', shade: '#bdb7a4', mark: '#3f9c6a' }],
  hound: [{ shell: '#d9cdb6', shade: '#a99c84', mark: '#c26a4a', joint: '#2f2d2b', face: '#17191c', metal: '#8f8a80' }, { shell: '#d9b23c', shade: '#a98524', mark: '#23272b' }],
  charger: [{ shell: '#eceff0', shade: '#c3cacd', mark: '#e2b32f', joint: '#2d3237', face: '#171b20', metal: '#8a9298' }, { shell: '#d3dfe0', shade: '#a3b5b8', mark: '#3aa0a8' }],
  sprayer: [{ shell: '#eef0ec', shade: '#c6cbc3', mark: '#4aa35a', joint: '#2b3034', face: '#171b20', metal: '#8a9298' }, { shell: '#d8d9d2', shade: '#a9aba2', mark: '#c9a13a' }],
  patrol: [{ shell: '#e6dfcf', shade: '#bdb39e', mark: '#c26a4a', joint: '#33302d', face: '#17191c', metal: '#948f86' }, { shell: '#d5dade', shade: '#a5afb6', mark: '#3c6fa8' }],
  riot: [{ shell: '#34424f', shade: '#25303a', mark: '#e6dfcf', joint: '#1a1f24', face: '#0f1316', metal: '#7d8890' }, { shell: '#3d463c', shade: '#2b332b' }],
  sentry: [{ shell: '#4a545c', shade: '#343c43', mark: '#e2b32f', joint: '#1e2327', face: '#0f1316', metal: '#7d8890' }, { shell: '#565b4f', shade: '#3c4137' }],
  demolisher: [{ shell: '#e08a2a', shade: '#b86a1c', mark: '#23272b', joint: '#2b2f33', face: '#15181b', metal: '#8d959a' }, { shell: '#d9b12e', shade: '#a98620' }],
}
const REMADE: Paint = { shell: '#2f343a', shade: '#1f2328', mark: '#5a1a14', joint: '#14171a', face: '#0c0e10', metal: '#5f676e' }
/** What The Creator put on, from other machines: arms, coils, frames. */
export const TAKEN = '#b9812f'
export const SOOT = '#2a2826'
export const RUST = '#8a5230'
export const MUD = '#6f6350'
const WIRES = ['#b5392c', '#d0a32c', '#2f5f96', '#1c1e20']
/** Its eyes, whichever it is: The Creator's. */
export const EYE = '#ff3a24'
const EYE_GLOW = 1.7

const rgb = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16))
const mixed = (a: string, b: string, k: number) => `#${rgb(a).map((v, i) => Math.round(v * (1 - k) + rgb(b)[i] * k).toString(16).padStart(2, '0')).join('')}`
const Q = Math.PI / 2

export const paintOf = (kind: RobotKind, style: Style, look: number): Paint => (style === 'remade' ? REMADE : look % 2 ? { ...PAINT[kind][0], ...PAINT[kind][1] } : PAINT[kind][0])

/** Dead for so long (s), its lights go: out, on once more for a moment, and out for good. */
export const isOut = (deadS: number | null) => deadS !== null && deadS > 0.18 && (deadS < 0.32 || deadS > 0.42)
/** What flies off one as it is struck. */
export const chipsOf = (kind: RobotKind, id: number, level: number) => {
  const { shell, shade, joint } = paintOf(kind, styleOf(level), id)
  return [shell, shade, joint] as const
}

/** Builds with `b` as a robot in that style is: its plates dirty, or gone. */
export class Shell {
  constructor(
    readonly b: Builder,
    readonly style: Style,
    readonly p: Paint,
  ) {}
  get isWorn() {
    return this.style === 'worn'
  }
  get isRemade() {
    return this.style === 'remade'
  }
  /** A colour as it is by now. */
  tone = (c: string) => (this.isWorn ? mixed(c, MUD, 0.3) : c)
  /** A box as `Builder.box`, with no change of colour of its own. */
  box(w: number, h: number, d: number, c: string, x: number, y: number, z: number, ry = 0) {
    this.b.box(w, h, d, c, x, y, z, ry, 0)
  }
  /** One leaning: `rx`, `rz`. */
  slab(w: number, h: number, d: number, c: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
    this.b.part('box', c, x, y, z, w, h, d, rx, ry, rz, 0, 0)
  }
  /** A plate of the shell. `loss`: how likely it is gone by now, and the frame under it is seen. */
  plate(w: number, h: number, d: number, x: number, y: number, z: number, c = this.p.shell, loss = 0) {
    const { b, p } = this
    if (this.isWorn && b.rnd() < loss) return this.box(w * 0.72, h * 0.92, d * 0.72, p.joint, x, y + h * 0.04, z)
    this.box(w, h, d, this.tone(c), x, y, z)
    if (this.isWorn && b.rnd() < 0.35) this.box(w * 0.4, h * 0.3, d * 1.03, b.rnd() < 0.5 ? RUST : MUD, x + w * b.span(-0.25, 0.25), y + h * 0.04, z)
  }
  light(x: number, y: number, z: number, w: number, h: number, d: number, glow = EYE_GLOW, c = EYE) {
    this.b.part('box', c, x, y, z, w, h, d, 0, 0, 0, glow, 0)
  }
  /** A round one on an axle along x. */
  hub(c: string, x: number, y: number, z: number, r: number, w: number) {
    this.b.part('tube', c, x, y, z, r, w, r, 0, 0, Q, 0, 0)
  }
  wheel(x: number, y: number, z: number, r: number, w: number) {
    this.hub('#1f2225', x, y, z, r, w)
    this.slab(w * 1.1, r * 1.1, r * 0.5, this.p.metal, x, y, z)
  }
  /** Loose wires, hanging from one point. */
  wires(x: number, y: number, z: number, n = 3, l = 0.18) {
    const { b } = this
    for (let i = 0; i < n; i++) {
      const a = [x + b.span(-0.04, 0.04), y, z + b.span(-0.03, 0.03)]
      b.beam(a, [a[0] + b.span(-0.07, 0.07), y - l * b.span(0.8, 1.2), a[2] + b.span(-0.05, 0.07)], 0.016, WIRES[i % 4])
    }
  }
}
