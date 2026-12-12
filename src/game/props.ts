// Things lying about the table that can be played with, whoever's turn it is: the chalk on the rail.
// Take hold of it and it turns over, chalk side down, and rubs where it is pushed, on the rail or the
// cloth, leaving blue that soon fades (see Stage.rub). It does not slide: let go and it stays where it
// was, the right way up, or if that was on the cloth it is put back on the nearest rail.
//
// Axes as stage.ts's: three's X is the world's x, Y is up (mm over the cloth), Z is the world's y.

import * as THREE from 'three'

import { CUSHION, FRAME, L, POCKETS, W } from './table'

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

/** The nearest point to (x, z) where the chalk can stand on the rail: off the cloth's side of it, inside its outer edge, clear of the pockets. Also which way it was pushed, if it was. */
function onRail(x: number, z: number) {
  const F = FRAME - 6
  const C = CUSHION + 4
  let px = Math.max(-F + KEEP, Math.min(L + F - KEEP, x))
  let pz = Math.max(-F + KEEP, Math.min(W + F - KEEP, z))
  // Inside the rail's inner edge: out to the nearest side.
  const inX = px > -C - KEEP && px < L + C + KEEP
  const inZ = pz > -C - KEEP && pz < W + C + KEEP
  if (inX && inZ) {
    const out = [px - (-C - KEEP), L + C + KEEP - px, pz - (-C - KEEP), W + C + KEEP - pz]
    const k = out.indexOf(Math.min(...out))
    if (k === 0) px = -C - KEEP
    else if (k === 1) px = L + C + KEEP
    else if (k === 2) pz = -C - KEEP
    else pz = W + C + KEEP
  }
  // Off the pockets' holes and the leather round them.
  for (const p of POCKETS) {
    const r = p.r + 30 + KEEP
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

/** The nearest point to (x, z) on the cloth the chalk can stand on: within the cushions, off the pockets. */
function onCloth(x: number, z: number) {
  let px = Math.max(KEEP, Math.min(L - KEEP, x))
  let pz = Math.max(KEEP, Math.min(W - KEEP, z))
  for (const p of POCKETS) {
    const r = p.r + KEEP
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

/** Whether the point (x, z) is within the rail's inner edge (over the cushions or the cloth). */
export function inside(x: number, z: number) {
  const C = CUSHION + 4
  return x > -C && x < L + C && z > -C && z < W + C
}

/** A stroke of chalk rubbed from (x0, z0) to (x1, z1), on the cloth or on the rail. */
export type Rub = { x0: number; z0: number; x1: number; z1: number; cloth: boolean }

export class Chalk {
  readonly group = chalkCube()
  /** Where it stands (mm), on the cloth or the rail, and how high its base is off the cloth. */
  private x: number
  private z: number
  private cloth = false
  private h: number
  private turn: number
  /** How far it is turned over (0 upright, π chalk side down), about which axis. */
  private flip = new THREE.Vector3(1, 0, 0)
  private flipped = 0
  private held = false
  /** Where it was held from (its middle less the point under the finger). */
  private grip = { x: 0, z: 0 }
  /** Being put back on the rail off the cloth: from where, to where, since when (ms). */
  private home: { x0: number; z0: number; x1: number; z1: number; t: number } | null = null
  private at = 0

  /** `rail`: the rail's top's height over the cloth (mm). */
  constructor(
    x: number,
    z: number,
    turn: number,
    private rail: number,
  ) {
    this.h = rail
    const p = onRail(x, z)
    this.x = p.x
    this.z = p.z
    this.turn = turn
    this.place()
  }

  /** Whether the ray hits it. */
  hit(ray: THREE.Raycaster) {
    return ray.intersectObject(this.group, true).length > 0
  }

  /** Taken hold of at the point `p` (on whatever it stands on): it turns over, chalk side down. */
  grab(p: THREE.Vector3) {
    this.held = true
    this.home = null
    this.grip = { x: this.x - p.x, z: this.z - p.z }
    const a = this.turn
    // Over towards the viewer, about its own side.
    this.flip.set(Math.cos(a), 0, -Math.sin(a))
  }

  /** Whether it is held over the cloth (`p` is where the finger is, at that height). */
  over(p: THREE.Vector3) {
    return inside(p.x + this.grip.x, p.z + this.grip.z)
  }

  /**
   * Pushed, still held, to under the point `p` (on the cloth or the rail's top, whichever it is over).
   * Once turned over, it rubs its chalk along the way: the stroke, if it left one.
   */
  drag(p: THREE.Vector3): Rub | null {
    if (!this.held) return null
    const tx = p.x + this.grip.x
    const tz = p.z + this.grip.z
    const cloth = inside(tx, tz)
    const q = cloth ? onCloth(tx, tz) : onRail(tx, tz)
    const down = this.flipped > Math.PI * 0.9 && this.cloth === cloth && Math.abs(this.h - (cloth ? 0 : this.rail)) < 2
    const rub = down && (q.x !== this.x || q.z !== this.z) ? { x0: this.x, z0: this.z, x1: q.x, z1: q.z, cloth } : null
    this.x = q.x
    this.z = q.z
    this.cloth = cloth
    return rub
  }

  /** Let go: it turns back the right way up where it is, or off the cloth it goes back on the rail. */
  release(now: number) {
    if (!this.held) return
    this.held = false
    if (this.cloth) {
      const q = onRail(this.x, this.z)
      this.home = { x0: this.x, z0: this.z, x1: q.x, z1: q.z, t: now }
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
      this.h = this.rail * e + 60 * 4 * k * (1 - k)
      if (k >= 1) {
        this.home = null
        this.cloth = false
      }
      moving = true
    } else {
      // Down on what it stands on, lifted while it turns over.
      const floor = this.cloth ? 0 : this.rail
      const lift = Math.sin(this.flipped) * LIFT
      const h = floor + lift
      if (Math.abs(h - this.h) > 0.05) {
        this.h += (h - this.h) * Math.min(1, dt * 25)
        moving = true
      } else this.h = h
    }
    if (moving) this.place()
    return moving
  }

  private place() {
    const g = this.group
    g.position.set(this.x, this.h, this.z)
    g.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.turn)
    if (this.flipped) {
      // Turned over about its own middle, its lowest corner on what it stands on.
      g.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(this.flip, this.flipped))
      const mid = new THREE.Vector3(0, S / 2, 0).applyQuaternion(g.quaternion)
      const reach = (S / 2) * (Math.abs(Math.cos(this.flipped)) + Math.abs(Math.sin(this.flipped)))
      g.position.y += reach - mid.y
      g.position.x -= mid.x
      g.position.z -= mid.z
    }
  }
}
