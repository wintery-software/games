import { Euler, MeshBasicMaterial, Vector3 } from 'three'
import { describe, expect, test } from 'vitest'

import { BONES, figureOf, type BoneName } from '@/weat/figure'
import { stepOn } from '@/weat/gait'
import { Motion } from '@/weat/motion'
import { personGeometry } from '@/weat/personModel'
import { WALK_V } from '@/weat/walk'
import { robotBody } from '@/weat/robotModel'
import type { Moves } from '@/weat/robotMotion'
import { ROBOT_KINDS, robotOf } from '@/weat/robots'
import { bonesOf, isOwnShape } from '@/weat/robotShapes'

const DT = 1 / 60
/** Someone who goes at `v` (m/s, by the time), told of `events` as their times come: each frame, how each bone is turned, and where the feet are. */
function seen(s: number, v: (t: number) => number, events: [number, (m: Motion) => void][] = [], deadAt = Infinity) {
  const motion = new Motion(null, 3)
  const { mesh, bones } = figureOf(personGeometry('abc'), new MeshBasicMaterial())
  const me = { stride: 0, step: 0 }
  const left = [...events]
  let z = 0
  return Array.from({ length: Math.round(s / DT) }, (_, i) => {
    const t = i * DT
    while (left[0] && t >= left[0][0]) left.shift()![1](motion)
    z += v(t) * DT
    stepOn(me, v(t) * DT, DT)
    motion.step(DT, { facing: 0, vx: 0, vz: v(t), vy: 0, stride: me.stride, step: t < deadAt ? me.step : 0, leap: 0, isAfter: 0.5, deadS: t < deadAt ? null : t - deadAt })
    motion.bend(bones, null)
    mesh.position.z = z
    mesh.updateMatrixWorld(true)
    return { bones: BONES.map((n) => bones[n].quaternion.clone()), feet: [bones.footR, bones.footL].map((b) => b.getWorldPosition(new Vector3())) }
  })
}
/** The most a bone turns from one frame to the next (rad). */
const most = (frames: ReturnType<typeof seen>) => Math.max(...frames.slice(1).flatMap((f, i) => f.bones.map((q, n) => q.angleTo(frames[i].bones[n]))))

describe('a body', () => {
  test('steps with its feet staying where they are put', () => {
    const frames = seen(4, () => WALK_V).slice(120)
    let put = 0
    for (const side of [0, 1])
      frames.slice(1).forEach(({ feet }, i) => {
        const [now, was] = [feet[side], frames[i].feet[side]]
        if (now.y > 0.075 || was.y > 0.075) return
        put++
        expect(Math.abs(now.z - was.z)).toBeLessThan(WALK_V * DT * 0.35)
      })
    expect(put).toBeGreaterThan(40)
  })
  test('goes from one thing it does into the next with no jump, also broken off halfway', () => {
    const swings = [1, 1.2, 1.29, 1.7].map((t): [number, (m: Motion) => void] => [t, (m) => m.swing('across', 1, 0)])
    const frames = seen(4, (t) => (t < 2 ? 0 : WALK_V), [...swings, [1.9, (m) => m.stop()], [2.2, (m) => m.pickUp()], [2.3, (m) => m.strike(0, -1, 1)], [2.4, (m) => m.reload(1)]])
    expect(most(frames)).toBeLessThan(0.75)
  })
  test('sits down, lies down and eats with no jump, and gets up again', () => {
    for (const seatH of [0.46, null]) {
      const k = (t: number) => (t < 1 ? 0 : t < 3 ? Math.min(1, (t - 1) / 0.7) : Math.max(0, 1 - (t - 3) / 0.6))
      const rest = Array.from({ length: 240 }, (_, i): [number, (m: Motion) => void] => [i * DT, (m) => void (m.rest = { seatH, k: k(i * DT) ** 2 * (3 - 2 * k(i * DT)) })])
      const frames = seen(4, () => 0, [...rest, [1.9, (m) => m.use(1, true)] as [number, (m: Motion) => void], [2.5, (m) => m.stopUse()] as [number, (m: Motion) => void]].sort((a, b) => a[0] - b[0]))
      expect(most(frames)).toBeLessThan(0.75)
      for (const f of frames) for (const q of f.bones) expect(Number.isFinite(q.x + q.y + q.z + q.w)).toBe(true)
    }
  })
  test.each([['jab', 0], ['across', 0.15], ['across', 5], ['down', 1.4]] as const)('swings (%s, %s kg) with the arms: the feet stay, and the trunk turns only a little', (how, kg) => {
    const frames = seen(3, () => 0, [[1, (m) => m.swing(how, kg, 0)], [1.8, (m) => m.swing(how, kg, 0.8)]]).slice(50)
    const turned = (n: BoneName) => Math.max(...frames.map((f) => Math.abs(new Euler().setFromQuaternion(f.bones[BONES.indexOf(n)], 'YXZ').y)))
    expect(turned('hips')).toBeLessThan(0.02)
    expect(turned('chest')).toBeLessThan(0.4)
    expect(Math.max(...frames.map((f) => f.bones[BONES.indexOf('armR')].angleTo(frames[0].bones[BONES.indexOf('armR')])))).toBeGreaterThan(1)
    for (const side of [0, 1]) expect(Math.max(...frames.map((f) => f.feet[side].distanceTo(frames[0].feet[side])))).toBeLessThan(0.03)
  })
  test('comes to rest where it stands, and is never quite still', () => {
    const frames = seen(6, (t) => (t < 2 ? WALK_V : 0)).slice(300)
    expect(most(frames)).toBeLessThan(0.01)
    expect(most(frames)).toBeGreaterThan(0)
  })
})

