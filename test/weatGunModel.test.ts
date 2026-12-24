import * as T from 'three'
import { describe, expect, test } from 'vitest'

import { gearModel } from '@/weat/gearModel'
import { SIMPLE_GUNS } from '@/weat/gunModel'
import { GUN_MOUNTS } from '@/weat/gunMounts'
import { type GunKind, GUNS } from '@/weat/guns'

const KINDS = Object.keys(SIMPLE_GUNS) as GunKind[]
/** What a ray from out there strikes first: on the gun, in its own view. */
const strikes = (mesh: T.Mesh, from: [number, number, number], to: [number, number, number]) => new T.Raycaster(new T.Vector3(...from), new T.Vector3(...to)).intersectObject(mesh)[0]?.point
const boxOf = (g: T.BufferGeometry) => (g.computeBoundingBox(), g.boundingBox!)

describe('the guns’ models', () => {
  test('are light enough in full to be in many hands, and simply made to be in a shop full of them', () => {
    for (const kind of KINDS) {
      for (const [isSimple, most] of [[false, 3500], [true, GUNS[kind].isLong ? 600 : 300]] as const) {
        const at = gearModel(kind, isSimple).attributes.position
        expect(at.count / 3, kind).toBeLessThan(most)
        expect([...at.array].every(Number.isFinite), kind).toBe(true)
      }
    }
  })
  test('are as large simply made as in full', () => {
    for (const kind of KINDS) {
      const [full, simple] = [false, true].map((isSimple) => boxOf(gearModel(kind, isSimple)))
      for (const [end, axis] of [['min', 'y'], ['max', 'y'], ['min', 'z'], ['max', 'z']] as const) expect(Math.abs(full[end][axis] - simple[end][axis]), `${kind} ${end} ${axis}`).toBeLessThan(0.02)
    }
  })
  test('have their parts’ places on them', () => {
    for (const kind of KINDS) {
      const mesh = new T.Mesh(gearModel(kind))
      const { sight, foregrip, laser, muzzle, magazine } = GUN_MOUNTS[kind]
      const { max } = boxOf(mesh.geometry)
      // (Between two teeth of a rail it is a little lower.)
      expect(Math.abs(strikes(mesh, [0, sight[1], -1], [0, 0, 1]).z - sight[2]), `${kind} sight`).toBeLessThan(0.009)
      if (foregrip) expect(Math.abs(strikes(mesh, [0, foregrip[1], 1], [0, 0, -1]).z - foregrip[2]), `${kind} foregrip`).toBeLessThan(0.006)
      if (laser) expect(Math.abs(laser[0] ? strikes(mesh, [1, laser[1], laser[2] + 0.0005], [-1, 0, 0]).x - laser[0] : strikes(mesh, [0, laser[1], 1], [0, 0, -1]).z - laser[2]), `${kind} laser`).toBeLessThan(0.007)
      // (What is on the barrel's end now is taken off for another.)
      expect(max.y - muzzle[1], `${kind} muzzle`).toBeGreaterThan(-0.001)
      expect(max.y - muzzle[1], `${kind} muzzle`).toBeLessThan(0.1)
      if (magazine) expect(max.z - magazine[2], `${kind} magazine`).toBeGreaterThan(0)
    }
  })
})
