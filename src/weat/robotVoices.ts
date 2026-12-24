// What is heard of the robots about the player, but for what strikes them: the joints of one that wanders, now and then;
// a start as one comes after someone; and how each goes: a hound's feet as it runs, a courier's wheels, a sprayer's
// rotors, a demolisher's tracks. However many there are, it is never a din. sound.ts plays it.

import type { RobotKind } from './robots'

export type RobotSound = `robot-${'idle' | 'alert' | 'attack' | 'hurt' | 'death' | 'run' | 'roll' | 'rotor' | 'spray' | 'siren' | 'vent' | 'burst' | 'tracks' | 'hammer'}`

/** One of them this frame. `v`: how fast it goes (m/s); `stride`: how far through its steps it is (a foot falls each half turn). */
type Heard = { id: number; kind: RobotKind; x: number; y: number; z: number; v: number; stride: number; isAfter: boolean }
type At = Pick<Heard, 'x' | 'y' | 'z'>

/** How those are heard that go on and on: which sound, so often (s), each following on the last, at this pace at the least (m/s). The rest are heard to turn their joints as they wander. */
const GOES: Partial<Record<RobotKind, { sound: RobotSound; everyS: number; fromV: number }>> = {
  hound: { sound: 'robot-run', everyS: 2.3, fromV: 1.5 },
  courier: { sound: 'robot-roll', everyS: 1.3, fromV: 0.12 },
  sprayer: { sound: 'robot-rotor', everyS: 1.9, fromV: 0 },
}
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

type Kept = { idleS: number; calmS: number; goesS: number; hurtS: number; foot: number }

export class RobotVoices {
  private kept = new Map<number, Kept>()
  private idledS = IDLES_APART_S
  private alertedS = ALERTS_APART_S
  private attackedS = ATTACKS_APART_S
  private ear = { x: 0, y: 0, z: 0 }
  /** Blows on their way, to be heard as they land. */
  private coming: (At & { id: number; s: number })[] = []

  constructor(
    /** One is heard, from there. */
    private sound: (name: RobotSound, x: number, y: number, z: number) => void,
    private rnd: () => number = Math.random,
  ) {}
  private between = ([least, most]: readonly [number, number]) => least + this.rnd() * (most - least)
  private of(id: number) {
    let k = this.kept.get(id)
    // (Not all of those just come are heard together.)
    if (!k) this.kept.set(id, (k = { idleS: this.rnd() * IDLE_S[1], calmS: CALM_S, goesS: this.rnd(), hurtS: 0, foot: NaN }))
    return k
  }

  private isHeard = ({ x, y, z }: At, r: number) => Math.hypot(x - this.ear.x, y - this.ear.y, z - this.ear.z) < r

  /** Before those of a frame; `ear`: where who hears them is. */
  pass(dt: number, ear: At) {
    this.ear = { x: ear.x, y: ear.y, z: ear.z }
    this.idledS += dt
    this.alertedS += dt
    this.attackedS += dt
    for (const c of this.coming) if ((c.s -= dt) <= 0) this.sound('robot-hammer', c.x, c.y, c.z)
    if (this.coming.length) this.coming = this.coming.filter((c) => c.s > 0)
  }
  turn({ id, kind, x, y, z, v, stride, isAfter }: Heard, dt: number) {
    const k = this.of(id)
    k.hurtS -= dt
    const foot = Math.floor(stride / Math.PI)
    if (kind === 'demolisher' && v && foot !== k.foot && !Number.isNaN(k.foot)) this.sound('robot-tracks', x, y, z)
    k.foot = foot
    const goes = GOES[kind]
    if (goes && (k.goesS -= dt) <= 0 && v >= goes.fromV) (k.goesS = goes.everyS), this.sound(goes.sound, x, y, z)
    if (!isAfter) {
      k.calmS += dt
      if ((goes && !goes.fromV) || (k.idleS -= dt) > 0 || this.idledS < IDLES_APART_S || !this.isHeard({ x, y, z }, HEARD_R.idle)) return
      k.idleS = this.between(IDLE_S)
      this.idledS = 0
      return this.sound('robot-idle', x, y, z)
    }
    const isNew = k.calmS >= CALM_S
    k.calmS = 0
    if (isNew && this.alertedS >= ALERTS_APART_S && this.isHeard({ x, y, z }, HEARD_R.alert)) (this.alertedS = 0), this.sound('robot-alert', x, y, z)
  }
  /** One is hurt, and lives. */
  hurt({ id, x, y, z }: At & { id: number }) {
    const k = this.of(id)
    if (k.hurtS > 0) return
    k.hurtS = HURT_S
    this.sound('robot-hurt', x, y, z)
  }
  /** One begins a blow, that lands in `s`. */
  blow(what: 'strike' | 'spray' | 'burst' | 'call', { id, kind, x, y, z }: At & { id: number; kind: RobotKind }, s: number) {
    if (what === 'call') return this.sound('robot-siren', x, y, z)
    if (what === 'burst') return this.sound('robot-vent', x, y, z)
    if (what !== 'strike' || this.attackedS < ATTACKS_APART_S || !this.isHeard({ x, y, z }, HEARD_R.attack)) return
    this.attackedS = 0
    if (kind === 'demolisher') this.coming.push({ id, x, y, z, s })
    else this.sound('robot-attack', x, y, z)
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