describe.each(ROBOT_KINDS)('a %s', (kind) => {
  /** One of that level that goes at `v` (m/s, by the time) and is dead from `deadAt` on: each frame, where each of its bones is and how it is turned. */
  function goes(level: number, s: number, v: (t: number) => number, events: [number, (m: Moves) => void][] = [], deadAt = Infinity, id = 3) {
    const { mesh, motion, bend } = robotBody(kind, id, level, new MeshBasicMaterial())
    const me = { stride: 0, step: 0 }
    const left = [...events]
    return Array.from({ length: Math.round(s / DT) }, (_, i) => {
      const t = i * DT
      while (left[0] && t >= left[0][0]) left.shift()![1](motion)
      stepOn(me, v(t) * DT, DT)
      motion.step(DT, { facing: t > 0.5 ? 0.8 : 0, vx: 0, vz: v(t), vy: 0, stride: me.stride, step: t < deadAt ? me.step : 0, leap: 0, isAfter: Math.min(1, t), deadS: t < deadAt ? null : t - deadAt })
      bend()
      mesh.updateMatrixWorld(true)
      // (What spins by itself, and the bars of a track, that are each like the next, are not looked at.)
      return mesh.skeleton.bones.flatMap((b, n) => SPINS.test(names[n] ?? '') ? [] : { name: names[n] ?? n, at: b.getWorldPosition(new Vector3()), turn: b.quaternion.clone() })
    })
  }
  const SPINS = /^(rotor|saw|lamp|axle|track)/
  const names = isOwnShape(kind) ? bonesOf(kind) : []
  const LEVELS = [1, 7, 12]
  test.each(LEVELS)('of level %i goes, strikes, is struck, knocked down and falls with no jump', (level) => {
    for (const what of ['strike', 'spray', 'call', 'burst'] as const)
      for (const id of [1, 2, 3, 4]) {
        const frames = goes(level, 8, (t) => (t < 2 ? 1.2 : t > 6 && t < 7 ? robotOf(kind).v : 0), [[2, (m) => m.blow(what, 0.5)], [2.2, (m) => m.strike(0, -1, 1)], [3, (m) => m.knock(1, 0.5, 2, 0.5)], [3.3, (m) => m.knock(-1, 0, 2)], [6.5, (m) => m.blow(what, 0.5)], [6.8, (m) => m.strike(0, 1, 1)]], 7, id)
        frames.slice(1).forEach((f, i) =>
          f.forEach((b, n) => {
            expect(Number.isFinite(b.at.x + b.at.y + b.at.z + b.turn.w)).toBe(true)
            expect(b.turn.angleTo(frames[i][n].turn), `${b.name} at ${i * DT}`).toBeLessThan(0.75)
            expect(b.at.distanceTo(frames[i][n].at), `${b.name} at ${i * DT}`).toBeLessThan(0.45)
          }),
        )
      }
  })
  test('is made of few faces, however it looks', () => {
    for (const level of LEVELS) for (const id of [0, 1]) expect(robotBody(kind, id, level, new MeshBasicMaterial()).mesh.geometry.attributes.position.count / 3).toBeLessThanOrEqual(900)
  })
})
