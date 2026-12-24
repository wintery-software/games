// Whoever serves at an open window, head and shoulders, beside it (WeatBust.tsx): the very one who stands in the room,
// taken once in each of a few poses as the window opens (stage.ts, `bust`), and then only laid from one to the next.
// Here are the poses, and when each is held: they breathe, blink, look about, and nod or shake their head as they speak.

import * as T from 'three'

import { Body, figureOf } from './figure'
import { type Builder, idHash } from './model'
import type { Sitter } from './pictures'
import { engineer } from './rooms/allianceModel'
import { soldier } from './rooms/shopsModel'
import { doctor } from './rooms/siteModel'
import { clerk } from './rooms/stationModel'
import { staffGeometry } from './staffModel'
import type { Role } from './tips'

/** `role`: what they are; `id`: whose voice it is, and for the armed staff, which of them. */
export type Server = { role: Role; id: string }

export const BUST_W = 72
export const BUST_H = 96
/** From them to where they are seen from: they look a little past the eye, to the window at their left. */
export const BUST_VIEW = new T.Vector3(-0.42, 0.14, 1).normalize()
/** The middle of what is seen of them, and half its height. */
const [MIDDLE_Y, SEEN_R] = [1.4, 0.42]

/** `turn`: how far the head is turned, in steps to either side; `nod`: how far down; `isIn`: the breath is drawn. */
type Pose = { turn: number; nod: number; isShut: boolean; isIn: boolean }
const POSES: Pose[] = [false, true].flatMap((isIn) => [...[0, -1, 1, -2, 2].map((turn) => ({ turn, nod: 0, isShut: false, isIn })), ...[1, 2].map((nod) => ({ turn: 0, nod, isShut: false, isIn })), { turn: 0, nod: 0, isShut: true, isIn }])
const frameOf = (isIn: boolean, { turn = 0, nod = 0, isShut = false }: Partial<Pose>) => POSES.findIndex((p) => p.isIn === isIn && p.turn === turn && p.nod === nod && p.isShut === isShut)

const MODELS: Record<Exclude<Role, 'guns'>, (chest: Builder, head: Builder, isShut: boolean) => void> = { clerk, soldier, doctor, power: engineer('power'), comms: engineer('comms'), network: engineer('network'), training: engineer('training') }
function shapeOf({ role, id }: Server, isShut: boolean) {
  if (role === 'guns') return staffGeometry(id, isShut)
  const body = new Body(idHash(role))
  MODELS[role](body.bone('chest'), body.bone('head'), isShut)
  return body.geometry()
}
/** Them in every pose, to be taken, and thrown away after. */
export function bustSitters(server: Server, material: T.Material): (Sitter & { mesh: T.SkinnedMesh })[] {
  const [open, shut] = [false, true].map((isShut) => shapeOf(server, isShut))
  return POSES.map(({ turn, nod, isShut, isIn }) => {
    const { mesh, bones } = figureOf(isShut ? shut : open, material)
    // (A pixel's worth.)
    if (isIn) bones.chest.position.y += (2 * SEEN_R) / BUST_H
    bones.head.rotation.set(nod * 0.09, turn * 0.24, 0)
    for (const bone of [bones.foreR, bones.foreL]) bone.rotation.x = -1.1
    mesh.updateMatrixWorld(true)
    return { mesh, middle: new T.Vector3(0, MIDDLE_Y, 0), r: SEEN_R }
  })
}

const BREATH_S = 3.4
const BLINK_S = 0.14
const SYLLABLE_S = 0.13
/** Someone at a window: which of the pictures is theirs at a time (s), and what they do as they are heard. */
export function living(rnd = Math.random) {
  const within = (from: number, to: number) => from + rnd() * (to - from)
  let blinkAt = within(1, 4)
  let look = { from: within(3, 8), till: 0, side: 1 }
  look.till = look.from + 1.2
  let said = { from: 0, till: 0, isNo: false }
  return {
    /** So many syllables from now; `isNo`: they refuse. */
    speak: (now: number, n: number, isNo: boolean) => void (said = { from: now, till: now + Math.max(n, 4) * SYLLABLE_S, isNo }),
    frameAt(now: number) {
      const isIn = now % BREATH_S > BREATH_S * 0.55
      if (now < said.till) {
        const k = Math.floor((now - said.from) / SYLLABLE_S)
        return frameOf(isIn, said.isNo ? { turn: [-1, 0, 1, 0][k % 4] } : { nod: [1, 2, 1, 0][k % 4] })
      }
      if (now > blinkAt + BLINK_S) blinkAt = now + within(2.5, 6)
      if (now > look.till) {
        const from = now + within(6, 14)
        look = { from, till: from + within(0.9, 2.4), side: rnd() < 0.5 ? -1 : 1 }
      }
      // (Turned by half first, there and back.)
      if (now >= look.from) return frameOf(isIn, { turn: look.side * (now < look.from + 0.12 || now > look.till - 0.12 ? 1 : 2) })
      return frameOf(isIn, { isShut: now >= blinkAt })
    },
  }
}
