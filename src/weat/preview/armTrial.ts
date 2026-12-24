// A weapon tried on the lane, a gun or one that is swung: in the hands of one who stands at its beginning, against a board
// or robots of a kind, so far off; and what its shots or blows have done.

import { gearIn, gunAt, type GearKind, newStack } from '../gear'
import { type GunEdits, setGunEdits } from '../gunEdits'
import type { Robot } from '../horde'
import { cellOf } from '../kinds'
import type { News } from '../net'
import { type NumberEdits, setNumbers } from '../numbers'
import { MUZZLE_H } from '../shot'
import type { Armed } from '../weaponAffixes'
import type { RobotKind } from '../robots'
import { GROUND_Y, LANE } from './ground'
import { type Fit, heldStack } from './held'
import { ALONG, LocalWorld } from './local'

/** `fit`: the same one as long as nothing on it changes. `many`: one behind another. `isComing`: they come for whoever fires; else they stand. */
export type Trial = { kind: GearKind; fit: Fit; target: 'board' | RobotKind; far: number; many: number; isComing: boolean }
/** Where a shot went through the plane of the board: to the right of its middle, as who fires sees it, and over the ground (m). */
export type Hole = readonly [across: number, high: number]
export type Tally = { fired: number; hit: number; damage: number; killed: number; /** Rounds, and seconds from the first of them, for the last kill. */ last: { rounds: number; s: number } | null; holes: readonly Hole[] }
export const NO_TALLY: Tally = { fired: 0, hit: 0, damage: 0, killed: 0, last: null, holes: [] }

/** The board, wide enough to show how far shots stray (m). */
export const BOARD = { w: 5, h: 3 }
const BOARD_CELL = cellOf('wood')
/** One behind another so far (m). */
export const APART = 1.2
/** Another is there so long after one has died (s); one thrown back is where it was, so fast (m/s). */
const AGAIN_S = 1.6
const BACK_V = 2.5
const HOLES_MOST = 120
const ROUNDS_N = 90

const NOT_BEGUN = { rounds: 0, from: 0 }

type Place = { x: number; robot: Robot | null; againAt: number }

export class ArmTrial {
  readonly local: LocalWorld
  trial: Trial | null = null
  private places: Place[] = []
  private boardX: number | null = null
  private tally: Tally = NO_TALLY
  /** What the shot about to be told of has done; and of the kill to come, its rounds, and when the first was fired. */
  private done = { struck: 0, killed: 0 }
  private toward = NOT_BEGUN
  /** So many stand there as the next shot is fired. */
  private standing = 0

  constructor(private onTally: (t: Tally) => void, rnd?: () => number) {
    this.local = new LocalWorld(rnd)
    this.local.before = this.before
    this.local.heard = this.heard
  }

  /** What is tried from now on; anything but the weapon and what is on it changed, all anew. */
  set(trial: Trial) {
    const { world, me } = this.local
    const was = this.trial
    this.trial = trial
    if (was?.kind !== trial.kind || was.fit !== trial.fit) {
      me.pack[0] = heldStack(trial.kind, trial.fit)
      Object.assign(me, { hand: 0, reload: null, isOwnNew: true })
    }
    if (was && was.target === trial.target && was.far === trial.far && was.many === trial.many && was.isComing === trial.isComing) return this.clear()
    const front = LANE.x + trial.far
    const board = (x: number, cell: number) => {
      for (let dz = -(BOARD.w >> 1); dz <= BOARD.w >> 1; dz++) for (let y = 0; y < BOARD.h; y++) world.setCell(x, GROUND_Y + y, Math.floor(LANE.z) + dz, cell)
    }
    if (this.boardX !== null) board(this.boardX, 0)
    this.boardX = trial.target === 'board' ? front : null
    if (this.boardX !== null) board(this.boardX, BOARD_CELL)
    world.horde.clearIf(() => true)
    this.places = trial.target === 'board' ? [] : Array.from({ length: trial.many }, (_, i) => ({ x: front + i * APART, robot: null, againAt: 0 }))
    this.clear()
  }
  /** The guns' numbers from now on. */
  setGuns(edits: GunEdits) {
    // (The page may go by others, though this world was never told of any.)
    setGunEdits(edits)
    this.local.world.setGuns(edits)
    // (What it holds may be less now.)
    const { me } = this.local
    const gun = gunAt(me.pack, 0)
    if (gun) (me.pack[0]!.loaded = gun.holds), (me.isOwnNew = true)
    this.clear()
  }
  /** Those the game's functions go by. */
  setNumbers(edits: NumberEdits) {
    setNumbers(edits)
    this.local.world.setNumbers(edits)
    this.clear()
  }
  /** All as it was at first. */
  again() {
    this.local.home()
    this.local.world.horde.clearIf(() => true)
    for (const p of this.places) Object.assign(p, { robot: null, againAt: 0 })
    this.clear()
  }
  private clear() {
    this.done = { struck: 0, killed: 0 }
    this.toward = NOT_BEGUN
    this.onTally((this.tally = NO_TALLY))
  }

