// How far a blow goes: one rule for every weapon, held to what is seen, its model and its swing.

import * as T from 'three'
import { expect, test } from 'vitest'

import { figureOf, FOREARM_L } from '@/weat/figure'
import { FISTS, GEAR, GEAR_KINDS, gearOf, reachOf, type GearKind, type Weapon } from '@/weat/gear'
import { gearModel } from '@/weat/gearModel'
import { holdOf, Motion, swingingOf, type Going } from '@/weat/motion'
import { personGeometry } from '@/weat/personModel'

const DT = 1 / 120
const STANDS: Going = { facing: 0, vx: 0, vz: 0, vy: 0, stride: 0, step: 0, leap: 0, isAfter: 0, deadS: null }
const WEAPONS = GEAR_KINDS.filter((k) => gearOf(k).is === 'weapon')

/** How far from the middle of the body a weapon is seen to come as it is swung, one way and back (m): of what is swept, before them and at a body's height. */
function seenReach(kind: GearKind) {
  const w = gearOf(kind) as Weapon
  const material = new T.MeshBasicMaterial()
  const { mesh, bones } = figureOf(personGeometry('a'), material)
  const [body, grip] = [new T.Group().add(mesh), new T.Group()]
  grip.position.set(0, -FOREARM_L, 0.02)
  bones.foreR.add(grip)
  const at = gearModel(kind).attributes.position
  const motion = new Motion(null, 5)
  motion.holds(holdOf(kind))
  for (let i = 0; i < 120; i++) motion.step(DT, STANDS)
  let most = 0
  const v = new T.Vector3()
  for (let n = 0; n < 2; n++) {
    motion.swing(swingingOf(kind), w.kg, 0, w.hands === 2)
    for (let i = 0; i < 90; i++) {
      motion.step(DT, STANDS)
      motion.bend(bones, grip)
      body.rotation.y = motion.yaw
      body.updateMatrixWorld(true)
      for (let k = 0; k < at.count; k++) {
        v.fromBufferAttribute(at, k).applyMatrix4(grip.matrixWorld)
        if (v.y > 0.2 && v.y < 1.7 && Math.abs(Math.atan2(v.x, v.z)) < (w.arcDeg / 2) * (Math.PI / 180)) most = Math.max(most, Math.hypot(v.x, v.z))
      }
    }
  }
  return most
}

test.each(WEAPONS)('a %s goes as far as its model is long', (kind) => {
  const { reach, hands } = gearOf(kind) as Weapon
  const model = gearModel(kind)
  model.computeBoundingBox()
  expect(Math.abs(reach - reachOf(hands, model.boundingBox!.max.y))).toBeLessThan(0.051)
})

test.each(WEAPONS)('whoever a %s is seen to touch is struck, and no one far past it', (kind) => {
  const past = (gearOf(kind) as Weapon).reach - seenReach(kind)
  expect(past).toBeGreaterThan(0)
  expect(past).toBeLessThan(0.4)
})

test('the longer goes the farther, and fists the least', () => {
  const by = (...kinds: GearKind[]) => kinds.map((k) => (gearOf(k) as Weapon).reach)
  const all = by('knife', 'baton', 'machete', 'bat', 'katana', 'shovel')
  expect(all).toEqual(all.toSorted((a, b) => a - b))
  expect(GEAR.shovel.reach).toBe(Math.max(...by(...WEAPONS)))
  expect(FISTS.reach).toBeLessThan(Math.min(...by(...WEAPONS)))
})
