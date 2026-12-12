// Things lying about the table that can be played with, whoever's turn it is: the chalk on the rail.
// Take hold of it and it turns over, chalk side down, and rubs where it is pushed, over the table as it
// is: the rail's top, down onto the cushion, over its nose and down onto the cloth, and back up. It
// leaves blue that soon fades (see Stage.rub). It does not slide: let go and it stays where it was, the
// right way up, or if that was off the rail it is put back on the nearest rail.
//
// Axes as stage.ts's: three's X is the world's x, Y is up (mm over the cloth), Z is the world's y.

import * as THREE from 'three'

import { CUSHION, FRAME, L, POCKETS, W, cushionPolys } from './table'

/** The chalk's side (mm), and how high it is lifted to turn over. */
const S = 22
const LIFT = 16
/** How long (s) it takes to put it back on the rail off the cloth. */
const HOME = 0.4
/** How far (mm) its middle keeps from an edge: half its diagonal. */
const KEEP = (S / 2) * Math.SQRT2

/**
 * A cube of cue chalk, half used: blue chalk in a paper wrapper, its top worn into a dish by the cue's
 * tip. Its base at its origin.
 */
function chalkCube() {
  const lip = 3
  const blue = new THREE.MeshStandardMaterial({ color: '#2d6fd6', roughness: 1 })
  const paper = new THREE.MeshStandardMaterial({ color: '#e9e5da', roughness: 0.8 })
  const cube = new THREE.Group()
  const body = new THREE.Mesh(new THREE.BoxGeometry(S, S - lip, S), [paper, paper, blue, paper, paper, paper])
  body.position.y = (S - lip) / 2
  // The top: a square of chalk round the dish the tip has worn into it.
  const rim = new THREE.Shape()
  rim.moveTo(-S / 2, -S / 2).lineTo(S / 2, -S / 2).lineTo(S / 2, S / 2).lineTo(-S / 2, S / 2).closePath()
  const hole = new THREE.Path()
  hole.absarc(0, 0, 7.5, 0, Math.PI * 2, true)
  rim.holes.push(hole)
  const top = new THREE.Mesh(new THREE.ExtrudeGeometry(rim, { depth: lip, bevelEnabled: false, curveSegments: 24 }), blue)
  top.rotation.x = -Math.PI / 2
  top.position.y = S - lip
  const dish = new THREE.Mesh(
    new THREE.LatheGeometry([0, 1.5, 3, 4.5, 6, 7.5].map((r) => new THREE.Vector2(r, S - lip + 0.3 + (r / 7.5) ** 2 * (lip - 0.3))), 24),
    new THREE.MeshStandardMaterial({ color: '#2d6fd6', roughness: 1, side: THREE.DoubleSide }),
  )
  for (const m of [body, top, dish]) {
    m.castShadow = true
    m.receiveShadow = true
    cube.add(m)
  }
  return cube
}

/** The heights over the cloth (mm) of the rail's top, and of the cushion's top at its nose and at its back. */
export type Heights = { rail: number; nose: number; back: number }

const CUSHIONS = cushionPolys()

function inPoly(poly: [number, number][], x: number, z: number) {
  let inside = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, zi] = poly[i]
    const [xj, zj] = poly[j]
    if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) inside = !inside
  }
  return inside
}

/**
 * What is at (x, z), and how far (mm) out past the cloth's edge: a pocket's hole (nothing); the cloth,
 * on the bed out to the cushions' backs (in a pocket's mouth, between its jaws, there is no cushion
 * over it); a cushion's top; or the rail's.
 */
export function surface(x: number, z: number): { on: Layer | 'hole'; out: number } {
  const out = Math.max(-x, x - L, -z, z - W)
  if (POCKETS.some((p) => Math.hypot(x - p.x, z - p.y) < p.r)) return { on: 'hole', out }
  if (out <= 0) return { on: 'cloth', out }
  if (out < CUSHION) return { on: CUSHIONS.some((c) => inPoly(c, x, z)) ? 'cushion' : 'cloth', out }
  return { on: 'rail', out }
}

export type Layer = 'cloth' | 'cushion' | 'rail'

/** The height of the table's top at (x, z): the cloth, a cushion's top (rising from its nose to its back), the rail's top. */
export function heightAt(x: number, z: number, h: Heights) {
  const { on, out } = surface(x, z)
  // (Over a hole there is nothing to stand on: lower than anything round it.)
  return on === 'hole' ? -1000 : on === 'cloth' ? 0 : on === 'cushion' ? h.nose + ((h.back - h.nose) * out) / CUSHION : h.rail
}

