// What opens in a way in (passage.ts): the leaves of a door, hinged at its sides, or a shutter that rolls up out of the
// way, slat by slat. Shut unless told otherwise.

import * as T from 'three'

import { Builder } from './model'
import type { GateKind } from './passage'

/** The opening it fills: the middle of its foot, turned to face out, and how wide and high it is (m); `rise`: how high its foot is over the ground before it. */
export type Frame = { x: number; y: number; z: number; turn: number; w: number; h: number; rise: number; kind: GateKind; /** A door that is one leaf of metal. */ isSolid?: boolean; /** No light is on behind it. */ isDark?: boolean }
/** What it is made of, each its colour: a frame, a shutter's slats, panes that light comes through; `boards`: no frame round panes, but all of a piece, with one narrow pane if there is `glass`. */
export type GateLook = { frame: string; slat?: string; glass?: string; boards?: string; /** No light comes through its panes. */ isDark?: boolean }

/** Wider than this, a door has two leaves (m). */
const LEAF_MOST_W = 1.2
const LEAF_T = 0.05
/** How far a leaf is opened. */
const SWING_RAD = 1.45
const SLAT_H = 0.16
/** How far a slat's foot stands out over the next, and how thick what the shutter ends in is. */
const SLAT_OUT = 0.035
const RAIL_H = 0.12
/** The slats that light comes through: from and to so high (m). */
const LIT = { from: 1.35, to: 1.67 }
/** Rolled up, so much of it is still to be seen (m). */
const LEFT_H = 0.1
const [STEEL, BRASS] = ['#a9aeb2', '#d6b25e']

/** One leaf, from its hinge along +x, or along −x (`way`). */
function leaf(b: Builder, w: number, h: number, way: 1 | -1, look: GateLook) {
  const bar = (u0: number, u1: number, v0: number, v1: number, c: string, t = LEAF_T, z = 0) => b.box(u1 - u0, v1 - v0, t, c, way * ((u0 + u1) / 2), v0, z, 0, 0)
  const [g, foot, y] = [0.01, 0.2, 0.02]
  if (look.glass && !look.boards) {
    const side = 0.07
    bar(g, g + side, y, h, look.frame)
    bar(w - g - side, w - g, y, h, look.frame)
    bar(g + side, w - g - side, h - side, h, look.frame)
    bar(g + side, w - g - side, y, foot, look.frame)
    b.part('box', look.glass, (way * w) / 2, (foot + h - side) / 2, 0, w - (g + side) * 2, h - side - foot, 0.015, 0, 0, 0, look.isDark ? 0 : 0.6, 0)
    for (const z of [0.05, -0.05]) bar(w - 0.17, w - 0.14, 0.85, 1.35, STEEL, 0.025, z)
  } else {
    const boards = look.boards ?? look.frame
    bar(g, w - g, y, h - 0.01, boards)
    if (look.glass) b.part('box', look.glass, way * w * 0.68, 1.45, 0, 0.16, 0.6, LEAF_T + 0.012, 0, 0, 0, look.isDark ? 0 : 0.75, 0)
    else for (const [v0, v1] of [[0.18, 0.92], [1.06, h - 0.16]]) for (const z of [LEAF_T / 2, -LEAF_T / 2]) bar(w * 0.18, w * 0.82, v0, v1, boards, 0.02, z)
    for (const z of [0.06, -0.06]) b.part('ball', look.glass ? STEEL : BRASS, way * (w - 0.1), 1, z, 0.045)
  }
}

/** One of them, as it stands. */
export class Gate {
  readonly group = new T.Group()
  private leaves: { mesh: T.Mesh; way: number }[] = []
  private shutter: { at: T.BufferAttribute; rest: Float32Array; top: number } | null = null
  private isOpen = 0

  constructor(
    readonly frame: Frame,
    look: GateLook,
    make: (g: T.BufferGeometry) => T.Mesh,
  ) {
    const { x, y, z, turn, w, h, kind } = frame
    this.group.position.set(x, y, z)
    this.group.rotation.y = turn
    if (kind === 'pull') {
      const isTwo = w > LEAF_MOST_W && !frame.isSolid
      for (const way of isTwo ? ([1, -1] as const) : ([1] as const)) {
        const b = new Builder(3)
        leaf(b, isTwo ? w / 2 : w, h, way, look)
        const mesh = make(b.geometry())
        mesh.position.x = (-way * w) / 2
        this.leaves.push({ mesh, way })
        this.group.add(mesh)
      }
      return
    }
    const b = new Builder(3)
    const slat = look.slat ?? look.frame
    const n = Math.ceil((h - RAIL_H) / SLAT_H)
    const front = (c: string, u0: number, u1: number, v0: number, v1: number, z0: number, z1: number, glow = 0) => {
      const far = Math.hypot(v1 - v0, z0 - z1)
      b.faces(c, [u0, v0, z0, u1, v0, z0, u1, v1, z1, u0, v0, z0, u1, v1, z1, u0, v1, z1], Array.from({ length: 6 }, () => [0, (z0 - z1) / far, (v1 - v0) / far]).flat(), glow)
    }
    for (let i = 0; i < n; i++) {
      const [v0, v1] = [RAIL_H + i * SLAT_H, Math.min(h, RAIL_H + (i + 1) * SLAT_H)]
      front(slat, -w / 2, w / 2, v0, v1, SLAT_OUT, 0)
      if (look.glass && v0 > LIT.from - SLAT_H / 2 && v1 < LIT.to + SLAT_H / 2) {
        const panes = Math.max(2, Math.round(w / 0.75))
        for (let k = 0; k < panes; k++) front(look.glass, -w / 2 + (w * (k + 0.16)) / panes, -w / 2 + (w * (k + 0.84)) / panes, v0, v1, SLAT_OUT + 0.012, 0.012, look.isDark ? 0 : 0.75)
      }
    }
    b.box(w, RAIL_H, 0.08, look.frame, 0, 0, 0.02, 0, 0)
    const mesh = make(b.geometry())
    const at = mesh.geometry.getAttribute('position') as T.BufferAttribute
    this.shutter = { at, rest: (at.array as Float32Array).slice(), top: h }
    this.group.add(mesh)
  }
  get meshes() {
    return this.group.children as T.Mesh[]
  }
  /** Open so far, 0 to 1; whether that is another than it was. */
  open(k: number) {
    if (k === this.isOpen) return false
    this.isOpen = k
    for (const { mesh, way } of this.leaves) mesh.rotation.y = -way * SWING_RAD * k
    if (!this.shutter) return true
    const { at, rest, top } = this.shutter
    const up = (top - LEFT_H) * k
    // (Each slat goes up as far as the top, and is rolled up there.)
    for (let i = 1; i < rest.length; i += 3) at.array[i] = Math.min(top, rest[i] + up)
    at.needsUpdate = true
    return true
  }
  end() {
    this.group.traverse((o) => o instanceof T.Mesh && o.geometry.dispose())
  }
}
