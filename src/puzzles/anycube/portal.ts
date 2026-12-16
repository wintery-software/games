// The head going through a portal: drawn down into the well, its foot first, narrowed to the ring and twisted as it goes,
// and let out of the other the same way back. Its shape itself is bent, so that its light, its shadow and the column's edge
// hiding it all follow.

import * as THREE from 'three'

/** How wide it is where it goes through the ring, of its own width. */
const NECK = 0.46
/** From how high over the ring it is drawn in (mm), and how far round it is turned by there. */
const REACH = 78
const TWIST = 1.5
/** How many parts each side is of, to bend. */
const PARTS = 20

/** A cube with rounded edges as three's RoundedBoxGeometry has it (the same sides, the same places of its pictures), but fine enough all over to be bent. */
function fineCube(side: number, round: number) {
  const g = new THREE.BoxGeometry(side, side, side, PARTS, PARTS, PARTS)
  const { position, normal } = g.attributes
  const p = new THREE.Vector3()
  const inner = new THREE.Vector3()
  const half = side / 2 - round
  for (let i = 0; i < position.count; i++) {
    p.fromBufferAttribute(position, i)
    inner.set(THREE.MathUtils.clamp(p.x, -half, half), THREE.MathUtils.clamp(p.y, -half, half), THREE.MathUtils.clamp(p.z, -half, half))
    p.sub(inner)
    if (p.lengthSq() > 0) p.normalize()
    normal.setXYZ(i, p.x, p.y, p.z)
    p.multiplyScalar(round).add(inner)
    position.setXYZ(i, p.x, p.y, p.z)
  }
  return g
}

export class Squeeze {
  readonly geometry: THREE.BufferGeometry
  private places: Float32Array
  private normals: Float32Array

  constructor(
    private side: number,
    round: number,
  ) {
    this.geometry = fineCube(side, round)
    this.places = (this.geometry.attributes.position.array as Float32Array).slice()
    this.normals = (this.geometry.attributes.normal.array as Float32Array).slice()
  }

  /** Bent as it is `k` of the way in (0: standing on the ring's top, 1: all through it), its middle kept where it stood. */
  bend(k: number) {
    const { position, normal } = this.geometry.attributes as Record<string, THREE.BufferAttribute>
    const { places, normals, side } = this
    // (Its foot goes first, the rest drawn out after it.)
    const sunk = k * (side + 6)
    const reach = REACH * Math.min(1, k * 3.5)
    for (let i = 0; i < position.count; i++) {
      const x = places[i * 3]
      const y = places[i * 3 + 1]
      const z = places[i * 3 + 2]
      const high = (y + side / 2) / side
      const down = sunk * (1 + 0.35 * (1 - high) * (1 - k) * 2)
      const over = y + side / 2 - down
      const t = reach > 0 ? THREE.MathUtils.clamp(over / reach, 0, 1) : 1
      const wide = NECK + (1 - NECK) * t * t * (3 - 2 * t)
      const slope = reach > 0 ? ((1 - NECK) * 6 * t * (1 - t)) / reach : 0
      const turn = TWIST * (1 - t) * (1 - t) * Math.min(1, k * 3)
      const c = Math.cos(turn)
      const s = Math.sin(turn)
      position.setXYZ(i, (x * c + z * s) * wide, y - down, (z * c - x * s) * wide)
      const nx = normals[i * 3] / wide
      const nz = normals[i * 3 + 2] / wide
      const ny = normals[i * 3 + 1] - slope * (x * nx + z * nz)
      const n = Math.hypot(nx, ny, nz) || 1
      normal.setXYZ(i, (nx * c + nz * s) / n, ny / n, (nz * c - nx * s) / n)
    }
    position.needsUpdate = normal.needsUpdate = true
  }

  dispose() {
    this.geometry.dispose()
  }
}
