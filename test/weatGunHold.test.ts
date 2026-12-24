import { Group, MeshBasicMaterial, Vector3 } from 'three'
import { describe, expect, test } from 'vitest'

import { figureOf, FOREARM_L } from '@/weat/figure'
import { stepOn } from '@/weat/gait'
import { gearModel } from '@/weat/gearModel'
import { barrelIn, holdUp, muzzleOutOf } from '@/weat/gunHold'
import { GUNS, type GunKind } from '@/weat/guns'
import { holdOf, Motion } from '@/weat/motion'
import { personGeometry } from '@/weat/personModel'
import { muzzleAt, riseTo, RISE_MOST } from '@/weat/shot'
import { WALK } from '@/weat/walk'

const DT = 1 / 60
const KINDS = Object.keys(GUNS) as GunKind[]
const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
/** Someone with that gun in hand, who faces 0. */
function holder(kind: GunKind) {
  const motion = new Motion(null, 3)
  const g = new Group()
  const { mesh, bones } = figureOf(personGeometry('abc'), new MeshBasicMaterial())
  const grip = new Group()
  g.add(mesh)
  bones.foreR.add(grip)
  motion.holds(holdOf(kind))
  const model = gearModel(kind, true)
  model.computeBoundingBox()
  const end = model.boundingBox!.max.y
  const s = { stride: 0, step: 0 }
  const step = (v = 0, o: { vy?: number; leap?: number; facing?: number } = {}) => {
    stepOn(s, v * DT, DT)
    motion.step(DT, { facing: 0, vx: 0, vz: v, vy: 0, leap: 0, stride: s.stride, step: s.step, ...o })
    motion.bend(bones, grip)
    holdUp(bones, grip, kind, motion.held)
    g.rotation.y = motion.yaw
    g.updateMatrixWorld(true)
    return barrelIn(grip, kind, end)
  }
  /** How far the hand is from the gun's grip (m), the right one's palm. */
  const offHand = () => bones.foreR.localToWorld(new Vector3(0, -FOREARM_L, 0)).distanceTo(grip.getWorldPosition(new Vector3()))
  return { motion, step, end, offHand }
}

describe('a gun held up', () => {
  test.each(KINDS)('%s: its muzzle and its barrel are on the way of its shot, wherever it is aimed', (kind) => {
    const { motion, step, end, offHand } = holder(kind)
    for (const [way, rise] of [[0, 0], [1.1, 0], [-1.1, 0.2], [0.3, -RISE_MOST]]) {
      motion.aim({ way, rise })
      let barrel = step()
      for (let i = 0; i < 60; i++) barrel = step()
      const at = muzzleAt({ x: 0, y: 0, z: 0 }, way, rise, muzzleOutOf(end))
      expect(Math.hypot(barrel.x - at.x, barrel.y - at.y, barrel.z - at.z), `${way} ${rise}`).toBeLessThan(0.002)
      expect(Math.abs(turned(barrel.way - way))).toBeLessThan(0.002)
      expect(Math.abs(barrel.rise - rise)).toBeLessThan(0.002)
      // (And in the hand.)
      expect(offHand()).toBeLessThan(0.06)
    }
  })
  test('goes off the way it points: shaken by their steps, more running than walking, in the air, and by its kick', () => {
    const shaken = (v: number, of: 'side' | 'up' = 'side') => {
      const { motion, step } = holder('ak47')
      motion.aim({ way: 0.4, rise: 0 })
      let most = 0
      for (let i = 0; i < 240; i++) {
        const barrel = step(v)
        if (i < 60) continue
        // (What is told of it is what is drawn: a shot is fired by the one, the line is drawn by the other.)
        expect(Math.abs(turned(barrel.way - 0.4 - motion.shake.side))).toBeLessThan(0.002)
        expect(Math.abs(Math.atan(barrel.rise) - motion.shake.up)).toBeLessThan(0.002)
        most = Math.max(most, Math.abs(motion.shake[of]))
      }
      return most
    }
    expect(shaken(0)).toBeLessThan(0.001)
    expect(shaken(WALK.v)).toBeGreaterThan(0.015)
    expect(shaken(WALK.v * WALK.runTimes)).toBeGreaterThan(shaken(WALK.v) * 1.8)
    expect(shaken(WALK.v * WALK.runTimes, 'up')).toBeGreaterThan(0.03)
    const { motion, step } = holder('ak47')
    motion.aim({ way: 0, rise: 0 })
    for (let i = 0; i < 60; i++) step()
    expect(step(0, { leap: 1, vy: 4 }).rise).toBeGreaterThan(0.03)
    for (let i = 0; i < 60; i++) step()
    motion.shoot(0.6, 1, { way: 0, rise: 0 })
    let up = 0
    for (let i = 0; i < 30; i++) up = Math.max(up, step().rise)
    expect(up).toBeGreaterThan(0.015)
    for (let i = 0; i < 90; i++) step()
    expect(Math.abs(step().rise)).toBeLessThan(0.002)
  })
  test('is up at once as it is fired, whichever way they faced, and down again after it', () => {
    const { motion, step } = holder('pistol')
    for (let i = 0; i < 30; i++) step()
    expect(step().rise).toBeLessThan(-0.2)
    motion.shoot(0.5, 1, { way: 2.8, rise: 0 })
    expect(Math.abs(turned(step(0, { facing: 2.8 }).way - 2.8))).toBeLessThan(0.05)
    for (let i = 0; i < 120; i++) step(0, { facing: 2.8 })
    expect(step(0, { facing: 2.8 }).rise).toBeLessThan(-0.2)
  })
  test('is down while it is filled, and comes back to what it is aimed at', () => {
    const { motion, step } = holder('ar15')
    motion.aim({ way: 0, rise: 0 })
    for (let i = 0; i < 60; i++) step()
    motion.reload(1)
    let low = 0
    for (let i = 0; i < 40; i++) low = Math.max(low, Math.abs(step().rise))
    expect(low).toBeGreaterThan(0.1)
    for (let i = 0; i < 90; i++) step()
    expect(Math.abs(step().rise)).toBeLessThan(0.002)
  })
  test('is raised to whom it is aimed at, no farther than a shot goes', () => {
    expect(riseTo({ x: 0, y: 0, z: 0 }, { x: 0, y: 2.2, z: 10 })).toBeCloseTo(0.1)
    expect(riseTo({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 })).toBe(-RISE_MOST)
  })
})
