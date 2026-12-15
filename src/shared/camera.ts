// The 3D games' camera: how much of the table it frames, and its lean with the device's.

import * as THREE from 'three'

/**
 * Where points fall in the camera's picture, from -1 to 1 each way: the leftmost and rightmost (x1, x2), the lowest
 * and highest (y1, y2). The camera's matrices are brought up to date first.
 */
export function extentOf(cam: THREE.PerspectiveCamera, pts: readonly THREE.Vector3[]) {
  cam.updateProjectionMatrix()
  cam.updateMatrixWorld()
  let [x1, x2, y1, y2] = [Infinity, -Infinity, Infinity, -Infinity]
  const q = new THREE.Vector3()
  for (const p of pts) {
    q.copy(p).project(cam)
    x1 = Math.min(x1, q.x)
    x2 = Math.max(x2, q.x)
    y1 = Math.min(y1, q.y)
    y2 = Math.max(y2, q.y)
  }
  return { x1, x2, y1, y2 }
}

/** The nearest distance from `near` to `far` at which `fits` holds (as it does from some distance on), to a hair. */
export function nearestFitting(fits: (distance: number) => boolean, near = 300, far = 12000) {
  for (let i = 0; i < 40; i++) {
    const mid = (near + far) / 2
    if (fits(mid)) far = mid
    else near = mid
  }
  return far
}

/**
 * The camera moved with the device's lean (`lean`, from the motion sensor: see tilt.ts), `by` mm a full lean, to the
 * side that rose, still looking at `target`: the table seen a little from that side, as through a window.
 */
export function leanCamera(cam: THREE.PerspectiveCamera, target: THREE.Vector3, lean: { x: number; y: number }, by: number) {
  if (!lean.x && !lean.y) return
  const right = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 0)
  const above = new THREE.Vector3().setFromMatrixColumn(cam.matrixWorld, 1)
  cam.position.addScaledVector(right, -lean.x * by).addScaledVector(above, lean.y * by)
  cam.lookAt(target)
  cam.updateMatrixWorld()
}
