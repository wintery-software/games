// The one who plays, where it stands hidden: a column in front of it stays as solid as any, and through it shows
// the head's own colours, half there, with a thin line round it as the eye sees it. Both are drawn only where
// something nearer the eye was drawn before them: a head in full sight has neither.

import * as THREE from 'three'
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js'
import { LineSegments2 } from 'three/examples/jsm/lines/LineSegments2.js'
import { LineSegmentsGeometry } from 'three/examples/jsm/lines/LineSegmentsGeometry.js'

/** How much there its colours are, and the line's width (CSS px). */
const COLORS_OPACITY = 0.55
const LINE_WIDTH = 1.5
/** The line stands this far off the head toward the eye (mm): clear of the top that the head stands on. */
const LINE_OFF = 4
/** When both are drawn: after all that can hide the head, before a carpet (its pile about the head's foot hides nothing, see carpet.ts) and the sparks and dust. */
const COLORS_ORDER = -4
const LINE_ORDER = -3

/** A cube's edges (its half side `h`) where a side the eye sees meets one it does not, seen from above and from `x`, `z` (each -1 or 1). */
function outlineOf(h: number, x: number, z: number) {
  const sees = [x, 1, z]
  const ends: number[] = []
  for (let along = 0; along < 3; along++)
    for (const u of [-1, 1])
      for (const v of [-1, 1]) {
        const a = (along + 1) % 3
        const b = (along + 2) % 3
        if ((u === sees[a]) === (v === sees[b])) continue
        for (const end of [-h, h]) {
          const p = [0, 0, 0]
          p[along] = end
          p[a] = u * h
          p[b] = v * h
          ends.push(...p)
        }
      }
  return new LineSegmentsGeometry().setPositions(ends)
}

export class Outline {
  /** Goes on the head's body, and with it. */
  readonly group = new THREE.Group()
  private colors: THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>
  /** Each of the head's materials that it has worn, half there. */
  private half = new Map<THREE.Material, THREE.Material>()
  private line: LineSegments2
  private lineMaterial = new LineMaterial({ linewidth: LINE_WIDTH, transparent: true, depthWrite: false, depthFunc: THREE.GreaterDepth, fog: false })
  /** The line from each of the four corners it can be seen from: by whether the eye is toward +x, and +z. */
  private lines: LineSegmentsGeometry[]
  private eye = new THREE.Vector3()
  private turn = new THREE.Quaternion()

  /** For a head's body, a cube `side` mm across, with a material to each side. */
  constructor(
    private body: THREE.Mesh<THREE.BufferGeometry, THREE.Material[]>,
    side: number,
  ) {
    this.lines = [0, 1, 2, 3].map((i) => outlineOf(side / 2, i & 1 ? 1 : -1, i & 2 ? 1 : -1))
    this.colors = new THREE.Mesh(body.geometry, [])
    this.line = new LineSegments2(this.lines[0], this.lineMaterial)
    this.colors.renderOrder = COLORS_ORDER
    this.line.renderOrder = LINE_ORDER
    for (const o of [this.colors, this.line]) o.userData.isOutsideShading = true
    this.group.add(this.colors, this.line)
    this.wear()
    body.add(this.group)
  }

  /** What the head wears now (it blinks), half there. */
  private wear() {
    this.body.material.forEach((was, i) => {
      let m = this.half.get(was)
      if (!m) {
        m = was.clone()
        m.transparent = true
        m.opacity = COLORS_OPACITY
        m.depthWrite = false
        m.depthFunc = THREE.GreaterDepth
        this.half.set(was, m)
      }
      this.colors.material[i] = m
    })
  }

  /** What the head wore let go: it has a new skin. */
  clear() {
    for (const m of this.half.values()) m.dispose()
    this.half.clear()
    this.wear()
  }

  /** As `camera` sees it now: shown or not, the line in `color`. */
  step(camera: THREE.Camera, isShown: boolean, color: string) {
    this.group.visible = isShown
    if (!isShown) return
    this.wear()
    this.lineMaterial.color.set(color)
    this.eye.set(0, 0, 1).applyQuaternion(camera.quaternion).applyQuaternion(this.body.getWorldQuaternion(this.turn).invert())
    this.line.geometry = this.lines[(this.eye.x > 0 ? 1 : 0) + (this.eye.z > 0 ? 2 : 0)]
    this.line.position.copy(this.eye).multiplyScalar(LINE_OFF)
  }

  dispose() {
    for (const m of [...this.half.values(), this.lineMaterial]) m.dispose()
    for (const g of this.lines) g.dispose()
  }
}
