import { expect, test } from 'vitest'
import { ROOMS } from '@/weat/rooms/all'
import { exitOn, viewOfRoom } from '@/weat/roomMap'
import { originOf } from '@/weat/rooms'

const RADIUS = 77
const SLOT = 3
const o = originOf(SLOT)

test("on the small map of any room the player is always in sight, and all of a small room is", () => {
  for (const [id, plan] of Object.entries(ROOMS)) {
    const corners = [0, plan.w].flatMap((x) => [0, plan.d].map((z) => ({ x: o.x + x, z: o.z + z })))
    for (const at of [...corners, { x: o.x + plan.w / 2, z: o.z + plan.d / 2 }, { x: o.x + plan.w * 0.8, z: o.z + 1 }]) {
      const view = viewOfRoom(plan, SLOT, at, RADIUS)
      const far = (p: { x: number; z: number }) => Math.hypot(p.x - view.x, p.z - view.z) * view.scale
      expect(far(at), id).toBeLessThan(RADIUS * 0.9)
      if (Math.hypot(plan.w, plan.d) < 20) for (const c of corners) expect(far(c), id).toBeLessThan(RADIUS * 0.9)
    }
  }
})

test('zoomed, the player stays in sight in every room, and its map never jumps', () => {
  for (const [id, plan] of Object.entries(ROOMS))
    for (const at of [{ x: o.x, z: o.z }, { x: o.x + plan.w * 0.8, z: o.z + 1 }]) {
      const viewAt = (zoom: number) => viewOfRoom(plan, SLOT, at, RADIUS, zoom)
      let was = viewAt(-1)
      for (let i = -199; i <= 200; i++) {
        const view = viewAt(i / 200)
        expect(Math.hypot(at.x - view.x, at.z - view.z) * view.scale, id).toBeLessThan(RADIUS * 0.9)
        expect(Math.hypot(was.x - view.x, was.z - view.z) * view.scale, id).toBeLessThan(6)
        expect(view.scale).toBeGreaterThan(was.scale)
        was = view
      }
      expect(viewAt(1).scale / viewAt(-1).scale).toBeCloseTo(4)
    }
})

test('the way out is told outside of the room, before its door', () => {
  for (const [id, plan] of Object.entries(ROOMS)) {
    const { x, z } = exitOn(plan, SLOT)
    const [dx, dz] = [x - o.x, z - o.z]
    expect(dx < 0 || dz < 0 || dx > plan.w || dz > plan.d, id).toBe(true)
    const { side, at, w } = plan.door
    expect(side === 'north' || side === 'south' ? dx : dz, id).toBeCloseTo(at + w / 2)
  }
})
