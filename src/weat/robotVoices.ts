// What is heard of the robots about the player, but for what strikes them: the joints of one that wanders, now and then;
// its alarm as one comes after someone, each kind's its own; and how each goes: a hound's feet as it runs, a courier's wheels, a sprayer's
// rotors, a demolisher's tracks; and a patrol's siren, sounded as American police do: a whoop or two that order someone
// to stop, then the long wail of a pursuit, and the quick yelp close by. However many there are, it is never a din. sound.ts plays it.

import type { Blow } from './motion'
import type { RobotKind } from './robots'

export type RobotSound = `robot-${'idle' | 'alert' | 'attack' | 'hurt' | 'death' | 'run' | 'spray' | 'vent' | 'burst' | 'hammer' | 'step' | 'heavy-step'}` | `alert-${Exclude<RobotKind, 'humanoid' | 'sprayer'>}` | 'siren-stop' | `drone-${'alert' | 'dive' | 'crash'}`
/** What goes on for as long as one does. */
export type RobotGoing = `robot-${'roll' | 'rotor' | 'tracks' | 'run'}` | `siren-${'wail' | 'yelp'}` | `drone-${'hover' | 'rush'}`

/** One of them this frame. `v`: how fast it goes (m/s). */
type Heard = { id: number; kind: RobotKind; x: number; y: number; z: number; v: number; /** How far on it is in its walk: a foot falls each half turn. */ stride: number; isAfter: boolean; /** Its siren is on. */ isCalling?: boolean }
type At = Pick<Heard, 'x' | 'y' | 'z'>
type One = At & { id: number }

/** What goes on as one does, at this pace at the least (m/s); and it does so still for so long (s) once it is slower. The rest are heard to turn their joints as they wander. */
const GOES: Partial<Record<RobotKind, { sound: RobotGoing; fromV: number }>> = {
  // (Its feet, as it runs.)
  hound: { sound: 'robot-run', fromV: 1.5 },
  courier: { sound: 'robot-roll', fromV: 0.12 },
  sprayer: { sound: 'robot-rotor', fromV: 0 },
  demolisher: { sound: 'robot-tracks', fromV: 0.12 },
}
const GOES_ON_S = 0.4
/** Those that walk on two legs, and how their feet fall. */
const STEPS: Partial<Record<RobotKind, RobotSound>> = { humanoid: 'robot-step', patrol: 'robot-step', riot: 'robot-heavy-step' }
const STEP_V = 0.12
/** However many walk, no two feet are heard nearer to each other than this (s). */
const STEPS_APART_S = 0.07
/** One that wanders is heard after so long, somewhere between (s); and no two of them nearer to each other than this. */
const IDLE_S = [9, 22] as const
const IDLES_APART_S = 3
/** One that has lost whom it was after starts again only once it has been calm for so long; and no two at once (s). */
const CALM_S = 8
const ALERTS_APART_S = 0.6
/** What each kind lets be heard as it comes after someone: that of what flies is the smallest and highest. */
const ALERTS: Record<RobotKind, RobotSound> = { humanoid: 'robot-alert', sentry: 'alert-sentry', sprayer: 'drone-alert', hound: 'alert-hound', courier: 'alert-courier', patrol: 'alert-patrol', riot: 'alert-riot', demolisher: 'alert-demolisher', charger: 'alert-charger' }
/** The order to stop takes so long (s), and the siren goes on after it; quick once it is nearer than this to who hears it, and long again farther than that (m). An order is not given again until the siren has been off for so long (s). */
const STOP_S = 1.5
const YELP_R = [12, 16] as const
const STOPS_AGAIN_S = 12
/** Of many striking at once, no two are heard nearer to each other than this (s). */
const ATTACKS_APART_S = 1.1
/** One is heard to be hurt so often at the most (s). */
const HURT_S = 0.7

/** From farther off than this they are not heard (m, as sound.ts has it), and so never take the turn of one that is. */
const HEARD_R = { idle: 18, alert: 20, attack: 14, step: 14 }

