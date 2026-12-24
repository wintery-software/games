// What is heard of the zombies about the player, but for their blows' own noises: a groan now and then from one that
// wanders, a growl as one comes after someone, a runner's snarling as it runs them down, a brute's steps and a crawler
// dragging itself along. However many there are, they never groan all at once. sound.ts plays it.

import type { ZombieKind } from './zombies'

export type ZombieSound = 'zombie-groan' | 'zombie-alert' | 'zombie-attack' | 'zombie-hurt' | 'zombie-snarl' | 'zombie-scream' | 'zombie-brute-step' | 'zombie-drag'

/** One of them this frame. `v`: how fast it goes (m/s); `stride`: how far through its steps it is (a foot falls each half turn). */
type Heard = { id: number; kind: ZombieKind; x: number; y: number; z: number; v: number; stride: number; isAfter: boolean }

/** One that wanders groans after so long, somewhere between (s); and no two of them nearer to each other than this. */
const GROAN_S = [9, 22] as const
const GROANS_APART_S = 3
/** One that has lost whom it was after growls again only once it has been calm for so long; and no two at once (s). */
const CALM_S = 8
const ALERTS_APART_S = 0.6
/** A runner snarls again so long after it began to, and only at a run (s, m/s). */
const SNARL_S = [4.5, 8] as const
const RUNS_V = 1.5
/** A crawler is heard to drag itself on so often, while it moves (s, m/s). */
const DRAG_S = 1.4
const DRAG_V = 0.12
/** Of many striking at once, no two are heard nearer to each other than this (s). */
const ATTACKS_APART_S = 1.1
/** One is heard to be hurt so often at the most (s). */
const HURT_S = 0.7

/** From farther off than this they are not heard (m, as sound.ts has it), and so never take the turn of one that is. */
const HEARD_R = { groan: 18, alert: 20, attack: 14 }

type Kept = { groanS: number; calmS: number; snarlS: number; dragS: number; hurtS: number; foot: number }

export class ZombieVoices {
  private kept = new Map<number, Kept>()
  private groanedS = GROANS_APART_S
  private alertedS = ALERTS_APART_S
  private attackedS = ATTACKS_APART_S
  private ear = { x: 0, y: 0, z: 0 }

  constructor(
    /** One is heard, from there. */
    private sound: (name: ZombieSound, x: number, y: number, z: number) => void,
    private rnd: () => number = Math.random,
  ) {}
  private between = ([least, most]: readonly [number, number]) => least + this.rnd() * (most - least)
  private of(id: number) {
    let k = this.kept.get(id)
    // (Not all of those just come groan together.)
    if (!k) this.kept.set(id, (k = { groanS: this.rnd() * GROAN_S[1], calmS: CALM_S, snarlS: 0, dragS: 0, hurtS: 0, foot: NaN }))
    return k
  }

  private isHeard = ({ x, y, z }: Pick<Heard, 'x' | 'y' | 'z'>, r: number) => Math.hypot(x - this.ear.x, y - this.ear.y, z - this.ear.z) < r

  /** Before those of a frame; `ear`: where who hears them is. */
  pass(dt: number, ear: { x: number; y: number; z: number }) {
    this.ear = { x: ear.x, y: ear.y, z: ear.z }
    this.groanedS += dt
    this.alertedS += dt
    this.attackedS += dt
  }
  turn({ id, kind, x, y, z, v, stride, isAfter }: Heard, dt: number) {
    const k = this.of(id)
    k.hurtS -= dt
    const foot = Math.floor(stride / Math.PI)
    if (kind === 'brute' && v && foot !== k.foot && !Number.isNaN(k.foot)) this.sound('zombie-brute-step', x, y, z)
    k.foot = foot
    if (kind === 'crawler' && (k.dragS -= dt) <= 0 && v > DRAG_V) (k.dragS = DRAG_S), this.sound('zombie-drag', x, y, z)
    if (!isAfter) {
      k.calmS += dt
      if ((k.groanS -= dt) > 0 || this.groanedS < GROANS_APART_S || !this.isHeard({ x, y, z }, HEARD_R.groan)) return
      k.groanS = this.between(GROAN_S)
      this.groanedS = 0
      return this.sound('zombie-groan', x, y, z)
    }
    const isNew = k.calmS >= CALM_S
    k.calmS = 0
    if (kind === 'runner') {
      if ((k.snarlS -= dt) <= 0 && v > RUNS_V) (k.snarlS = this.between(SNARL_S)), this.sound('zombie-snarl', x, y, z)
    } else if (isNew && this.alertedS >= ALERTS_APART_S && this.isHeard({ x, y, z }, HEARD_R.alert)) (this.alertedS = 0), this.sound('zombie-alert', x, y, z)
  }
  /** One is hurt, and lives. */
  hurt({ id, x, y, z }: Pick<Heard, 'id' | 'x' | 'y' | 'z'>) {
    const k = this.of(id)
    if (k.hurtS > 0) return
    k.hurtS = HURT_S
    this.sound('zombie-hurt', x, y, z)
  }
  /** One begins a blow. */
  blow(what: 'strike' | 'spit' | 'burst' | 'scream', { x, y, z }: Pick<Heard, 'x' | 'y' | 'z'>) {
    if (what === 'scream') return this.sound('zombie-scream', x, y, z)
    if (what !== 'strike' || this.attackedS < ATTACKS_APART_S || !this.isHeard({ x, y, z }, HEARD_R.attack)) return
    this.attackedS = 0
    this.sound('zombie-attack', x, y, z)
  }
  gone(id: number) {
    this.kept.delete(id)
  }
}
