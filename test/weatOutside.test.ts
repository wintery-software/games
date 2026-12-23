import * as T from 'three'
import { describe, expect, it } from 'vitest'

import { Outside } from '@/weat/outside'
import { buildRoom, WALL_WAYS } from '@/weat/roomModel'
import { FLOOR_Y, originOf } from '@/weat/rooms'
import { HOME } from '@/weat/rooms/home'
import { dayAt, sunAt } from '@/weat/sun'

const { walls } = buildRoom(HOME, 0)
const panes = Object.values(walls).flatMap((b) => b.panes)
const FAIR = { cloud: 0, rain: 0, snow: 0, fog: 0, storm: 0, wind: new T.Vector2() }
/** The light by a pane, at a time (UTC), in some weather. */
const lightAt = (ms: number, now = FAIR, pane = panes[0]) => {
  const outside = new Outside()
  outside.turn(0, dayAt(ms), sunAt(ms), now)
  const l = new T.SpotLight()
  outside.lightBy(l, pane, 1)
  return l
}
const NOON = Date.UTC(2026, 11, 22, 20)
const NIGHT = Date.UTC(2026, 11, 23, 8)

describe('the windows at home', () => {
  it('are on the walls, and face into the room', () => {
    expect(panes).toHaveLength(5)
    const o = originOf(0)
    for (const [side, b] of Object.entries(walls)) for (const p of b.panes) {
      const [x, z] = WALL_WAYS[side as keyof typeof WALL_WAYS]
      expect(p.out[0]).toBeCloseTo(x)
      expect(p.out[1]).toBeCloseTo(z)
      expect(p.x + p.out[0] - o.x).toBeGreaterThan(0)
      expect(p.x + p.out[0] - o.x).toBeLessThan(HOME.w)
      expect(p.z + p.out[1] - o.z).toBeGreaterThan(0)
      expect(p.z + p.out[1] - o.z).toBeLessThan(HOME.d)
      expect(p.y).toBeGreaterThan(FLOOR_Y)
    }
  })
  it('are seen from inside', () => {
    for (const p of panes) {
      const mesh = new Outside().mesh([p])
      const from = new T.Vector3(p.x + p.out[0], p.y + 0.1, p.z + p.out[1])
      expect(new T.Raycaster(from, new T.Vector3(-p.out[0], 0, -p.out[1])).intersectObject(mesh)).toHaveLength(1)
      from.set(p.x - p.out[0], p.y + 0.1, p.z - p.out[1])
      expect(new T.Raycaster(from, new T.Vector3(p.out[0], 0, p.out[1])).intersectObject(mesh)).toHaveLength(0)
    }
  })
  it('let in much light at noon, less in the rain, and hardly any by night', () => {
    const noon = lightAt(NOON).intensity
    const rain = lightAt(NOON, { ...FAIR, cloud: 0.9, rain: 0.7 }).intensity
    const night = lightAt(NIGHT).intensity
    expect(rain).toBeLessThan(noon * 0.8)
    expect(night).toBeLessThan(rain * 0.2)
    expect(night).toBeGreaterThan(0)
  })
  it('let the sun in on its own side of the house alone, and no light but into the room', () => {
    const { height, azimuth } = sunAt(NOON)
    expect(height).toBeGreaterThan(20)
    expect(azimuth).toBeGreaterThan(0)
    const each = Object.values(walls).flatMap((b) => b.panes.map((p) => lightAt(NOON, FAIR, p).intensity / (p.w * p.h * p.open)))
    expect(Math.max(...each)).toBeGreaterThan(Math.min(...each) * 1.5)
    for (const p of panes) for (const ms of [NOON, NIGHT]) {
      const l = lightAt(ms, FAIR, p)
      const way = l.target.position.clone().sub(l.position)
      expect(way.x * p.out[0] + way.z * p.out[1]).toBeGreaterThan(0)
      expect(way.y).toBeLessThan(0)
    }
  })
})
