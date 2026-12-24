// What a weapon comes to in the game, by firing or swinging it: the game's own World (local.ts), unseen and as fast as it goes, and the
// same chances each time, so that a number changed is all that makes a difference. It takes a while, and has the guns'
// numbers as its own meanwhile: the page has it done aside (measureWorker.ts).

import { gearIn, newStack } from '../gear'
import { setGunEdits } from '../gunEdits'
import type { Robot } from '../horde'
import type { Armed } from '../weaponAffixes'
import type { RobotKind } from '../robots'
import { GROUND_Y, LANE } from './ground'
import { heldStack, type Of } from './held'
import { ALONG, LocalWorld } from './local'

/** `hitShare`: how many of the shots strike; `damage`: of one that does; `perS`: over a long time, with every filling and all that wounds do. `rounds` and `killS`: for a kill, as is usual; null: it never comes to one. */
export type Measured = { hitShare: number; damage: number; perS: number; rounds: number | null; killS: number | null }

const STEP_S = 0.1
/** So many shots at one that does not die, and so many kills, each given up after so many shots. */
const SHOTS_N = 150
const CURVE_SHOTS_N = 90
const KILLS_N = 24
const KILL_SHOTS_MOST = 40

const SEED = 5
const FROM_S = 60
let seed = SEED
let shared: LocalWorld | null = null

/** One who fires, and one who stands there, on the lane: one after another, in one world, which takes longer to make than to fire in. */
class Firing {
  private local = (shared ??= new LocalWorld(() => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32))
  private robot: Robot
  arm!: Armed
  constructor(private of: Of, private target: RobotKind, private far: number, private isLasting: boolean) {
    seed = SEED
    // (From the same moment each time: steps added up from another come out a hair apart, and a filling with them.)
    this.local.world.time = FROM_S
    this.robot = this.next()
  }
  /** Another there, and the gun full. */
  next() {
    const { world, me } = this.local
    Object.assign(me, { hand: 0, reload: null, swungAt: -Infinity, xp: 0 })
    me.pack[0] = { ...heldStack(this.of.kind, this.of.fit), left: Infinity }
    this.arm = gearIn(me.pack[0]) as Armed
    world.horde.clearIf(() => true)
    this.robot = world.horde.add(this.target, LANE.x + this.far, GROUND_Y, LANE.z)
    if (this.isLasting) this.robot.health = Infinity
    return this.robot
  }
  /** One shot or blow, as soon as it can be, filled first where it is empty: what it did, what wounds did meanwhile, and when. */
  shot() {
    const { world, me } = this.local
    const { robot, arm } = this
    // (A wound may be the end of it while the gun is filled.)
    const was = robot.health
    let [damage, bled] = [0, 0]
    this.local.heard = (news) => {
      for (const n of news) if (n.t === 'robotHurt') n.is === 'bleeding' ? (bled += n.damage) : (damage += n.damage)
    }
    if (arm.is === 'gun' && !me.pack[0]!.loaded) {
      me.pack[1] = newStack(arm.ammo, 0, arm.holds)
      this.local.hear({ t: 'reload' })
      while (me.reload) this.go(STEP_S)
    }
    // (Each at one who stands where they stood at first.)
    Object.assign(robot, { x: LANE.x + this.far, z: LANE.z, facing: -ALONG, stunS: Infinity, push: { x: 0, z: 0 } })
    const at = world.time
    this.local.hear({ t: arm.is === 'gun' ? 'shoot' : 'swing', facing: ALONG })
    this.go(arm.everyS)
    return { at, damage, bled, isDead: was > 0 && robot.health <= 0 }
  }
  private go(s: number) {
    for (let left = s; left > 1e-6; left -= STEP_S) this.local.turn(Math.min(STEP_S, left))
  }
  get time() {
    return this.local.world.time
  }
}

export function measured(of: Of, target: RobotKind, far: number): Measured {
  setGunEdits(of.edits)
  const lasting = new Firing(of, target, far, true)
  const from = lasting.time
  // (Whole magazines, each with its filling.)
  const { arm } = lasting
  const holds = arm.is === 'gun' ? arm.holds : 1
  const shots = Array.from({ length: Math.min(SHOTS_N * 2, Math.max(1, Math.round(SHOTS_N / holds)) * holds) + 1 }, () => lasting.shot())
  const last = shots.pop()!
  const all = shots.reduce((sum, s) => sum + s.damage, 0)
  const bled = shots.reduce((sum, s) => sum + s.bled, 0)
  const hits = shots.filter((s) => s.damage).length
  const kills: { rounds: number; s: number }[] = []
  const firing = new Firing(of, target, far, false)
  for (let i = 0; i < KILLS_N; i++) {
    firing.next()
    const begun = firing.time
    for (let rounds = 1; rounds <= KILL_SHOTS_MOST; rounds++) {
      const { at, isDead } = firing.shot()
      if (!isDead) continue
      kills.push({ rounds, s: at - begun })
      break
    }
  }
  const isUsual = kills.length > KILLS_N / 2
  const mean = (of: 'rounds' | 's') => kills.reduce((sum, k) => sum + k[of], 0) / kills.length
  return { hitShare: hits / shots.length, damage: hits ? all / hits : 0, perS: (all + bled) / (last.at - from), rounds: isUsual ? mean('rounds') : null, killS: isUsual ? mean('s') : null }
}

/** What one shot does so far off, those that miss counted too. */
export function perShotAt(of: Of, target: RobotKind, far: number): number {
  setGunEdits(of.edits)
  const firing = new Firing(of, target, far, true)
  let all = 0
  for (let i = 0; i < CURVE_SHOTS_N; i++) all += firing.shot().damage
  return all / CURVE_SHOTS_N
}
