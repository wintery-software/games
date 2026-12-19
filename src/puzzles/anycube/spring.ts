// A spring on a column: a steel plate on a coil. Whatever is on it presses it flat; let go, it throws its plate up and
// swings about its own height till it is still.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'

/** The plate's side and thickness, and how high its middle stands at rest; the coil's width, turns and wire (mm). */
const PLATE = 74
const THICK = 5
const REST = 18
const COIL_R = 26
const TURNS = 4
const WIRE = 2.4
/** The least the coil can be pressed to: its turns on one another, sunk between the plate and the top. */
const FLAT = THICK / 2 + 0.5
/** How fast it swings (rad/s), and how much of it is lost meanwhile. */
const SWING = 62
const LOST = 0.11
/** The time it is worked out by (s). */
const STEP = 1 / 480

export class Spring {
  readonly group = new THREE.Group()
  private plate: THREE.Mesh
  private coil: THREE.Mesh
  /** Where its plate's middle is (mm over the column's top), and how fast it goes (mm/s). */
  private y = REST
  private v = 0

  constructor(steel: THREE.Material) {
    const pts = Array.from({ length: TURNS * 24 + 1 }, (_, i) => {
      const a = (i / 24) * Math.PI * 2
      return new THREE.Vector3(Math.cos(a) * COIL_R, i / (TURNS * 24), Math.sin(a) * COIL_R)
    })
    // (Made as high as it stands at rest, with its foot at 0: pressed by its height.)
    const way = new THREE.CatmullRomCurve3(pts.map((p) => p.clone().setY(p.y * (REST - THICK / 2))))
    this.coil = new THREE.Mesh(new THREE.TubeGeometry(way, TURNS * 32, WIRE, 8), steel)
    this.plate = new THREE.Mesh(new RoundedBoxGeometry(PLATE, THICK, PLATE, 2, 2), steel)
    for (const o of [this.coil, this.plate]) o.castShadow = o.receiveShadow = true
    this.group.add(this.coil, this.plate)
    this.still()
  }

  /** On by `dt` s, under something whose foot is `foot` mm over the column's top (null: nothing is on it). */
  step(dt: number, foot: number | null) {
    const top = foot === null ? Infinity : Math.max(FLAT, foot - THICK / 2)
    if (this.y === REST && this.v === 0 && top >= REST) return
    for (let left = dt; left > 1e-6; left -= STEP) {
      const s = Math.min(STEP, left)
      this.v += (SWING * SWING * (REST - this.y) - 2 * LOST * SWING * this.v) * s
      this.y += this.v * s
      if (this.y > top) {
        this.y = top
        this.v = Math.min(0, this.v)
      }
      if (this.y < FLAT) {
        this.y = FLAT
        this.v = Math.max(0, this.v)
      }
    }
    if (top >= REST && Math.abs(this.y - REST) < 0.05 && Math.abs(this.v) < 4) return this.still()
    this.place()
  }

  /** At rest, with nothing on it. */
  still() {
    this.y = REST
    this.v = 0
    this.place()
  }

  private place() {
    this.plate.position.y = this.y
    this.coil.scale.y = Math.max(0.05, (this.y - THICK / 2) / (REST - THICK / 2))
  }
}
