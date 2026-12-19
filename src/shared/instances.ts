import type * as THREE from 'three'

/** Puts `m` as the `i`-th matrix of `mesh`, and has the matrices sent to the graphics card again only if it is not the one there. */
export function placeAt(mesh: THREE.InstancedMesh, i: number, m: THREE.Matrix4) {
  const at = mesh.instanceMatrix
  const a = at.array
  const e = m.elements
  for (let k = 0, o = i * 16; k < 16; k++, o++) {
    if (a[o] === Math.fround(e[k])) continue
    m.toArray(a, i * 16)
    at.needsUpdate = true
    return
  }
}