/** `goesS`: for how long one still goes; `callsS`: for how long its siren has been on; `quietS`: and off. */
type Kept = { idleS: number; calmS: number; goesS: number; hurtS: number; foot: number | null; callsS: number; quietS: number; isYelping: boolean }

export class RobotVoices {
  private kept = new Map<number, Kept>()
  private idledS = IDLES_APART_S
  private alertedS = ALERTS_APART_S
  private attackedS = ATTACKS_APART_S
  private steppedS = STEPS_APART_S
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
    if (!k) this.kept.set(id, (k = { idleS: this.rnd() * IDLE_S[1], calmS: CALM_S, goesS: 0, hurtS: 0, foot: null, callsS: 0, quietS: STOPS_AGAIN_S, isYelping: false }))
    return k
  }

  private farOf = ({ x, y, z }: At) => Math.hypot(x - this.ear.x, y - this.ear.y, z - this.ear.z)
  private isHeard = (at: At, r: number) => this.farOf(at) < r

  /** Before those of a frame; `ear`: where who hears them is. */
  pass(dt: number, ear: At) {
    this.going = []
    this.ear = { x: ear.x, y: ear.y, z: ear.z }
    this.idledS += dt
    this.alertedS += dt
    this.attackedS += dt
    this.steppedS += dt
    for (const c of this.coming) if ((c.s -= dt) <= 0) this.sound('robot-hammer', c)
    if (this.coming.length) this.coming = this.coming.filter((c) => c.s > 0)
  }
  turn({ id, kind, x, y, z, v, stride, isAfter, isCalling }: Heard, dt: number) {
    const one = { id, x, y, z }
    const k = this.of(id)
    k.hurtS -= dt
    k.goesS -= dt
    const goes = GOES[kind]
    const [step, foot, was] = [STEPS[kind], Math.floor(stride / Math.PI), k.foot]
    k.foot = foot
    if (step && was !== null && foot !== was && v >= STEP_V && this.steppedS >= STEPS_APART_S && this.isHeard(one, HEARD_R.step)) (this.steppedS = 0), this.sound(step, one)
    if (goes && v >= goes.fromV) k.goesS = GOES_ON_S
    if (goes && k.goesS > 0) this.going.push({ ...one, sound: goes.sound })
    this.siren(k, one, !!isCalling, dt)
    if (!isAfter) {
      k.calmS += dt
      if ((goes && !goes.fromV) || (k.idleS -= dt) > 0 || this.idledS < IDLES_APART_S || !this.isHeard({ x, y, z }, HEARD_R.idle)) return
      k.idleS = this.between(IDLE_S)
      this.idledS = 0
      return this.sound('robot-idle', one)
    }
    const isNew = k.calmS >= CALM_S
    k.calmS = 0
    if (isNew && this.alertedS >= ALERTS_APART_S && this.isHeard({ x, y, z }, HEARD_R.alert)) (this.alertedS = 0), this.sound(ALERTS[kind], one)
  }
  private siren(k: Kept, one: One, isCalling: boolean, dt: number) {
    if (!isCalling) return void ((k.callsS = 0), (k.quietS += dt))
    // (One that called only just now goes on with it.)
    if (!k.callsS) k.quietS >= STOPS_AGAIN_S ? this.sound('siren-stop', one) : (k.callsS = STOP_S)
    k.quietS = 0
    k.callsS += dt
    if (k.callsS < STOP_S) return
    k.isYelping = this.farOf(one) < YELP_R[k.isYelping ? 1 : 0]
    this.going.push({ ...one, sound: k.isYelping ? 'siren-yelp' : 'siren-wail' })
  }
  /** One is hurt, and lives. */
  hurt({ id, x, y, z }: One) {
    const k = this.of(id)
    if (k.hurtS > 0) return
    k.hurtS = HURT_S
    this.sound('robot-hurt', { id, x, y, z })
  }
  /** One begins a blow, that lands in `s`. */
  blow(what: Blow, { id, kind, x, y, z }: One & { kind: RobotKind }, s: number) {
    const one = { id, x, y, z }
    // (A gun is heard to find someone each time before it fires, and not once more as it is after them.)
    if (what === 'aim') return void ((this.of(id).calmS = 0), this.sound(ALERTS[kind], one))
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