/** The nearest point to (x, z) where the chalk can be: on the table, inside the rail's outer edge, clear of the pockets. */
function onTable(x: number, z: number) {
  const F = FRAME - 6
  let px = Math.max(-F + KEEP, Math.min(L + F - KEEP, x))
  let pz = Math.max(-F + KEEP, Math.min(W + F - KEEP, z))
  // Off the pockets' holes: right up to the edge, its middle still on what is round the hole (it would
  // tip in past that), its face over the edge a little.
  for (const p of POCKETS) {
    const r = p.r + 3
    const dx = px - p.x
    const dz = pz - p.y
    const d = Math.hypot(dx, dz)
    if (d < r) {
      px = p.x + (dx / (d || 1)) * r
      pz = p.y + (dz / (d || 1)) * r
    }
  }
  return { x: px, z: pz }
}

/** The nearest point to (x, z) on the rail's top where the chalk can stand. */
function onRail(x: number, z: number) {
  const C = CUSHION + 4 + KEEP
  let px = x
  let pz = z
  // Off the cushions and the cloth: out to the nearest side.
  if (px > -C && px < L + C && pz > -C && pz < W + C) {
    const out = [px + C, L + C - px, pz + C, W + C - pz]
    const k = out.indexOf(Math.min(...out))
    if (k === 0) px = -C
    else if (k === 1) px = L + C
    else if (k === 2) pz = -C
    else pz = W + C
  }
  const q = onTable(px, pz)
  // Pushed off a pocket back onto the cushion: round the leather instead, out on the rail.
  return surface(q.x, q.z).on === 'rail' ? q : onTable(px + Math.sign(px - L / 2) * 60, pz + Math.sign(pz - W / 2) * 60)
}

/** A stroke of chalk rubbed from (x0, z0) to (x1, z1), on the cloth, a cushion's top or the rail. */
export type Rub = { x0: number; z0: number; x1: number; z1: number; on: Layer }

export class Chalk {
  readonly group = chalkCube()
  /** Where it stands (mm), and how high its base is off the cloth. */
  private x: number
  private z: number
  private h: number
  private turn: number
  /** How far it is turned over (0 upright, π chalk side down), about which axis. */
  private flip = new THREE.Vector3(1, 0, 0)
  private flipped = 0
  private held = false
  /** Where it was held from (its middle less the point under the finger). */
  private grip = { x: 0, z: 0 }
  /** Being put back on the rail: from where, to where, since when (ms). */
  private home: { x0: number; z0: number; h0: number; x1: number; z1: number; t: number } | null = null
  private at = 0

  constructor(
    x: number,
    z: number,
    turn: number,
    private heights: Heights,
  ) {
    const p = onRail(x, z)
    this.x = p.x
    this.z = p.z
    this.h = heights.rail
    this.turn = turn
    this.place()
  }

  /** How high its base is when it stands at (x, z): on the highest of what is under it (it does not sink into the cushion's edge, it tips off it once past it). */
  private floor(x: number, z: number) {
    return this.footing(x, z).h
  }

  /**
   * How it lies at (x, z): its face's middle this high, tipped to lie on what is under its edges. Over
   * a step (the rail down to a cushion, a cushion's nose down to the cloth) it leans from the higher
   * edge down into the lower side, pressed into the corner as a hand would, so that its face reaches
   * right up to the step. The lean: how far it falls along x and along z for each mm.
   */
  private footing(x: number, z: number) {
    const r = S / 2
    const at = (dx: number, dz: number) => heightAt(x + dx, z + dz, this.heights)
    const mid = at(0, 0)
    // (Over a hole there is nothing under that edge: it is held up by the rest.)
    const side = (a: number, b: number) => [a < -100 ? mid : a, b < -100 ? mid : b]
    const [l, rr] = side(at(-r, 0), at(r, 0))
    const [n, f] = side(at(0, -r), at(0, r))
    const most = Math.tan(Math.PI / 6)
    const sx = Math.max(-most, Math.min(most, (rr - l) / (2 * r)))
    const sz = Math.max(-most, Math.min(most, (f - n) / (2 * r)))
    // Its face's middle: on what is under it, or up on the higher edge as far as the lean lets it down.
    const h = Math.max(mid, Math.max(l, rr) - Math.abs(sx) * r, Math.max(n, f) - Math.abs(sz) * r)
    return { h, sx, sz }
  }

  /** How high its base is now (mm over the cloth): where the finger's ray should meet it. */
  get level() {
    return this.h
  }

  /** Whether the ray hits it. */
  hit(ray: THREE.Raycaster) {
    return ray.intersectObject(this.group, true).length > 0
  }