  private before = (dt: number) => {
    const { world, me } = this.local
    const { trial } = this
    if (!trial) return
    // (Neither its rounds nor the weapon itself come to an end.)
    const g = gearIn(me.pack[0]!) as Armed
    if (me.pack[0]!.left !== undefined) me.pack[0]!.left = g.hits
    me.xp = 0
    me.pack[1] = g.is === 'gun' ? newStack(g.ammo, 0, Math.max(ROUNDS_N, g.holds)) : null
    for (const p of this.places) {
      if (p.robot && !world.horde.all.has(p.robot.id)) Object.assign(p, { robot: null, againAt: world.time + AGAIN_S })
      if (!p.robot) {
        if (world.time < p.againAt || trial.target === 'board') continue
        p.robot = world.horde.add(trial.target, p.x, GROUND_Y, LANE.z)
        Object.assign(p.robot, { facing: -ALONG, isMoved: true })
      }
      const z = p.robot
      if (trial.isComing) {
        z.prey = me.id
        z.knownAt = Infinity
        continue
      }
      z.stunS = Infinity
      z.facing = -ALONG
      if (z.push.x || z.push.z) continue
      const [dx, dz] = [p.x - z.x, LANE.z - z.z]
      const off = Math.hypot(dx, dz)
      if (off < 0.01) continue
      const k = Math.min(1, (BACK_V * dt) / off)
      Object.assign(z, { x: z.x + dx * k, z: z.z + dz * k, isMoved: true })
    }
  }

  private heard = (news: readonly News[]) => {
    const { me, world } = this.local
    let t = this.tally
    // (What a shot has struck, and killed, is told before the shot itself; a blow's after it.)
    const isSwing = (n: News) => n.t === 'swing' && n.id === me.id
    for (const n of [...news.filter((n) => !isSwing(n)), ...news.filter(isSwing)]) {
      if (n.t === 'robotHurt' && n.by === me.id) {
        if (n.is !== 'bleeding') this.done.struck++
        t = { ...t, damage: t.damage + n.damage }
      } else if (n.t === 'robotDied' && n.by === me.id) {
        this.done.killed++
        this.standing--
      } else if ((n.t === 'shoots' || n.t === 'swing') && n.id === me.id) {
        const { struck, killed } = this.done
        this.done = { struck: 0, killed: 0 }
        // (One at nobody, as the next is still to come, tells nothing of the gun.)
        if (this.boardX === null && this.standing + killed <= 0) continue
        const { rounds, from } = (this.toward = this.toward.rounds ? { ...this.toward, rounds: this.toward.rounds + 1 } : { rounds: 1, from: world.time })
        const holes = this.boardX === null || n.t === 'swing' ? [] : n.ends.flatMap(([x, y, z]): Hole[] => (Math.abs(x - this.boardX!) < 0.2 ? [[z - LANE.z, y - GROUND_Y]] : []))
        t = { ...t, fired: t.fired + 1, hit: t.hit + (struck || holes.length ? 1 : 0), killed: t.killed + killed, holes: [...t.holes, ...holes].slice(-HOLES_MOST), ...(killed && { last: { rounds, s: world.time - from } }) }
        if (killed) this.toward = NOT_BEGUN
      }
    }
    this.standing = this.places.filter((p) => p.robot && world.horde.all.has(p.robot.id)).length
    if (t !== this.tally) this.onTally((this.tally = t))
  }
}

/** How high a gun is held (m): the middle of where its shots go. */
export const AIM_H = MUZZLE_H
