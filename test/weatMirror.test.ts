import * as T from 'three'
import { describe, expect, it } from 'vitest'

import { Mirror, type MirrorPlan, type View } from '@/weat/mirror'

const PLAN: MirrorPlan = { x: 8, y: 1.1, z: 6.4, faces: 'south', w: 1.9, h: 0.95, lean: 0.21, by: { x: 5.9, z: 6.1, w: 4.1, d: 3 } }
/** As the stage's own camera (stage.ts), turned so far round from south. */
function viewFrom(way: number): View {
  const up = Math.PI / 6
  const toCamera = new T.Vector3(Math.sin(way) * Math.cos(up), Math.sin(up), Math.cos(way) * Math.cos(up))
  const right = new T.Vector3(Math.cos(way), 0, -Math.sin(way))
  return { eye: new T.Vector3(8, 1, 7).addScaledVector(toCamera, 180), right, up: new T.Vector3().crossVectors(toCamera, right), toCamera, w: 200 / 25, h: 120 / 25, unit: 25 }
}
const here = { x: 7.5, z: 7.4 }
type Inner = { camera: T.OrthographicCamera; target: T.WebGLRenderTarget; glass: T.Mesh<T.BufferGeometry, T.ShaderMaterial>; normal: T.Vector3 }

describe('a mirror', () => {
  it('shows a thing in the very pixel its image is in', () => {
    for (const way of [0.55, 0, -0.6]) {
      const mirror = new Mirror(PLAN, new T.MeshBasicMaterial())
      const view = viewFrom(way)
      expect(mirror.turn(1, view, here)).toBe(true)
      const { camera, target, glass, normal } = mirror as unknown as Inner
      const foot = new T.Vector3(PLAN.x, PLAN.y, PLAN.z)
      for (const p of [new T.Vector3(7.5, 1.6, 7.4), new T.Vector3(8, 1, 8.5), new T.Vector3(6.4, 0.2, 7)]) {
        const before = p.clone().sub(foot).dot(normal)
        const image = p.clone().addScaledVector(normal, -2 * before).sub(view.eye)
        const [u, v] = [(image.dot(view.right) + view.w) * view.unit, (image.dot(view.up) + view.h) * view.unit]
        const q = p.clone().applyMatrix4(camera.matrixWorldInverse).applyMatrix4(camera.projectionMatrix)
        const corner = glass.material.uniforms.corner.value
        expect((q.x * 0.5 + 0.5) * target.viewport.z).toBeCloseTo(corner.x + 1 - u, 3)
        expect((q.y * 0.5 + 0.5) * target.viewport.w).toBeCloseTo(v - corner.y, 3)
        // (How deep it is: how far before the glass.)
        expect((q.z * 0.5 + 0.5) * 24).toBeCloseTo(before - 0.004, 3)
      }
    }
  })
  it('is there only for who is by it, seen from its own side', () => {
    const mirror = new Mirror(PLAN, new T.MeshBasicMaterial())
    expect(mirror.turn(1, viewFrom(0.55), { x: 7.5, z: 4 })).toBe(false)
    expect(mirror.group.visible).toBe(false)
    expect(mirror.turn(1, viewFrom(Math.PI), here)).toBe(false)
    expect(mirror.turn(1, viewFrom(0.55), null)).toBe(false)
    expect(mirror.turn(1, viewFrom(0.55), here)).toBe(true)
  })
  it('shows who stands at the basin, from their hands to over their head, as the world is first seen', () => {
    const mirror = new Mirror(PLAN, new T.MeshBasicMaterial())
    mirror.turn(1, viewFrom(0.556), here)
    const { camera, normal } = mirror as unknown as Inner
    // From each point of the body, along the line of sight, to the glass.
    const sight = mirror.toCamera.clone()
    for (const y of [0.95, 1.4, 1.72]) {
      const p = new T.Vector3(here.x, y, here.z)
      const far = p.clone().sub(new T.Vector3(PLAN.x, PLAN.y, PLAN.z)).dot(normal)
      const on = p.addScaledVector(sight, -far / sight.dot(normal))
      expect(Math.abs(on.x - PLAN.x)).toBeLessThan(PLAN.w / 2 - 0.2)
      expect(on.y).toBeGreaterThan(PLAN.y)
      expect(on.y).toBeLessThan(PLAN.y + PLAN.h * Math.cos(PLAN.lean))
    }
    expect(camera.matrixWorld.determinant()).toBeCloseTo(1)
  })
})
