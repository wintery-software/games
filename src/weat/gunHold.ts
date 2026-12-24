// A gun held up at what it is aimed at. It lies on the way of its shot: its barrel goes from the middle of whoever holds
// it, as high as shot.ts has it, straight at where the shot goes; the arms come to it, not it to the arms. So wherever it
// points, its muzzle is where the shot, the line that shows it (aimLine.ts) and the bullet's light begin.

import * as T from 'three'

import { FOREARM_L, UPPER_ARM_L, type Bones } from './figure'
import { type GunKind, GUNS } from './guns'
import { GUN_MOUNTS } from './gunMounts'
import type { Held } from './motion'
import { MUZZLE_H } from './shot'

/** How far before their middle the hand is that holds it by its grip (m); and the other, on a long one, so far on along it, and so far under its barrel. A pistol is in both. */
const GRIP_OUT = 0.5
const FORE = { long: 0.2, short: -0.01 } as const
const UNDER = { long: 0.045, short: 0.05 } as const
/** Where the palm is on the forearm. */
export const PALM = new T.Vector3(0, -FOREARM_L, 0.02)
/** An arm is never quite straight. */
const ARM_L = (UPPER_ARM_L + FOREARM_L) * 0.995
/** The way each elbow points. */
const ELBOW = { R: new T.Vector3(-0.55, -1, 0), L: new T.Vector3(0.45, -1, 0) }

/** How far before their middle its muzzle is, along the barrel; `end`: how far the gun goes on from its grip. */
export const muzzleOutOf = (end: number) => GRIP_OUT + end

const [chest, bone, fore, gun, back] = [new T.Matrix4(), new T.Matrix4(), new T.Matrix4(), new T.Matrix4(), new T.Matrix4()]
const [x, y, z, at, shoulder, way, elbow, one] = Array.from({ length: 8 }, () => new T.Vector3())
const [turned, chestTurned] = [new T.Quaternion(), new T.Quaternion()]
const ONE = new T.Vector3(1, 1, 1)

/** An arm bent so that its palm is at a place of the body's, `k` of the way there from how it is. */
function reach(b: Bones, side: 'R' | 'L', to: T.Vector3, turn: number, k: number) {
  const [arm, lower] = [b[`arm${side}`], b[`fore${side}`]]
  way.copy(to).sub(shoulder.copy(arm.position).applyMatrix4(chest))
  const far = Math.min(way.length(), ARM_L)
  way.normalize()
  // (The upper arm, off the straight way to the palm toward the elbow's side.)
  const cos = (UPPER_ARM_L ** 2 + far ** 2 - FOREARM_L ** 2) / (2 * UPPER_ARM_L * far)
  elbow.copy(ELBOW[side]).applyAxisAngle(T.Object3D.DEFAULT_UP, turn).addScaledVector(way, -elbow.dot(way)).normalize()
  y.copy(way).multiplyScalar(cos).addScaledVector(elbow, Math.sqrt(Math.max(0, 1 - cos * cos)))
  // (The forearm goes on from it to the front of the arm's own.)
  z.copy(way).addScaledVector(y, -way.dot(y)).normalize()
  y.negate()
  x.crossVectors(y, z)
  turned.setFromRotationMatrix(bone.makeBasis(x, y, z)).premultiply(chestTurned)
  arm.quaternion.slerp(turned, k)
  const bend = Math.PI - Math.acos(Math.max(-1, Math.min(1, (UPPER_ARM_L ** 2 + FOREARM_L ** 2 - far ** 2) / (2 * UPPER_ARM_L * FOREARM_L))))
  lower.rotation.x += (-bend - lower.rotation.x) * k
}

/** What is in the hand put where it is held: over how the bones are bent, as far as it is held up. */
export function holdUp(b: Bones, grip: T.Object3D, kind: GunKind | null, held: Held) {
  grip.position.copy(PALM)
  grip.rotation.set(grip.rotation.x, 0, 0)
  const { k } = held
  if (!kind || k <= 0) return
  // The gun, in the body's own place: its barrel (y) along the way, its sights (−z) up.
  const flat = Math.cos(held.pitch)
  y.set(Math.sin(held.turn) * flat, Math.sin(held.pitch), Math.cos(held.turn) * flat)
  x.set(Math.cos(held.turn), 0, -Math.sin(held.turn))
  z.crossVectors(x, y)
  const [size, over] = [GUNS[kind].isLong ? 'long' : 'short', GUN_MOUNTS[kind].muzzle[2]] as const
  at.set(0, MUZZLE_H, 0).addScaledVector(y, GRIP_OUT - held.back).addScaledVector(z, -over)
  gun.makeBasis(x, y, z).setPosition(at)

  b.hips.updateMatrix()
  b.chest.updateMatrix()
  chest.multiplyMatrices(b.hips.matrix, b.chest.matrix)
  chestTurned.setFromRotationMatrix(chest).invert()
  reach(b, 'R', at, held.turn, k)
  b.armR.updateMatrix()
  b.foreR.updateMatrix()
  back.multiplyMatrices(chest, fore.multiplyMatrices(b.armR.matrix, b.foreR.matrix)).invert().multiply(gun)
  back.decompose(way, turned, one)
  grip.position.lerp(way, k)
  grip.quaternion.slerp(turned, k)
  if (held.kLeft <= 0) return
  // (The other hand to the gun, wherever that is by now.)
  grip.updateMatrix()
  gun.multiplyMatrices(chest, fore).multiply(bone.compose(grip.position, grip.quaternion, ONE))
  reach(b, 'L', at.set(0, FORE[size], over + UNDER[size]).applyMatrix4(gun), held.turn, held.kLeft)
}

/** Where its muzzle is in the world, and which way its barrel points: `way` over the ground (rad), and up by `rise` for each metre. */
export type Barrel = { x: number; y: number; z: number; way: number; rise: number }
/** The same of what is really drawn in someone's hand, however they hold it; `end`: how far the gun goes on from its grip. */
export function barrelIn(grip: T.Object3D, kind: GunKind, end: number): Barrel {
  grip.updateWorldMatrix(true, false)
  at.set(0, end, GUN_MOUNTS[kind].muzzle[2]).applyMatrix4(grip.matrixWorld)
  y.set(0, 1, 0).transformDirection(grip.matrixWorld)
  return { x: at.x, y: at.y, z: at.z, way: Math.atan2(y.x, y.z), rise: y.y / Math.max(0.05, Math.hypot(y.x, y.z)) }
}
