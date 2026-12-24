// How a car's engine sounds as it is driven: two recordings of one engine, idling and running, laid one over the
// other. Both are played so fast that they turn alike, so it is one engine, turning faster in each gear and slower
// again in the next. Each make has an engine and gears of its own.

import { bikeOf, BIKES } from './bikes'
import { isElectric, isTallCar, makeOf, type Make } from './cars'

/** A recording, and how often the engine fires in it (Hz), as sounds.json has it: in another put in its place it is found (recordings.ts). */
type Loop = { file: string; hz: number }
export type EngineKind = {
  idle: Loop
  run: Loop
  /** How often it fires, standing, and as it goes into the next gear (Hz). */
  idleHz: number
  shiftHz: number
  /** How fast it goes in each gear before the next (m/s); in the last, never so fast. */
  gears: readonly number[]
}
const loops = (of: string, idle: number, run: number) => ({ idle: { file: `vehicles/${of}-idle-loop`, hz: idle }, run: { file: `vehicles/${of}-run-loop`, hz: run } })
/** A car's by its make (cars.ts `makeOf`), and a motorcycle's. */
export const ENGINES: Record<Make | 'motorcycle', EngineKind> = {
  japanese: { ...loops('engine-japanese', 28, 84), idleHz: 27, shiftHz: 112, gears: [4.6, 8.4, 12.6, 19] },
  korean: { ...loops('engine-korean', 37, 98), idleHz: 34, shiftHz: 116, gears: [5, 9, 13.6, 20] },
  german: { ...loops('engine-german', 50, 95), idleHz: 44, shiftHz: 128, gears: [5.4, 9.8, 14.4, 20] },
  // (Large and unhurried: few gears, and early into the next.)
  american: { ...loops('engine-american', 48, 95), idleHz: 43, shiftHz: 104, gears: [6.4, 11.8, 20] },
  // (Two cylinders, that turn high before each of its six gears: of these a street takes four.)
  motorcycle: { ...loops('motorcycle', 22, 80), idleHz: 25, shiftHz: 112, gears: [6.5, 11, 16, 23] },
}

/** Into a lower gear only this much slower than it went into the higher one, so that it does not go to and fro between two. */
const DOWN_K = 0.78
/** A gear takes so long to change (s), and meanwhile it is only so loud. */
export const SHIFT_S = 0.28
const SHIFT_K = 0.55
/** Under gas it turns so much faster; and a car as tall as a sport utility's, so much slower. */
const PULLS_HZ_K = 1.05
const TALL_HZ_K = 0.93
/** Between these, of how often it fires standing, the one recording gives way to the other. */
const OVER_K = [1.15, 1.9] as const
/** How loud it is (of 1): standing, and in gear, let roll or given gas. */
const IDLE_K = 0.32
const ROLLS_K = 0.5
const PULLS_K = 1

type Turning = { rate: number; k: number }
/** What goes round for one car, and how each of it sounds now. */
export type Turns = { readonly loops: readonly Loop[]; turnsAt(v: number, isPulling: boolean, now: number): readonly Turning[] }
/** One car's engine: which gear it is in, and how it sounds now. */
export class Engine implements Turns {
  private gear = 0
  private shiftedAt = -Infinity
  constructor(
    readonly kind: EngineKind,
    private isTall = false,
  ) {}
  get loops() {
    return [this.kind.idle, this.kind.run]
  }
  turnsAt(v: number, isPulling: boolean, now: number) {
    const { idle, run } = this.at(v, isPulling, now)
    return [idle, run]
  }
  /** At `v` (m/s), with gas or without, `now` (s). */
  at(v: number, isPulling: boolean, now: number): { idle: Turning; run: Turning; gear: number } {
    const { gears, idleHz, shiftHz, idle, run } = this.kind
    const speed = v < 0 ? 0 : v
    const was = this.gear
    while (this.gear < gears.length - 1 && speed > gears[this.gear]) this.gear++
    while (this.gear && speed < gears[this.gear - 1] * DOWN_K) this.gear--
    // (Down as it rolls to a stop, it is not heard to change.)
    if (this.gear > was) this.shiftedAt = now
    const share = Math.min(1, Math.abs(v) / gears[this.gear])
    const hz = (idleHz + (shiftHz - idleHz) * share) * (isPulling ? PULLS_HZ_K : 1) * (this.isTall ? TALL_HZ_K : 1)
    const load = now - this.shiftedAt < SHIFT_S ? SHIFT_K : 1
    const k = (IDLE_K + ((isPulling ? PULLS_K : ROLLS_K) - IDLE_K) * Math.min(1, share * 1.6)) * load
    const over = Math.min(1, Math.max(0, (hz / idleHz - OVER_K[0]) / (OVER_K[1] - OVER_K[0])))
    return { idle: { rate: hz / idle.hz, k: k * Math.cos((over * Math.PI) / 2) }, run: { rate: hz / run.hz, k: k * Math.sin((over * Math.PI) / 2) }, gear: this.gear }
  }
}

/** An electric car's motor: one recording of a motor under load, played faster the faster the car goes, as it has no gears. Standing, it is silent; under gas it sings, let roll it is only just heard, and at speed its tyres are over it. */
export const MOTOR: Loop = { file: 'vehicles/motor-electric-loop', hz: 307 }
/** How often it turns past its magnets (Hz): as it moves off, and at `v` (m/s), on from which it is only a little quieter. */
const MOTOR_HZ = { from: 62, to: 384, v: 20 } as const
/** As loud as it gets by this speed (m/s), and how loud it is then (of 1). */
const MOTOR_FULL_V = 3
const MOTOR_PULLS_K = 0.62
const MOTOR_ROLLS_K = 0.24
export class Motor implements Turns {
  readonly loops = [MOTOR]
  turnsAt(v: number, isPulling: boolean) {
    const speed = Math.abs(v)
    const { from, to, v: top } = MOTOR_HZ
    const k = Math.min(1, speed / MOTOR_FULL_V) * (isPulling ? MOTOR_PULLS_K : MOTOR_ROLLS_K) * (1 - 0.35 * Math.min(1, speed / top))
    return [{ rate: (from + (to - from) * Math.min(1.2, speed / top)) / MOTOR.hz, k }]
  }
}
/** The small one of a scooter, or that helps whoever treads: so much of a car's is heard, and nothing as it is let roll. */
const SMALL_MOTOR_K = 0.45
class SmallMotor extends Motor {
  override turnsAt(v: number, isPulling: boolean) {
    return super.turnsAt(v, isPulling).map(({ rate, k }) => ({ rate, k: isPulling ? k * SMALL_MOTOR_K : 0 }))
  }
}
/** What is heard to go round in one of that look. */
export function turnsOf(look: number): Turns {
  const bike = bikeOf(look)
  if (bike) return BIKES[bike].goesBy === 'fuel' ? new Engine(ENGINES.motorcycle) : new SmallMotor()
  return isElectric(look) ? new Motor() : new Engine(ENGINES[makeOf(look)], isTallCar(look))
}
