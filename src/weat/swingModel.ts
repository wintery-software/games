// A door that swings either way (swing.ts), drawn: two leaves of grey steel, each with a tall pane, a plate to push and
// one to kick, in a frame that says where it leads.

import * as T from 'three'

import { Builder } from './model'
import { FLOOR_Y, originOf, type Swing } from './rooms'
import { write } from './signs'
import { SWING_RAD } from './swing'

const H = 2.12
const LEAF_T = 0.07
const POST = 0.09
const LINTEL_H = 0.12
const SIGN = { w: 0.92, h: 0.26 }
const [STEEL, FRAME, PLATE, PANE, RUBBER] = ['#6d7a80', '#33393e', '#b9bec2', '#a9c9c0', '#1b1d1f']
const [BOARD, LETTERS] = ['#c2352b', '#f4f1ea']

export class SwingModel {
  readonly group = new T.Group()
  private leaves: { mesh: T.Mesh; way: 1 | -1 }[] = []
  private at = 0

  constructor(
    readonly swing: Swing,
    slot: number,
    make: (g: T.BufferGeometry) => T.Mesh,
  ) {
    const { x, z, w, d, signs } = swing
    const o = originOf(slot)
    const wide = Math.max(w, d)
    this.group.position.set(o.x + x + w / 2, FLOOR_Y, o.z + z + d / 2)
    // (Along x its south face is its front; along z, its east.)
    this.group.rotation.y = w > d ? 0 : Math.PI / 2
    const b = new Builder(slot + 9)
    for (const s of [-1, 1]) b.box(POST, H + LINTEL_H, 0.2, FRAME, s * (wide / 2 - POST / 2), 0, 0, 0, 0)
    b.box(wide, LINTEL_H, 0.2, FRAME, 0, H, 0, 0, 0)
    b.box(wide - POST * 2, 0.015, 0.3, PLATE, 0, 0, 0, 0, 0)
    signs?.forEach((text, i) => b.in(0, H + LINTEL_H, 0, i ? 0 : Math.PI, () => {
      b.box(SIGN.w, SIGN.h, 0.03, BOARD, 0, 0, 0.06, 0, 0)
      write(b, LETTERS, { text, high: 0.15, thick: 0.19 }, 0, 0.055, 0.075)
    }))
    this.group.add(make(b.geometry()))
    for (const way of [1, -1] as const) {
      const leaf = new Builder(slot + 9)
      const long = wide / 2 - POST - 0.008
      const bar = (u0: number, u1: number, v0: number, v1: number, c: string, t = LEAF_T) => leaf.box(u1 - u0, v1 - v0, t, c, way * ((u0 + u1) / 2), v0, 0, 0, 0)
      const [p, q, foot, top] = [long * 0.56, long * 0.82, 0.98, 1.82]
      bar(0, p, 0.03, H - 0.01, STEEL)
      bar(q, long, 0.03, H - 0.01, STEEL)
      bar(p, q, 0.03, foot, STEEL)
      bar(p, q, top, H - 0.01, STEEL)
      bar(p, q, foot, top, PANE, 0.016)
      bar(0.02, long - 0.02, 0.05, 0.3, PLATE, LEAF_T + 0.012)
      bar(long * 0.3, long - 0.04, 0.84, 0.93, PLATE, LEAF_T + 0.05)
      // (What keeps the sound in: round its edge, and where the two meet.)
      bar(0, long, 0, 0.03, RUBBER, LEAF_T + 0.02)
      bar(long - 0.015, long + 0.006, 0.03, H - 0.01, RUBBER, LEAF_T + 0.01)
      const mesh = make(leaf.geometry())
      mesh.position.x = (-way * wide) / 2 + way * POST
      this.leaves.push({ mesh, way })
      this.group.add(mesh)
    }
  }
  /** Open so far, −1 to 1 (swing.ts). */
  open(at: number) {
    if (at === this.at) return
    this.at = at
    for (const { mesh, way } of this.leaves) mesh.rotation.y = -way * at * SWING_RAD
  }
}
