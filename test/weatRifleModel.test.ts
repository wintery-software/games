import * as T from 'three'
import { describe, expect, test } from 'vitest'

import { gearModel } from '@/weat/gearModel'
import { GUN_MOUNTS } from '@/weat/rifleModel'

const RIFLES = Object.keys(GUN_MOUNTS) as (keyof typeof GUN_MOUNTS)[]
/** What a ray from out there strikes first: on the gun, in its own view. */
const strikes = (mesh: T.Mesh, from: [number, number, number], to: [number, number, number]) => new T.Raycaster(new T.Vector3(...from), new T.Vector3(...to)).intersectObject(mesh)[0]?.point

describe('the finely made rifles', () => {
  test('are light enough for many to be drawn at once, and whole', () => {
    for (const kind of RIFLES) {
      const at = gearModel(kind).attributes.position
      expect(at.count / 3, kind).toBeLessThan(3500)
      expect([...at.array].every(Number.isFinite), kind).toBe(true)
    }
  })
  test('have their parts’ places on them', () => {
    for (const kind of RIFLES) {
      const mesh = new T.Mesh(gearModel(kind))
      const { sight, foregrip, laser, muzzle, magazine } = GUN_MOUNTS[kind]
      // (Between two teeth of the rail it is a little lower.)
      expect(Math.abs(strikes(mesh, [0, sight[1], -1], [0, 0, 1]).z - sight[2]), kind).toBeLessThan(0.009)
      expect(strikes(mesh, [0, foregrip[1], 1], [0, 0, -1]).z, kind).toBeCloseTo(foregrip[2], 3)
      expect(strikes(mesh, [1, laser[1], -0.0045], [-1, 0, 0]).x, kind).toBeLessThanOrEqual(laser[0] + 1e-6)
      mesh.geometry.computeBoundingBox()
      const { max } = mesh.geometry.boundingBox!
      expect(max.y - muzzle[1], kind).toBeGreaterThan(0.03)
      expect(max.y - muzzle[1], kind).toBeLessThan(0.06)
      expect(max.z - magazine[2], kind).toBeGreaterThan(0.1)
    }
  })
})