  /** Taken hold of at the point `p` (at its base's height): it turns over, chalk side down. */
  grab(p: THREE.Vector3) {
    this.held = true
    this.home = null
    this.grip = { x: this.x - p.x, z: this.z - p.z }
    const a = this.turn
    // Over towards the viewer, about its own side.
    this.flip.set(Math.cos(a), 0, -Math.sin(a))
  }

  /** The table's height under the finger at `p` (for where its ray meets the table: see Stage.hold). */
  under(p: THREE.Vector3) {
    return this.floor(p.x + this.grip.x, p.z + this.grip.z)
  }

  /**
   * Pushed, still held, to under the point `p` (on the table's top there). Once turned over and down
   * on the table, it rubs its chalk along the way: the stroke, if it left one.
   */
  drag(p: THREE.Vector3): Rub | null {
    if (!this.held) return null
    const q = onTable(p.x + this.grip.x, p.z + this.grip.z)
    const down = this.flipped > Math.PI * 0.9 && Math.abs(this.h - this.floor(this.x, this.z)) < 2
    const on = surface((this.x + q.x) / 2, (this.z + q.z) / 2).on
    if (on === 'hole') {
      this.x = q.x
      this.z = q.z
      return null
    }
    // Its face's lower edge down on what is under its middle: leaning into a step a cushion's height,
    // yes; hanging off the cushion's nose over the cloth far below, no.
    const lean = this.footing(q.x, q.z)
    const touches = lean.h - Math.max(Math.abs(lean.sx), Math.abs(lean.sz)) * (S / 2) - heightAt(q.x, q.z, this.heights) < 1.5
    const rub = down && touches && (q.x !== this.x || q.z !== this.z) ? { x0: this.x, z0: this.z, x1: q.x, z1: q.z, on } : null
    this.x = q.x
    this.z = q.z
    return rub
  }

  /** Let go: it turns back the right way up where it is, or off the rail it is put back on it. */
  release(now: number) {
    if (!this.held) return
    this.held = false
    if (surface(this.x, this.z).on !== 'rail') {
      const q = onRail(this.x, this.z)
      this.home = { x0: this.x, z0: this.z, h0: this.h, x1: q.x, z1: q.z, t: now }
    }
  }

  /** Moves it on to `now` (ms); whether it is still moving (or held). */
  step(now: number) {
    const dt = Math.min(0.05, this.at ? (now - this.at) / 1000 : 0)
    this.at = now
    let moving = this.held
    // Turning over (held) or back (let go).
    const want = this.held ? Math.PI : 0
    if (this.flipped !== want) {
      this.flipped += Math.sign(want - this.flipped) * Math.min(Math.abs(want - this.flipped), dt * Math.PI * 4)
      moving = true
    }
    if (this.home) {
      // Back on the rail in a low arc over the cushion.
      const k = Math.min(1, (now - this.home.t) / 1000 / HOME)
      const e = k * k * (3 - 2 * k)
      this.x = this.home.x0 + (this.home.x1 - this.home.x0) * e
      this.z = this.home.z0 + (this.home.z1 - this.home.z0) * e
      this.h = this.home.h0 + (this.heights.rail - this.home.h0) * e + 60 * 4 * k * (1 - k)
      if (k >= 1) this.home = null
      moving = true
    } else {
      // Down on what it stands on, lifted while it turns over; stepping down off an edge it drops.
      const h = this.floor(this.x, this.z) + Math.sin(this.flipped) * LIFT
      if (h > this.h) this.h = h
      else if (this.h - h > 0.05) {
        this.h = Math.max(h, this.h - Math.max(1, (this.h - h) * Math.min(1, dt * 25)))
        moving = true
      } else this.h = h
    }
    if (moving) this.place()
    return moving
  }

  private place() {
    const g = this.group
    g.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.turn)
    // Turned over about its own middle, its lowest corner on what it stands on; and leaning as that does.
    if (this.flipped) g.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(this.flip, this.flipped))
    const lean = this.footing(this.x, this.z)
    const up = new THREE.Vector3(-lean.sx, 1, -lean.sz).normalize()
    g.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), up))
    const mid = new THREE.Vector3(0, S / 2, 0).applyQuaternion(g.quaternion)
    const reach = (S / 2) * (Math.abs(Math.cos(this.flipped)) + Math.abs(Math.sin(this.flipped)))
    // Its middle stands out from where its face's middle is, square off the lean.
    g.position.set(this.x, this.h, this.z).addScaledVector(up, reach).sub(mid)
  }
}
