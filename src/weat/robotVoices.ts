// What is heard of the robots about the player, but for what strikes them: the joints of one that wanders, now and then;
// a start as one comes after someone; and how each goes: a hound's feet as it runs, a courier's wheels, a sprayer's
// rotors, a demolisher's tracks. However many there are, it is never a din. sound.ts plays it.

import type { RobotKind } from './robots'

export type RobotSound = `robot-${'idle' | 'alert' | 'attack' | 'hurt' | 'death' | 'run' | 'spray' | 'siren' | 'vent' | 'burst' | 'hammer'}`
/** What goes on for as long as one does. */
export type RobotGoing = `robot-${'roll' | 'rotor' | 'tracks'}`

/** One of them this frame. `v`: how fast it goes (m/s). */
type Heard = { id: number; kind: RobotKind; x: number; y: number; z: number; v: number; isAfter: boolean }
type At = Pick<Heard, 'x' | 'y' | 'z'>
type One = At & { id: number }

/** A hound's feet as it runs: so many of them at a time, so often (s), at this pace at the least (m/s). */
const RUNS = { everyS: 2.35, fromV: 1.5 }
/** What goes on as one does, at this pace at the least (m/s); and it does so still for so long (s) once it is slower. The rest are heard to turn their joints as they wander. */
const GOES: Partial<Record<RobotKind, { sound: RobotGoing; fromV: number }>> = {
  courier: { sound: 'robot-roll', fromV: 0.12 },
  sprayer: { sound: 'robot-rotor', fromV: 0 },
  demolisher: { sound: 'robot-tracks', fromV: 0.12 },
}
const GOES_ON_S = 0.4
/** One that wanders is heard after so long, somewhere between (s); and no two of them nearer to each other than this. */
const IDLE_S = [9, 22] as const
const IDLES_APART_S = 3
/** One that has lost whom it was after starts again only once it has been calm for so long; and no two at once (s). */
const CALM_S = 8
const ALERTS_APART_S = 0.6
/** Of many striking at once, no two are heard nearer to each other than this (s). */
const ATTACKS_APART_S = 1.1
/** One is heard to be hurt so often at the most (s). */
const HURT_S = 0.7

/** From farther off than this they are not heard (m, as sound.ts has it), and so never take the turn of one that is. */
const HEARD_R = { idle: 18, alert: 20, attack: 14 }

/** `goesS`: until a hound's feet are heard again, or for how long one still goes. */
type Kept = { idleS: number; calmS: number; goesS: number; hurtS: number }

export class RobotVoices {
  private kept = new Map<number, Kept>()
  private idledS = IDLES_APART_S
  private alertedS = ALERTS_APART_S
  private attackedS = ATTACKS_APART_S
  private ear = { x: 0, y: 0, z: 0 }
  /** Blows on their way, to be heard as they land. */
  private coming: (One & { s: number })[] = []
  /** Those that are heard to go on in this frame. */
  going: (One & { sound: RobotGoing })[] = []

  constructor(
    /** One is heard, from where it is. */
    private sound: (name: RobotSound, of: One) => void,
    private rnd: () => number = Math.random,
  ) {}
  private between = ([least, most]: readonly [number, number]) => least + this.rnd() * (most - least)
  private of(id: number) {
    let k = this.kept.get(id)
    // (Not all of those just come are heard together.)
    if (!k) this.kept.set(id, (k = { idleS: this.rnd() * IDLE_S[1], calmS: CALM_S, goesS: 0, hurtS: 0 }))
    return k
  }

  private isHeard = ({ x, y, z }: At, r: number) => Math.hypot(x - this.ear.x, y - this.ear.y, z - this.ear.z) < r

  /** Before those of a frame; `ear`: where who hears them is. */
  pass(dt: number, ear: At) {
    this.going = []
    this.ear = { x: ear.x, y: ear.y, z: ear.z }
    this.idledS += dt
    this.alertedS += dt
    this.attackedS += dt
    for (const c of this.coming) if ((c.s -= dt) <= 0) this.sound('robot-hammer', c)
    if (this.coming.length) this.coming = this.coming.filter((c) => c.s > 0)
  }
  turn({ id, kind, x, y, z, v, isAfter }: Heard, dt: number) {
    const one = { id, x, y, z }
    const k = this.of(id)
    k.hurtS -= dt
    k.goesS -= dt
    const goes = GOES[kind]
    if (kind === 'hound' && k.goesS <= 0 && v >= RUNS.fromV) (k.goesS = RUNS.everyS), this.sound('robot-run', one)
    if (goes && v >= goes.fromV) k.goesS = GOES_ON_S
    if (goes && k.goesS > 0) this.going.push({ ...one, sound: goes.sound })
    if (!isAfter) {
      k.calmS += dt
      if ((goes && !goes.fromV) || (k.idleS -= dt) > 0 || this.idledS < IDLES_APART_S || !this.isHeard({ x, y, z }, HEARD_R.idle)) return
      k.idleS = this.between(IDLE_S)
      this.idledS = 0
      return this.sound('robot-idle', one)
    }
    const isNew = k.calmS >= CALM_S
    k.calmS = 0
    if (isNew && this.alertedS >= ALERTS_APART_S && this.isHeard({ x, y, z }, HEARD_R.alert)) (this.alertedS = 0), this.sound('robot-alert', one)
  }
  /** One is hurt, and lives. */
  hurt({ id, x, y, z }: One) {
    const k = this.of(id)
    if (k.hurtS > 0) return
    k.hurtS = HURT_S
    this.sound('robot-hurt', { id, x, y, z })
  }
  /** One begins a blow, that lands in `s`. */
  blow(what: 'strike' | 'spray' | 'burst' | 'call', { id, kind, x, y, z }: One & { kind: RobotKind }, s: number) {
    const one = { id, x, y, z }
    if (what === 'call') return this.sound('robot-siren', one)
    if (what === 'burst') return this.sound('robot-vent', one)
    if (what !== 'strike' || this.attackedS < ATTACKS_APART_S || !this.isHeard({ x, y, z }, HEARD_R.attack)) return
    this.attackedS = 0
    if (kind === 'demolisher') this.coming.push({ ...one, s })
    else this.sound('robot-attack', one)
  }
  /** Its blow is broken off. */
  stops(id: number) {
    this.coming = this.coming.filter((c) => c.id !== id)
  }
  gone(id: number) {
    this.stops(id)
    this.kept.delete(id)
  }
}
