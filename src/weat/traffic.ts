// The people fleeing by car: along the real lanes of the streets (lanes.json, by scripts/weat_lanes.py), from out of
// sight of everyone to out of sight again. They steer round robots, and round someone in the road, as well as a
// frightened driver can: seen late, and turned from no quicker than a car turns; whoever is still in the way is run
// into: knocked off their feet, run over where they lie, now and then dragged along under it. They stop for no one,
// but that some do with a player under them. The world (game.ts) moves them on and tells the
// pages; none are kept.

import { bikeLook, bikeOf, BIKES, isBike, PAINTS, RIDING, type BikeKind } from './bikes'
import { isRoomFor, STANDS, STANDS_SIDE, standsIn, type BikeStand } from './bikeStands'
import { crashShare, DRIVER_HEALTH, driveHealth, CRACKED_AT, healthOf, isDriven, isEngineAt, leaks, PANE_HEALTH, paneOf, paneTo, shotShare, sideShare, throughDoor, throughGlass, TYRES, PANES, unharmed, type Struck } from './carHarm'
import { calm, chase, giveUp, goAstray, goFor, goHome, type Hunt, isHunting, isSeenBy, lose, lossOfTaxi, newsOf, QUIET_S, TAXI_APART, TAXI_SHARE, watch } from './driverless'
import { crashCost, crashHarm, drive, goingOf, isShattering, leapHarm, RAM, ramHarm, ramHarmTo, ramHarmToRobot } from './driving'
import { AXLE, axleOf, BODIES, CAR_L, CAR_W, deepIn, DRAG_AT, DRAG_K, inCar, LOADS, ofCar, outOfCar, isTaxi as isTaxiLook, sizeOf, taxiOf, TAXIS, type CarInfo, type TaxiKind } from './cars'
import { BLAST, blastAt, varied } from './harm'
import { SHOT } from './guns'
import { isInside, type Grid } from './grid'
import type { Weapon } from './gear'
import type { As } from './look'
import type { Robot } from './horde'
import LANES from './lanes.json'
import { linesOf } from './lines'
import type { Cause, News } from './net'
import { numbers } from './numbers'
import { carInWay } from './shot'
import { streetAt } from './street'
import { robotOf } from './robots'
import { eyeHealth, eyesOf, isGone, lossOf } from './taxiEyes'

/** `at`: x and z, one place after another; `to`: the lanes it leads into (none: out of the area); `v`: as fast as it is driven (m/s). */
export type Lane = { at: number[]; to: number[]; v: number; isTurn?: number }
/** `isLying`: knocked off their feet; `isUnder`: under a car. */
export type Walking = { id: string; x: number; y: number; z: number; isSpared: boolean; isLying: boolean; isUnder: boolean; /** One out of a car: no car comes for them. */ isFolk: boolean; /** At the wheel of one. */ isDriving: boolean }
/** A place on its way: how far along it is, and as fast as it is driven there. */
type Dot = { x: number; z: number; at: number; v: number }
export type Car = CarInfo & {
  way: Dot[]
  /** The lane its way ends in, and how far along its way it is. */
  lane: number
  s: number
  /** How far to the right of its lane it is, on its way to, and how fast it goes there. */
  side: number
  sideTo: number
  sideV: number
  /** Whom its driver has before them, and since when; how long they take to act on it (s). */
  seen: Map<string | number, number>
  reactS: number
  /** As fast as it means to go. */
  vTo: number
  thinkAt: number
  temper: Temper
  /** When it last had anything before it to sound its horn at; so many times it will sound its horn yet, and when next. */
  mindedAt: number
  honksLeft: number
  honkAt: number
  /** How long it has stood. */
  stuckS: number
  /** Whom it struck last, and when. */
  struck: Map<string | number, number>
  /** Whom it drags along under it: where in it they are, and when it hurts them again. */
  under: { who: Robot | Walking; along: number; across: number; hurtAt: number } | null
  /** Its driver stands on the brake until then. */
  haltUntil: number
  /** What is left of whoever drives it; since when it has a flat tyre; and who set it alight (null: no one). */
  driverHealth: number
  /** What each of its windows still takes (as PANES go). */
  panes: number[]
  flatAt: number
  litBy: string | null
  fright: Fright | null
  /** How often its driver has been frightened and driven on. */
  scares: number
  /** What is in its tank, of a full one; what is kept of its trunk (siteActs.ts); and of a player at its wheel: how far it may still have gone since they last said where it is (m), and when that was. */
  fuel: number
  trunk: Record<string, unknown>
  budget: number
  toldAt: number
  /** It backs off until then. */
  backUntil: number
  struckAt: number
  /** Of a taxi that drives itself: whom it is after (driverless.ts). */
  hunt: Hunt
  /** On two wheels: where it was left, until someone rides it off or harms it; and, knocked over, how fast it slides over the ground (m/s). */
  stand?: string
  slide?: { x: number; z: number }
}
/** Held up or shot at, by whom (null: their car goes no farther); when they act on it, and what they do then, until when; and when a gun was last on them. */
type Fright = { by: string | null; at: number; does: Reaction | null; until: number; aimedAt: number; isShot: boolean }
/** They stand on the brake and sit there; stop, get out and run; stop, get out and fight; drive at whoever it is; or away as fast as it goes. */
type Reaction = 'halt' | 'leave' | 'fight' | 'ram' | 'bolt'
/** How a driver is with the horn. */
export type Temper = keyof typeof TEMPERS
type Host = {
  grid: () => Grid
  /** Whether there are machines about: only then does a taxi of theirs come. */
  hasTaxis: () => boolean
  /** Whether bicycles and the like stand about; not told: none do. */
  hasBikes?: () => boolean
  rnd: () => number
  people: () => Walking[]
  /** Where players lie who have fallen: they see the cars there. */
  lying: () => { x: number; z: number }[]
  robots: () => Iterable<Robot>
  /** One struck, so hard, thrown so fast; one only pushed aside. */
  knock: (z: Robot, damage: number, push: { x: number; z: number }, downS: number, by: string | null) => void
  shove: (z: Robot, x: number, z2: number) => void
  /** Someone run into: so hard, thrown so fast, and knocked off their feet for so long (s; 0: they are not). */
  ram: (id: string, damage: number, push: { x: number; z: number }, downS: number, by: string | null) => void
  /** The player at its wheel hurt, by whom; thrown out of it, before it blows up. */
  hurt: (id: string, damage: number, by: string | null, what: Cause['what']) => void
  alight: (id: string) => void
  /** One of either dragged under a car from now on, or let go of (null) and down for `s` more; whether they are. */
  pin: (who: Robot | Walking, car: number | null, s: number) => boolean
  /** Dragged there, and hurt so much by it; whether there is anyone left to drag. */
  drag: (who: Robot | Walking, to: { x: number; y: number; z: number }, facing: number, damage: number, by: string | null) => boolean
  tell: (news: News) => void
  /** One blows up there. */
  blow: (x: number, y: number, z: number, by: string | null) => void
  /** What a taxi of the machines leaves, and is worth to whoever destroyed it. */
  leaves: (taxi: TaxiKind, at: { x: number; y: number; z: number }, by: string) => void
  /** Its driver gets out, to run from someone or to fight them. */
  out: (c: Car, mood: 'flees' | 'fights', by: string | null) => void
}

/** They come from so far off to whoever is nearest, and are gone past this (m). */
const COME_R = [72, 118] as const
const GO_R = 138
/** So many round one, by day and by night; the most there are; one more so often (s); and none nearer to another (m). */
const ROUND = [8, 6] as const
export const CARS_MAX = 40
const COME_EVERY_S = 0.9
const APART = 13
/** One comes only where it has so far to go (m). */
const GO_ON = 20
/** And with nothing on the road before it for so far. */
const CLEAR_AHEAD = 16
/** A place every so far along a lane (m), and how far ahead its way is known. */
const DOT = 1
const AHEAD = 62
const BEHIND = 6
const THINK_EVERY_S = 0.2
/** How they pull away, brake, and brake for a bend (m/s²). */
const PULL = 3.6
const BRAKE = 8.5
const BEND_BRAKE = 4.5
/** The sides they may take, right of their lane (m), and how much room they leave. */
/** They see someone on the road so far off (m), by day and by night, and take so long to act on it (s). */
const SEE_R = [26, 17] as const
const REACT_S = [0.6, 1.2] as const
/** How quickly it moves over: so fast at the most (m/s), and for each m/s it goes; and how soon it is that fast (m/s²). */
const OVER_V = 2.1
const OVER_K = 0.17
const OVER_PULL = 4.2
/** Going slowly it turns its wheels farther: up to so much, at this speed (m/s) and under. */
const OVER_SLOW_K = 0.5
const SLOW_V = 3.5
/** With no way round them it slows for robots to so much of what it drives there, and goes through. */
const THROUGH_K = 0.6
const SIDES = [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.2, -3.2]
const ROOM = 0.45
const GAP = 1.3
/** So much is between two cars side by side (m). */
const BESIDE = 0.3
const BODY_R = 0.3
/** Up a kerb, no higher (m). */
const KERB = 0.55
/** Slowed down to this among robots, it pushes on through them. */
const PUSH_V = 2.2
/** Stood behind another for so long, it is let through, if no one is near; or gone. */
const JAM_S = 7
/** Who goes first where two ways meet is told anew after so long (s). Nose to nose for so long, one backs off, for so long (s) and so fast (m/s). */
const KEPT_S = 2
const BACK_AFTER_S = 2.5
const BACK_S = [1, 2.2] as const
const BACK_V = 1.6
const GONE_S = 25
/**
 * The tempers of drivers, `share` of them each. Someone in the way so near (`r`, m) is honked at, so often (`chance`), so
 * many times (`n`), each one held so often (`long`). `isWild`: at robots and at a car before them too, and all over
 * again after so long (`restS`).
 */
const TEMPERS = {
  calm: { share: 0.35, r: 0, chance: 0, n: [0, 0], long: 0, isWild: false, restS: 0 },
  plain: { share: 0.42, r: 20, chance: 0.45, n: [1, 1], long: 0.1, isWild: false, restS: 0 },
  angry: { share: 0.23, r: 42, chance: 1, n: [2, 5], long: 0.5, isWild: true, restS: 7 },
} as const
/** From one press of the horn to the next (s), after a short one and a long one. */
const PRESS_S = [0.7, 1.9] as const
/** Nothing in its way for so long, and what comes next is something new (s). */
const MIND_S = 4
/** A driver minds a car before them that goes no faster than this (m/s), so near (m). */
const CRAWL_V = 1.5
const CRAWL_R = 8
/** What it runs into is hurt again only after so long (s). */
const STRUCK_S = 0.8
/** A robot before a taxi of the machines is pushed so far aside at once, at the most (m). */
const ASIDE_MOST = 0.5
/** Run into this fast for each man's weight (m/s), one goes down: for so long, and so much longer for each m/s, and that much more at random (s). */
export const DOWN = numbers('down', { v: [0.5, 45], s: [1, 20], eachS: [0, 2], moreS: [0, 20] })
/** Someone lying is so high (m). */
const LYING_H = 0.35
/** One run over, or run into head on (no farther than this from its middle, m), is caught under it so often: from this speed on. */
const CATCH_V = 4.5
const CATCH_OVER = 0.35
const CATCH_HEAD_ON = 0.12
const HEAD_ON = 0.6
/** Dragged along, one is hurt so often (s), until dead or the car stands; let go of, one lies there so long. With someone under it a car goes only so fast. */
const DRAG_EVERY_S = 0.4
const DRAG_END_V = 0.8
const LET_GO_S = 2.2
const DRAG_PACE = 0.75
/** With a flat tyre it rolls on for so long (s); with no one driving, or on a flat, it slows so (m/s²). */
const FLAT_S = 3.5
const COAST = 2.6
/** With so little of its health left, it goes only so fast, of what it is driven at. */
const WEAK = [[0.2, 0.45], [0.45, 0.72]] as const
/** Out of health it burns for so long, then blows up (s); a wreck stays until no one is so near (m). */
const BURN_S = 4.5
const WRECK_GO_R = 60
/** Each one it runs into costs it so much of the harm done to them. */
const RAM_COST = 0.25
/** A blow: a window beside it breaks so often, a tyre cut by a blade so often. */
const SMASH = 0.45
const SLASH = 0.35
/** A blow so near to one of the things a taxi sees with strikes that (m); not the one on its roof, higher than this. */
const EYE_STRUCK_R = 0.55
const EYE_STRUCK_H = 1.3
/** One dead at the wheel lies on the horn so often. */
const SLUMP = 0.45
/** Drivers who stop with a player under them, and for how long (s). */
const HALTS: ReadonlySet<Temper> = new Set(['calm'])
const HALT_S = 3.5

/** How often a driver does which, held up; one whose car goes no farther only sits, runs or fights. */
const REACTIONS: Record<Temper, Record<Reaction, number>> = {
  calm: { halt: 4, leave: 3, bolt: 3, ram: 0, fight: 0 },
  plain: { halt: 3, leave: 2.5, bolt: 3, ram: 1, fight: 0.8 },
  angry: { halt: 0.8, leave: 0.8, bolt: 2, ram: 3.2, fight: 3.2 },
}
/** What is in the tank of one fleeing, of a full one: from, to. */
const FUEL = [0.15, 0.85] as const
/** A player's car may have gone so far at once (m), going no faster than so many times what it does; one not heard of for so long stands (s). */
const BUDGET_MAX = 14
const BUDGET_TIMES = 1.24
const SILENT_S = 1
/** (Down a slope, and with strong legs, one on two wheels is faster than by itself.) */
const budgetV = (look: number) => goingOf(look).v * BUDGET_TIMES * (isBike(look) ? RIDING.downhill * 1.15 : 1)
const NO_HANDS = { gas: 0, steer: 0, isBraking: false }
/** They take so long to act on it (s); one who has stopped sits so long after the gun is gone; one before whom it is held so near gets out (m). */
const FRIGHT_S = [0.45, 1] as const
const SIT_S = [4, 9] as const
const PULL_R = 3.2
/** A gun is on them while it was so lately (s). */
const AIMED_S = 0.5
/** They get out of a car no faster than this (m/s); of one that burns sooner. */
const LEAVE_V = 0.6
const LEAP_V = 3
/** Away, or at someone, it goes so much faster than it is driven there, and at the least so fast (m/s), for so long (s); and so far to a side of its lane at them (m). */
const FAST_K = 1.5
const FAST_V = 10
const FAST_S = 9
const RAM_SIDE = 3.6
/** With a flat tyre a taxi of the machines goes on, but so fast, of what it could. */
const TAXI_FLAT_K = 0.45
/** Off its lane, it looks for one so far round (m), so often (s), and makes for what is so many places on; it is on it again so near its middle (m), and turned no farther from its way than this (rad). */
const HOME_R = 45
const HOME_EVERY_S = 1
const HOME_ON = 7
const HOME_SIDE = 2.4
const HOME_TURN = 0.3
/** What stands about on two wheels is set out so far round each player, out of sight of all but one who has only just come there (m), and looked at so often (s); so many are about at the most. */
const STANDS_R = [58, 112] as const
const STANDS_EVERY_S = 1
export const BIKES_MAX = 60
/** Farther than this since it was last looked at (m), a player has only just come. */
const JUST_COME = 45
/** So many squares' stands are kept. */
const STANDS_KEPT = 400
/** What it runs into on two wheels is hurt so much, of what a car does: with a motor of its own weight, and without. Whoever is as heavy as this throws its rider off. */
const BIKE_HITS = { fuel: 0.6, other: 0.3 } as const
const BIKE_STOPS_MASS = 0.7
/** Lying on its side it slides to a stop (m/s²); a car sends it off so fast, of how fast that goes. */
const SLIDE = 7
const SENT_K = 0.6
/** One called from the dev panel comes from so far off (m). */
const CALLED_R = [24, 70] as const

const round = (v: number) => Math.round(v * 100) / 100
/** Which of its tyres is nearest there (carHarm.ts `flat`). */
const tyreAt = (look: number, along: number, across: number) => (isBike(look) ? (along > 0 ? 0 : 1) : (along > 0 ? 0 : 2) + (across > 0 ? 0 : 1))
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
/** How long one it knocks off their feet is down (s). */
export const downBy = (v: number, rnd: () => number) => DOWN.s + v * DOWN.eachS + rnd() * DOWN.moreS

/** A lane's places, evenly. */
export function dotsOf({ at, v }: Lane) {
  const dots: Omit<Dot, 'at'>[] = [{ x: at[0], z: at[1], v }]
  for (let i = 2; i < at.length; i += 2) {
    const [x0, z0, x1, z1] = [at[i - 2], at[i - 1], at[i], at[i + 1]]
    const n = Math.max(1, Math.round(Math.hypot(x1 - x0, z1 - z0) / DOT))
    for (let k = 1; k <= n; k++) dots.push({ x: x0 + ((x1 - x0) * k) / n, z: z0 + ((z1 - z0) * k) / n, v })
  }
  return dots
}

/** How far (x, z) is from the middle of the nearest lane there is (m). */
export const farOfLane = (x: number, z: number, lanes: readonly Lane[] = LANES) =>
  linesOf(lanes).least(x, z, (n) => {
    const { at } = lanes[n]
    let least = Infinity
    for (let i = 2; i < at.length; i += 2) {
      const [ax, az] = [at[i - 2], at[i - 1]]
      const [dx, dz] = [at[i] - ax, at[i + 1] - az]
      const k = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1)
      least = Math.min(least, (ax + dx * k - x) ** 2 + (az + dz * k - z) ** 2)
    }
    return Math.sqrt(least)
  })

/** So many lanes' places are kept. */
const LANES_KEPT = 600
/** One looks no more places on than this (DOT apart) for where nothing is over a lane. */
const OPEN_MOST = 160
/** How high the street is at the i-th place of a lane. */
export function laneAt(grid: Grid, lanes: readonly Lane[], dotsOn: (lane: number) => readonly { x: number; z: number }[], lane: number, i: number) {
  const ahead = dotsOn(lane).slice(i)
  for (let at = lane; ahead.length < OPEN_MOST && lanes[at].to.length; ) ahead.push(...dotsOn((at = lanes[at].to[0])))
  return streetAt(grid, ahead, dotsOn(lane).slice(0, i + 1).reverse())
}

/** The ways of two cars are looked along so far for where they meet (m); nearer than this, one cannot pass the other (m). */
const MEET_AHEAD = 40
const MEET_R = CAR_W + 0.35
/** How far each has yet to go to where the ways of the two meet; null: they do not, or run against each other there. */
function meetingOf(a: Car, b: Car): [a: number, b: number] | null {
  const aheadOf = (c: Car) => c.way.flatMap((d, i) => {
    if (i % 2 || d.at < c.s - 1 || d.at > c.s + MEET_AHEAD) return []
    const [p, q] = [c.way[Math.max(0, i - 1)], c.way[Math.min(c.way.length - 1, i + 1)]]
    const l = Math.hypot(q.x - p.x, q.z - p.z) || 1
    const [x, z] = [(q.x - p.x) / l, (q.z - p.z) / l]
    return [{ x: d.x - z * c.side, z: d.z + x * c.side, wx: x, wz: z, far: d.at - c.s }]
  })
  const [as, bs] = [aheadOf(a), aheadOf(b)]
  let met: [number, number] | null = null
  for (const p of as)
    for (const q of bs) {
      if ((p.x - q.x) ** 2 + (p.z - q.z) ** 2 > MEET_R ** 2 || p.wx * q.wx + p.wz * q.wz < -0.75) continue
      met = met ? [Math.min(met[0], p.far), Math.min(met[1], q.far)] : [p.far, q.far]
    }
  return met
}
/** Whether the first of two whose ways meet goes first: the one in the place already, or there sooner. */
function goesFirst(a: Car, b: Car, [farA, farB]: readonly [number, number]) {
  // (One that can no longer stop before it is as good as there.)
  const inS = (c: Car, far: number) => c.v ** 2 / (BRAKE * 1.4) > far - CAR_L / 2 ? 0 : Math.max(0, far - CAR_L / 2 - GAP / 2) / Math.max(2.5, c.v)
  const sooner = inS(b, farB) - inS(a, farA)
  return Math.abs(sooner) > 0.4 ? sooner > 0 : a.id < b.id
}

export class Traffic {
  all = new Map<number, Car>()
  private time = 0
  private comeAt = 0
  private ids = 1
  /** No taxi of the machines comes near there until then. */
  private quiet: { x: number; z: number; until: number }[] = []
  private known = new Map<number, Omit<Dot, 'at'>[]>()

  constructor(
    private host: Host,
    private lanes: readonly Lane[] = LANES,
  ) {}

  /** A lane's places; those last asked for are kept: of a whole city's they would be too many. */
  private dots = (lane: number) => {
    const known = this.known.get(lane) ?? dotsOf(this.lanes[lane])
    this.known.delete(lane)
    this.known.set(lane, known)
    if (this.known.size > LANES_KEPT) this.known.delete(this.known.keys().next().value!)
    return known
  }

  infoOf = (c: Car): CarInfo => ({ id: c.id, look: c.look, x: round(c.x), y: round(c.y), z: round(c.z), facing: round(c.facing), tilt: round(c.tilt), v: round(c.v), harm: { ...c.harm, health: Math.ceil(c.harm.health), burnS: round(c.harm.burnS), ...(c.harm.dents && { dents: c.harm.dents.map(round) }) } })

  tick(dt: number, night: boolean) {
    this.time += dt
    const all = this.host.people()
    const people = all.filter((p) => !p.isDriving)
    const players = [...all.filter((p) => !p.isFolk), ...this.host.lying()]
    const farOf = (p: { x: number; z: number }) => Math.min(...players.map((q) => Math.hypot(q.x - p.x, q.z - p.z)))
    for (const c of [...this.all.values()]) if (farOf(c) > (c.harm.isWreck ? WRECK_GO_R : GO_R) || ((c.way.length || c.harm.driver === 'machine') && c.stuckS > GONE_S && farOf(c) > COME_R[0])) this.drop(c)
    this.come(players, farOf, night)
    this.setOut(all, farOf)
    const robots = [...this.host.robots()]
    for (const c of [...this.all.values()]) {
      if (c.harm.burnS) this.burn(c, dt)
      if (c.harm.driver === 'in') this.mind(c, people)
      const isTaxi = c.harm.driver === 'machine' && this.powerOf(c) > 0
      if (isTaxi) this.watchFor(c, all)
      if (isDriven(c.harm) && c.way.length && this.time >= c.thinkAt) (c.thinkAt = this.time + THINK_EVERY_S), this.think(c, people, robots, night)
      // (Moved by whoever is at its wheel.)
      const isPlayers = c.harm.driver === 'player'
      if (isPlayers) c.budget = Math.min(BUDGET_MAX, c.budget + budgetV(c.look) * dt), this.time - c.toldAt > SILENT_S && (c.v = 0)
      if (isBike(c.look)) {
        if (!isPlayers) this.lie(c, dt)
        this.meetRiding(c, people, robots)
        continue
      }
      if (isTaxi && !c.way.length) this.prowl(c, all, dt), this.meet(c, people, robots)
      else if (!isPlayers && !this.move(c, dt)) this.drop(c)
      else this.drag(c, dt), this.meet(c, people, robots)
      this.knockOver(c, all)
      const does = isTaxi && newsOf(c, this.time)
      if (does) this.host.tell({ t: 'taxi', id: c.id, does })
    }
    this.tellHarm()
  }
  private drop(c: Car) {
    this.letGo(c)
    if (c.harm.driver === 'machine' && !c.harm.isWreck) this.hush(c, QUIET_S.gone)
    this.all.delete(c.id)
    if (c.stand) this.out.delete(c.stand)
    this.host.tell({ t: 'carGone', id: c.id })
  }

  // ── Coming ──

  private come(people: { x: number; z: number }[], farOf: (p: { x: number; z: number }) => number, night: boolean) {
    const { rnd } = this.host
    if (this.time < this.comeAt || this.carsNow().length >= CARS_MAX) return
    this.comeAt = this.time + COME_EVERY_S * (0.5 + rnd())
    for (const p of people) {
      let n = 0
      for (const c of this.all.values()) if (isDriven(c.harm) && !c.harm.flat && Math.hypot(c.x - p.x, c.z - p.z) < GO_R) n++
      if (n >= ROUND[night ? 1 : 0]) continue
      // Any place on a lane out of sight; of a few, the one that leads nearest to them.
      const about = linesOf(this.lanes).near(p.x, p.z, COME_R[1])
      let best: { lane: number; i: number; near: number } | null = null
      for (let tries = 0, found = 0; about.length && tries < 400 && found < 4; tries++) {
        const lane = about[Math.floor(rnd() * about.length)]
        const i = Math.floor(rnd() * this.dots(lane).length)
        const at = this.dots(lane)[i]
        // (Nor where it would leave the area at once.)
        if (!this.lanes[lane].to.length && this.dots(lane).length - i < GO_ON) continue
        if (this.lanes[lane].isTurn || Math.hypot(at.x - p.x, at.z - p.z) > COME_R[1] || farOf(at) < COME_R[0]) continue
        found++
        if (this.carsNow().some((c) => Math.hypot(c.x - at.x, c.z - at.z) < APART)) continue
        // (Nor on a wreck, or so near before one that it could not get round it.)
        if (!this.isClear(lane, i)) continue
        const to = this.dots(lane)[Math.min(this.dots(lane).length - 1, i + 1)]
        const from = this.dots(lane)[Math.max(0, i - 1)]
        const near = ((to.x - from.x) * (p.x - at.x) + (to.z - from.z) * (p.z - at.z)) / Math.hypot(p.x - at.x, p.z - at.z)
        if (!best || near > best.near) best = { lane, i, near }
      }
      if (best) this.add(best.lane, best.i, this.isTaxiDue(p) && rnd() < TAXI_SHARE ? TAXIS[Math.floor(rnd() * TAXIS.length)] : undefined)
    }
  }
  private isTaxiDue(p: { x: number; z: number }) {
    this.quiet = this.quiet.filter(({ until }) => until > this.time)
    const isNear = (q: { x: number; z: number }) => Math.hypot(q.x - p.x, q.z - p.z) < TAXI_APART
    return this.host.hasTaxis() && !this.quiet.some(isNear) && ![...this.all.values()].some((c) => c.harm.driver === 'machine' && isNear(c))
  }
  /** One comes along the nearest lane there is so far from them (from the dev panel). */
  callTaxi(p: { x: number; z: number }, look: number) {
    let best: { lane: number; i: number; far: number } | null = null
    for (const lane of linesOf(this.lanes).near(p.x, p.z, CALLED_R[1]))
      if (this.lanes[lane].to.length)
        for (const [i, d] of this.dots(lane).entries()) {
          const far = Math.hypot(d.x - p.x, d.z - p.z)
          if (far > CALLED_R[0] && far < (best?.far ?? CALLED_R[1]) && this.isClear(lane, i)) best = { lane, i, far }
        }
    return best && this.add(best.lane, best.i, look)
  }
  private hush({ x, z }: Car, s: number) {
    this.quiet.push({ x, z, until: this.time + s })
  }
  /** Nothing stands on a lane about the i-th of its places, and for a way on. */
  private isClear(lane: number, i: number) {
    const grid = this.host.grid()
    const from = Math.max(0, i - 3)
    let was = laneAt(grid, this.lanes, this.dots, lane, from)
    return this.dots(lane).slice(from, i + CLEAR_AHEAD).every(({ x, z }) => {
      const floor = grid.floorUnder(x, z, was + 1.1)
      const isStep = Math.abs(floor - was) > KERB
      was = floor
      return !isStep && !grid.isBlocked(x - CAR_W / 2, floor + KERB, z - CAR_W / 2, x + CAR_W / 2, floor + 1.4, z + CAR_W / 2)
    })
  }
  /** All but those on two wheels. */
  private carsNow = () => [...this.all.values()].filter((c) => !isBike(c.look))

  // ── On two wheels ──

  /** Those that are out, by where they stand; and those ridden off, until when none is there again. */
  private out = new Set<string>()
  private emptyUntil = new Map<string, number>()
  private stands = new Map<string, BikeStand[]>()
  private lookedAt = new Map<string, { x: number; z: number; /** They have only just come there, and not all that stands about them is out yet. */ isNew: boolean }>()
  private standsAt = 0
  private lookIn(key: string, i: number, k: number) {
    const lines = linesOf(this.lanes)
    const found = standsIn(i, k, { grid: this.host.grid(), near: (x, z, r) => lines.near(x, z, r), dots: this.dots, isTurn: (lane) => !!this.lanes[lane].isTurn, farOf: (x, z) => farOfLane(x, z, this.lanes) })
    if (this.stands.size >= STANDS_KEPT) this.stands.delete(this.stands.keys().next().value!)
    this.stands.set(key, found)
    return found
  }
  /** What stands about each player is there before they see the place. */
  private setOut(people: Walking[], farOf: (p: { x: number; z: number }) => number) {
    if (!this.host.hasBikes?.() || this.time < this.standsAt) return
    this.standsAt = this.time + STANDS_EVERY_S
    // (Looking in a square has its land made, if no one was there yet: one a turn, or the world would halt as someone comes.)
    let isLooked = false
    for (const [key, until] of this.emptyUntil) if (until < this.time) this.emptyUntil.delete(key)
    const players = people.filter((p) => !p.isFolk)
    for (const id of [...this.lookedAt.keys()]) if (!players.some((p) => p.id === id)) this.lookedAt.delete(id)
    const n = [...this.all.values()].filter((c) => isBike(c.look)).length
    let room = BIKES_MAX - n
    for (const p of players) {
      const was = this.lookedAt.get(p.id)
      const isNew = !was || was.isNew || Math.hypot(was.x - p.x, was.z - p.z) > JUST_COME
      let isAll = true
      const [i0, i1, k0, k1] = [p.x - STANDS_R[1], p.x + STANDS_R[1], p.z - STANDS_R[1], p.z + STANDS_R[1]].map((v) => Math.floor(v / STANDS_SIDE))
      for (let i = i0; i <= i1; i++)
        for (let k = k0; k <= k1; k++) {
          const key = `${i}/${k}`
          const stands = this.stands.get(key) ?? (isLooked ? null : ((isLooked = true), this.lookIn(key, i, k)))
          if (!stands) isAll = false
          for (const s of stands ?? []) {
            if (room <= 0 || this.out.has(s.key) || this.emptyUntil.has(s.key) || Math.hypot(s.x - p.x, s.z - p.z) > STANDS_R[1]) continue
            if ((!isNew && farOf(s) < STANDS_R[0]) || !isRoomFor(this.host.grid(), s)) continue
            this.park(s.kind, s, s.left).stand = s.key
            this.out.add(s.key)
            room--
          }
        }
      this.lookedAt.set(p.id, { x: p.x, z: p.z, isNew: isNew && !isAll })
      if (!isAll) this.standsAt = this.time
    }
  }
  /** One left standing there. */
  park(kind: BikeKind, { x, y, z, facing }: { x: number; y: number; z: number; facing: number }, left: number): Car {
    const look = bikeLook(kind, Math.floor(this.host.rnd() * PAINTS))
    const c: Car = { ...this.made(look), x, y, z, facing, harm: { ...unharmed(look), driver: 'out' }, fuel: left }
    this.all.set(c.id, c)
    this.host.tell({ t: 'car', car: this.infoOf(c) })
    return c
  }
  /** It is no longer as it was left: none stands there again for a while. */
  private takeOff(c: Car) {
    if (!c.stand) return
    this.out.delete(c.stand)
    this.emptyUntil.set(c.stand, this.time + STANDS.againMin * 60)
    delete c.stand
  }
  /** With no one on it: it rolls on, or, on its side, slides to a stop. */
  private lie(c: Car, dt: number) {
    if (!c.slide) return void this.roll(c, dt)
    const v = Math.hypot(c.slide.x, c.slide.z)
    const to = { x: c.x + c.slide.x * dt, z: c.z + c.slide.z * dt }
    const grid = this.host.grid()
    const floor = grid.floorUnder(to.x, to.z, c.y + KERB)
    const isShut = !isInside(Math.floor(to.x), 0, Math.floor(to.z)) || grid.isBlocked(to.x - BODY_R, floor + 0.2, to.z - BODY_R, to.x + BODY_R, floor + 0.8, to.z + BODY_R)
    if (isShut || v < SLIDE * dt) return void delete c.slide
    Object.assign(c, to, { y: Math.max(floor, c.y - 6 * dt), facing: c.facing + v * dt * 0.25 })
    const k = 1 - (SLIDE * dt) / v
    c.slide = { x: c.slide.x * k, z: c.slide.z * k }
  }
  /** Over it goes, off that way so fast; whoever rode it is thrown by whoever tells of it. */
  private topple(c: Car, x: number, z: number) {
    this.takeOff(c)
    c.harm.isFallen = true
    c.v = 0
    c.slide = { x, z }
    this.harmed.set(c, { x: c.x, y: c.y + 0.3, z: c.z })
  }
  /** A car goes over what is on two wheels: that is knocked aside, and its rider run into as anyone else is. */
  private knockOver(c: Car, all: Walking[]) {
    const v = Math.abs(c.v)
    if (v < 0.3) return
    for (const o of this.all.values()) {
      if (!isBike(o.look) || Math.abs(o.x - c.x) > CAR_L || Math.abs(o.z - c.z) > CAR_L) continue
      const at = deepIn(c, o)
      if (!at.deep) continue
      const rider = o.harm.who && all.find((p) => p.id === o.harm.who)
      if (rider && rider.isSpared) continue
      const way = Math.sign(c.v)
      const went = { x: Math.sin(c.facing) * way * v, z: Math.cos(c.facing) * way * v }
      // (Out of its way at once, or it would be struck again and again.)
      const grid = this.host.grid()
      const [x, z] = [o.x + at.x * at.deep, o.z + at.z * at.deep]
      if (isInside(Math.floor(x), 0, Math.floor(z)) && !grid.isBlocked(x - BODY_R, o.y + KERB, z - BODY_R, x + BODY_R, o.y + 1, z + BODY_R)) (o.x = x), (o.z = z)
      if (v < RAM.from || (c.struck.get(-o.id) ?? -Infinity) > this.time - STRUCK_S) continue
      c.struck.set(-o.id, this.time)
      const by = c.harm.who ?? null
      this.host.tell({ t: 'ram', car: c.id, x: round(o.x), y: round(o.y), z: round(o.z), v: round(v) })
      this.topple(o, went.x * SENT_K + at.x * 2, went.z * SENT_K + at.z * 2)
      this.wear(o, ramHarm(v) * 2, { x: o.x, y: o.y + 0.5, z: o.z }, by)
      if (rider) {
        this.host.ram(rider.id, ramHarmTo(v), { x: went.x * 0.55 + at.x * 4, z: went.z * 0.55 + at.z * 4 }, Math.max(1, this.downFor(v)), by)
        if (rider.id === c.hunt.who) giveUp(c, this.time)
      }
      this.wear(c, ramHarm(v) * RAM_COST * 0.6, o, null)
      c.v *= BIKES[bikeOf(o.look)!].goesBy === 'fuel' ? 0.8 : 0.92
    }
  }
  /** What one on two wheels rides into; none is on it, and it keeps robots only from walking through it. */
  private meetRiding(c: Car, people: Walking[], robots: Robot[]) {
    if (c.harm.isFallen) return
    const v = Math.abs(c.v)
    const { who } = c.harm
    const way = c.v < 0 ? -1 : 1
    const [sin, cos] = [Math.sin(c.facing) * way, Math.cos(c.facing) * way]
    const canStrike = (id: string | number) => (c.struck.get(id) ?? -Infinity) < this.time - STRUCK_S
    const isBefore = (p: { x: number; z: number }) => (p.x - c.x) * sin + (p.z - c.z) * cos > 0
    const hits = BIKES[bikeOf(c.look)!].goesBy === 'fuel' ? BIKE_HITS.fuel : BIKE_HITS.other
    /** One of them struck; how heavy they are. */
    const strikes = (p: { id: string | number; x: number; y: number; z: number }, mass: number) => {
      c.struck.set(p.id, this.time)
      this.host.tell({ t: 'ram', car: c.id, x: round(p.x), y: round(p.y), z: round(p.z), v: round(v * hits) })
      this.wear(c, ramHarm(v) * RAM_COST * mass, p, null)
      const side = (p.x - c.x) * cos - (p.z - c.z) * sin < 0 ? -1 : 1
      const push = { x: sin * v * 0.4 + cos * side * 2.4, z: cos * v * 0.4 - sin * side * 2.4 }
      if (who && v > RIDING.throwV && mass >= BIKE_STOPS_MASS) this.throwOff(c, v * 0.7)
      else c.v *= 0.7
      return push
    }
    for (const z of robots) {
      if (z.health <= 0 || z.under !== null || Math.abs(z.x - c.x) > 2.5 || Math.abs(z.z - c.z) > 2.5) continue
      const { h, mass } = robotOf(z.kind)
      const isLying = z.downS > 0 || h < 1
      const out = outOfCar(z, BODY_R, isLying ? LYING_H : h, c, 0.9)
      if (!out) continue
      if (v > RAM.from && isBefore(z)) {
        if (!canStrike(z.id)) continue
        const isDown = (v * hits * 1.6) / mass >= DOWN.v
        const push = strikes(z, isLying ? mass * 0.4 : mass)
        this.host.knock(z, ramHarmToRobot(v, isLying) * hits, push, isDown || isLying ? this.downFor(v * hits) : 0, who ?? null)
        if (!c.harm.who) return
      } else if (!who) this.host.shove(z, out.x, out.z)
    }
    for (const p of people) {
      if (!who || p.isSpared || p.isUnder || v < RAM.from || !isBefore(p) || !canStrike(p.id) || !outOfCar(p, BODY_R, p.isLying ? LYING_H : 1.7, c, 0.9)) continue
      const push = strikes(p, p.isLying ? 0.4 : 1)
      this.host.ram(p.id, ramHarmTo(v, p.isLying) * hits, push, v * hits * 1.6 >= DOWN.v ? this.downFor(v * hits) : 0, who)
      if (!c.harm.who) return
    }
    if (c.struck.size > 20) for (const [id, at] of c.struck) if (at < this.time - STRUCK_S) c.struck.delete(id)
  }
  /** Its rider flies on, and it falls. */
  private throwOff(c: Car, v: number) {
    const { who } = c.harm
    const way = c.v < 0 ? -1 : 1
    const [x, z] = [Math.sin(c.facing) * way, Math.cos(c.facing) * way]
    if (who) this.host.ram(who, leapHarm(v), { x: x * v * 0.6, z: z * v * 0.6 }, 1 + v * 0.06, null)
    this.topple(c, x * v * 0.35, z * v * 0.35)
  }

  /** One of that look, nowhere yet. */
  private made(look: number): Car {
    const { rnd } = this.host
    return { id: this.ids++, look, x: 0, z: 0, y: 0, facing: 0, tilt: 0, v: 0, way: [], lane: -1, s: 0, side: 0, sideTo: 0, sideV: 0, vTo: 0, thinkAt: 0, temper: 'calm', mindedAt: -Infinity, honksLeft: 0, honkAt: 0, stuckS: 0, seen: new Map(), reactS: REACT_S[0] + (REACT_S[1] - REACT_S[0]) * rnd(), struck: new Map(), under: null, haltUntil: 0, harm: unharmed(look), panes: PANES.map(() => PANE_HEALTH), driverHealth: DRIVER_HEALTH, flatAt: 0, litBy: null, fright: null, scares: 0, fuel: 1, trunk: {}, budget: 0, toldAt: 0, backUntil: -Infinity, struckAt: -Infinity, hunt: calm() }
  }
  /** One on a lane, at the i-th of its places, going as fast as it is driven there; `taxi`: which of the machines' it is, if one. */
  add(lane: number, i = 0, taxi?: number): Car {
    const { rnd } = this.host
    const isTaxi = taxi !== undefined
    const look = taxi ?? Math.floor(rnd() * BODIES) + BODIES * (rnd() < 0.55 ? 0 : Math.floor(rnd() * LOADS))
    const way = this.dots(lane).slice(i).map((d, k) => ({ ...d, at: k * DOT }))
    const { x, z, v } = way[0]
    const c: Car = { ...this.made(look), x, z, y: laneAt(this.host.grid(), this.lanes, this.dots, lane, i), v, way, lane, vTo: v, temper: isTaxi ? 'calm' : this.temper(), harm: isTaxi ? { ...unharmed(look), driver: 'machine' } : unharmed(look), fuel: FUEL[0] + (FUEL[1] - FUEL[0]) * rnd() }
    this.measure(c.way, 0)
    this.goOn(c)
    this.place(c)
    this.all.set(c.id, c)
    this.host.tell({ t: 'car', car: this.infoOf(c) })
    return c
  }
  private temper(): Temper {
    let k = this.host.rnd()
    return (Object.keys(TEMPERS) as Temper[]).find((t) => (k -= TEMPERS[t].share) < 0) ?? 'plain'
  }
  /** How far along each place of a way is, from the i-th on. */
  private measure(way: Dot[], i: number) {
    for (let k = Math.max(1, i); k < way.length; k++) way[k].at = way[k - 1].at + Math.hypot(way[k].x - way[k - 1].x, way[k].z - way[k - 1].z)
  }
  /** Its way made longer, into one lane after another. */
  private goOn(c: Car) {
    while (c.way.at(-1)!.at < c.s + AHEAD) {
      const { to } = this.lanes[c.lane]
      if (!to.length) return
      // (Straight on rather than round a corner.)
      const weights = to.map((j) => this.lanes[j].v ** 1.5)
      let k = this.host.rnd() * weights.reduce((a, b) => a + b)
      c.lane = to[weights.findIndex((w) => (k -= w) < 0)] ?? to[0]
      const n = c.way.length
      for (const d of this.dots(c.lane).slice(1)) c.way.push({ ...d, at: 0 })
      this.measure(c.way, n)
    }
  }

  // ── Which way, and how fast ──

  private think(c: Car, people: Walking[], robots: Robot[], night: boolean) {
    const grid = this.host.grid()
    const sight = clamp((c.v * c.v) / (2 * BRAKE) + c.v * 1.3 + 7, 14, 42)
    const from = c.way.findIndex((d) => d.at >= c.s)
    if (from < 0) return
    const dots: Dot[] = []
    for (let i = from; i < c.way.length && c.way[i].at < c.s + sight; i++) dots.push(c.way[i])
    if (dots.length < 2) return void (c.vTo = c.way.at(-1)!.v)
    const wayAt = (i: number) => {
      const [a, b] = [dots[Math.max(0, i - 1)], dots[Math.min(dots.length - 1, i + 1)]]
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1
      return { x: (b.x - a.x) / l, z: (b.z - a.z) / l }
    }
    /** Where something is along its way: how far ahead of its middle, how far to the right of its lane, and which way it leads there. */
    const placed = (p: { x: number; y: number; z: number }) => {
      if (Math.hypot(p.x - c.x, p.z - c.z) > sight + 4 || Math.abs(p.y - c.y) > 3.5) return null
      let best = 0
      let near = Infinity
      dots.forEach((d, i) => {
        const far = (d.x - p.x) ** 2 + (d.z - p.z) ** 2
        if (far < near) (near = far), (best = i)
      })
      const w = wayAt(best)
      const [dx, dz] = [p.x - dots[best].x, p.z - dots[best].z]
      return { ahead: dots[best].at - c.s + dx * w.x + dz * w.z, off: dz * w.x - dx * w.z, way: w }
    }
    const found = <X extends { x: number; y: number; z: number }>(all: Iterable<X>, behind = CAR_L / 2) => {
      const near: { it: X; ahead: number; off: number; way: { x: number; z: number } }[] = []
      for (const it of all) {
        const p = placed(it)
        if (p && p.ahead > -behind && p.ahead < sight + 2 && Math.abs(p.off) < 6) near.push({ it, ...p })
      }
      return near
    }
    // (Only those its driver has had before them for a moment.)
    const before = new Map<string | number, number>()
    const noticed = <X extends { it: { id: string | number }; ahead: number }>(all: X[]) =>
      all.filter(({ it: { id }, ahead }) => {
        if (ahead > SEE_R[night ? 1 : 0]) return false
        const since = c.seen.get(id) ?? this.time
        before.set(id, since)
        return this.time - since >= c.reactS
      })
    const [allMob, allWalking] = [found(robots), found(people)]
    const [mob, walking] = [noticed(allMob), noticed(allWalking)]
    c.seen = before
    const isLetThrough = c.stuckS > JAM_S
    /** Those beside it, and how near their middles come to its own as it moves over to them. */
    const beside: { off: number; wide: number }[] = []
    const cars = found(this.others(c), CAR_L * 1.2).flatMap(({ it, ahead, off, way }) => {
      const [itsW, itsL] = isBike(it.look) ? [sizeOf(it.look).w, sizeOf(it.look).l] : [CAR_W, CAR_L]
      const along = Math.sin(it.facing) * way.x + Math.cos(it.facing) * way.z
      const wide = CAR_W / 2 + Math.abs(along) * (itsW / 2) + (1 - Math.abs(along)) * (itsL / 2)
      const long = CAR_L / 2 + (1 - Math.abs(along)) * (itsW / 2) + Math.abs(along) * (itsL / 2)
      // (Its nose is before its middle, and its back is not past them until all of it is.)
      if (Math.abs(ahead) < long + BESIDE) beside.push({ off, wide })
      if (ahead < 0.5) return []
      // (Whoever crosses its way goes on: which of the two waits is told below.)
      if (Math.abs(along) < 0.75 && it.way.length && it.v > 1) return []
      return [{ off, wide, free: ahead - long, v: along > 0.5 ? it.v * along : 0, isOncoming: along < -0.5 }]
    })
    /** How far it may go `side` of its lane: before it meets a robot, or another car (going so fast), or whoever walks there. */
    const freeOf = (side: number) => {
      let robot = Infinity
      let person = Infinity
      let car = { free: Infinity, v: 0 }
      const reach = CAR_W / 2 + BODY_R
      for (const m of mob) if (Math.abs(m.off - side) < reach + ROOM) robot = Math.min(robot, m.ahead - CAR_L / 2 - BODY_R)
      for (const w of walking) if (Math.abs(w.off - side) < reach + ROOM) person = Math.min(person, w.ahead - CAR_L / 2 - BODY_R)
      for (const o of cars) {
        if (Math.abs(o.off - side) > o.wide + 0.25) continue
        // (One that comes the other way: each has half of what is between.)
        const free = o.isOncoming ? o.free / 2 - 2 : o.free
        if (free + o.v < car.free + car.v) car = { free, v: o.v }
      }
      return { robot, person, car }
    }
    /** How far there is room for it there: nothing stands in the way, and it is no more than a kerb up or down. */
    const roomOf = (side: number, most: number) => {
      let y = c.y
      for (let i = 0; i < dots.length && dots[i].at - c.s < most; i += 2) {
        const w = wayAt(i)
        const [x, z] = [dots[i].x - w.z * side, dots[i].z + w.x * side]
        if (!isInside(Math.floor(x), 0, Math.floor(z))) return dots[i].at - c.s
        const floor = grid.floorUnder(x, z, y + KERB)
        if (y - floor > KERB || grid.isBlocked(x - CAR_W / 2, floor + KERB, z - CAR_W / 2, x + CAR_W / 2, floor + 1.4, z + CAR_W / 2)) return dots[i].at - c.s - CAR_L / 2
        y = floor
      }
      return Infinity
    }
    let best = { side: c.sideTo, score: -Infinity, free: freeOf(0) }
    for (const side of SIDES) {
      const free = freeOf(side)
      let far = Math.min(sight, free.robot, free.person, free.car.free + free.car.v * 2)
      const cost = Math.abs(side) * 1.6 + Math.abs(side - c.sideTo) * 1.6
      if (far - cost <= best.score) continue
      far = Math.min(far, roomOf(side, far + CAR_L))
      if (far - cost > best.score) best = { side, score: far - cost, free }
      if (!side && !c.sideTo && far >= sight) break
    }
    c.sideTo = best.side
    // (As it moves over it still has before it what is where it is now.)
    const now = Math.abs(best.side - c.side) > 0.5 ? freeOf(c.side) : best.free
    const { free } = best
    const stop = (far: number) => Math.sqrt(2 * BRAKE * 0.7 * Math.max(0, far - GAP))
    const through = Math.max(PUSH_V, dots[0].v * THROUGH_K)
    const does = c.fright?.does
    const isFast = does === 'ram' || does === 'bolt'
    let v = Math.min(isFast ? Math.max(FAST_V, dots[0].v * FAST_K) : Math.max(through, stop(free.robot)), free.car.v + stop(free.car.free), now.car.v + stop(now.car.free))
    // (Where its way meets another's, the one there later waits before the place; long stood, it goes once it is free.)
    if (!isLetThrough)
      for (const o of this.all.values()) {
        if (o === c || !o.way.length || !isDriven(o.harm) || Math.abs(o.y - c.y) > 3.5 || Math.hypot(o.x - c.x, o.z - c.z) > MEET_AHEAD * 1.5) continue
        const met = o.id < c.id ? meetingOf(o, c) : meetingOf(c, o)
        if (!met) continue
        const [own, theirs] = o.id < c.id ? [met[1], met[0]] : met
        // (One behind the other, the one in front is only followed.)
        const isInLine = Math.min(own, theirs) < CAR_L && Math.cos(o.facing - c.facing) > 0.75
        if (!isInLine && this.firstOf(c, o, own, theirs) !== c) v = Math.min(v, stop(own - CAR_L / 2))
      }
    // (What stands before it where it is now, a wreck: it slows until it is past the side of it.)
    const aside = Math.abs(best.side - c.side)
    if (aside > 0.2) v = Math.min(v, Math.sqrt(SLOW_V ** 2 + 2 * BRAKE * 0.6 * Math.max(0, roomOf(c.side, sight) - GAP - aside / (OVER_SLOW_K * 0.8))))
    // (And where its new place ends too, to move over once more.)
    v = Math.min(v, Math.sqrt(SLOW_V ** 2 + 2 * BRAKE * 0.6 * Math.max(0, roomOf(best.side, sight) - GAP - 2)))
    // (At them, as far over as they are.)
    const mark = does === 'ram' && allWalking.find((w) => w.it.id === c.fright!.by && w.ahead > 0)
    if (mark) c.sideTo = clamp(mark.off, -RAM_SIDE, RAM_SIDE)
    // (No farther over than whoever is beside it leaves room for.)
    for (const o of beside) {
      const [way, room] = [Math.sign(o.off - c.side), Math.max(0, Math.abs(o.off - c.side) - o.wide - BESIDE)]
      if ((c.sideTo - c.side) * way > room) c.sideTo = c.side + way * room
    }
    for (const d of dots) v = Math.min(v, Math.sqrt((d.v * (isFast && d.v > 6 ? FAST_K : 1)) ** 2 + 2 * BEND_BRAKE * Math.max(0, d.at - c.s)))
    c.vTo = this.time < c.haltUntil || (does && !isFast) ? 0 : this.backsOff(c) ? -BACK_V : v * (c.under ? DRAG_PACE : 1)
    // (An angry one sounds the horn as soon as anyone can be seen at all.)
    const inWay = (all: { ahead: number; off: number }[]) => Math.min(...all.filter((p) => p.ahead > 0 && Math.abs(p.off - c.side) < CAR_W / 2 + BODY_R + ROOM).map((p) => p.ahead - CAR_L / 2))
    const { isWild } = TEMPERS[c.temper]
    const { car } = freeOf(c.side)
    this.honk(c, Math.min(inWay(allWalking), isWild ? inWay(allMob) : Infinity, isWild && car.v < CRAWL_V && car.free < CRAWL_R ? car.free : Infinity))
  }
  /** Which of two whose ways meet goes first, so far from there: told once, and kept to for as long as they do. */
  private firsts = new Map<string, { first: Car; at: number }>()
  private firstOf(c: Car, o: Car, own: number, theirs: number) {
    const key = c.id < o.id ? `${c.id}/${o.id}` : `${o.id}/${c.id}`
    const known = this.firsts.get(key)
    const first = known && this.time - known.at < KEPT_S ? known.first : goesFirst(c, o, [own, theirs]) ? c : o
    this.firsts.set(key, { first, at: this.time })
    if (this.firsts.size > CARS_MAX * 8) for (const [k, { at }] of this.firsts) if (this.time - at > KEPT_S) this.firsts.delete(k)
    return first
  }
  /** Nose to another that is not going its way, or not going at all, and long stood: it backs off a little, for room to go round. */
  private backsOff(c: Car) {
    if (this.time < c.backUntil) return true
    if (c.stuckS < BACK_AFTER_S || this.time < c.backUntil + BACK_AFTER_S) return false
    const [sin, cos] = [Math.sin(c.facing), Math.cos(c.facing)]
    const isShut = this.others(c).some((o) => !isBike(o.look) && (o.x - c.x) * sin + (o.z - c.z) * cos > 0 && (Math.cos(o.facing - c.facing) < 0.75 || !o.way.length || c.stuckS > JAM_S) && deepIn({ ...c, x: c.x + sin * GAP * 1.5, z: c.z + cos * GAP * 1.5 }, o).deep)
    if (isShut) c.backUntil = this.time + BACK_S[0] + (BACK_S[1] - BACK_S[0]) * this.host.rnd()
    return isShut
  }
  // ── Frightened ──

  /** Whether it goes no farther. */
  private isDone = (c: Car) => !!c.harm.flat || !!c.harm.burnS
  /** Its driver is held up by someone, or shot at; or (null) it goes no farther. */
  private frighten(c: Car, by: string | null, isShot: boolean) {
    if (c.harm.driver !== 'in') return
    const { rnd } = this.host
    c.fright ??= { by, at: this.time + FRIGHT_S[0] + (FRIGHT_S[1] - FRIGHT_S[0]) * rnd(), does: null, until: 0, aimedAt: this.time, isShot }
    c.fright.by = by ?? c.fright.by
    c.fright.aimedAt = this.time
    c.fright.isShot ||= isShot
    c.thinkAt = Math.min(c.thinkAt, this.time + 0.1)
  }
  /** Someone has a gun on whoever drives it. */
  aimedAt(id: number, by: string) {
    const c = this.all.get(id)
    if (c) this.frighten(c, by, false)
  }
  private reactionOf(c: Car, { by, isShot }: Fright): Reaction {
    const { rnd } = this.host
    const isDone = this.isDone(c)
    const often = { ...REACTIONS[c.temper] }
    if (isDone) often.ram = often.bolt = 0
    // (No one sits in a fire; shot at, or held up again, fewer sit still.)
    if (c.harm.burnS) (often.halt = 0), (often.leave ||= 1)
    else if (isShot || c.scares) often.halt *= 0.35
    if (!by) often.leave += often.fight, (often.fight = 0)
    let at = rnd() * Object.values(often).reduce((a, b) => a + b)
    return (Object.keys(often) as Reaction[]).find((k) => (at -= often[k]) < 0) ?? 'leave'
  }
  private mind(c: Car, people: Walking[]) {
    if (!c.fright && this.isDone(c) && c.v < LEAP_V) this.frighten(c, null, false)
    const f = c.fright
    if (!f) return
    const { rnd } = this.host
    if (!f.does) {
      if (this.time < f.at) return
      f.does = this.reactionOf(c, f)
      f.until = this.time + (f.does === 'halt' ? SIT_S[0] + (SIT_S[1] - SIT_S[0]) * rnd() : FAST_S)
    }
    if (c.harm.burnS && f.does === 'halt') f.does = 'leave'
    const who = people.find((p) => p.id === f.by)
    const { along = 0, across = 0 } = who ? ofCar(c, who) : {}
    const far = who ? Math.hypot(along, across) : Infinity
    if (f.does === 'halt') {
      if (this.time < f.aimedAt + AIMED_S && far < PULL_R && c.v < LEAVE_V) f.does = 'leave'
      else if (this.time > Math.max(f.until, f.aimedAt + SIT_S[0]) && !this.isDone(c)) (c.fright = null), c.scares++
    } else if (f.does === 'ram' || f.does === 'bolt') {
      if (this.isDone(c)) f.does = null
      // (Past them, it is only away.)
      else if (f.does === 'ram' && along < -CAR_L / 2) f.does = 'bolt'
      if (this.time > f.until) (c.fright = null), c.scares++
    } else if (c.v < (c.harm.burnS ? LEAP_V : LEAVE_V)) {
      const mood = f.does === 'fight' && who ? 'fights' : 'flees'
      c.fright = null
      c.harm.driver = 'out'
      c.honksLeft = 0
      this.harmed.set(c, { x: c.x, y: c.y + 0.8, z: c.z })
      this.host.out(c, mood, f.by)
    }
  }
  /** Sounds its horn, or not, as its driver is, at what is before it so far off. */
  private honk(c: Car, far: number) {
    const { rnd } = this.host
    const { r, chance, n, long, restS, isWild } = TEMPERS[c.temper]
    if (far > r) {
      c.honksLeft = 0
      return
    }
    // (Its mind is made up once about what it goes round, though that is out of its way for a moment.)
    const isNew = this.time - c.mindedAt > MIND_S
    c.mindedAt = this.time
    if (!c.honksLeft && (isNew || (isWild && this.time >= c.honkAt + restS))) {
      if (rnd() < chance) c.honksLeft = n[0] + Math.floor(rnd() * (n[1] - n[0] + 1))
    }
    if (!c.honksLeft || this.time < c.honkAt) return
    const isLong = rnd() < long
    c.honksLeft--
    c.honkAt = this.time + PRESS_S[isLong ? 1 : 0] * (0.8 + rnd() * 0.5)
    this.host.tell({ t: 'honk', id: c.id, isLong })
  }

  // ── On its way ──

  /** Where it is by its way; whether it still has one. */
  private place(c: Car) {
    const at = (s: number) => {
      const next = c.way.findIndex((d) => d.at >= s)
      const i = next < 0 ? c.way.length - 1 : Math.max(1, next)
      const [a, b] = [c.way[i - 1], c.way[i]]
      const k = clamp((s - a.at) / (b.at - a.at || 1), 0, 1)
      return { x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k }
    }
    const [p, front, back] = [at(c.s), at(Math.min(c.s + AXLE, c.way.at(-1)!.at)), at(Math.max(c.s - AXLE, c.way[0].at))]
    const l = Math.hypot(front.x - back.x, front.z - back.z)
    const [wx, wz] = l > 0.01 ? [(front.x - back.x) / l, (front.z - back.z) / l] : [Math.sin(c.facing), Math.cos(c.facing)]
    c.x = p.x - wz * c.side
    c.z = p.z + wx * c.side
    // (Its nose goes with it as it moves over.)
    const lean = clamp(c.sideV / Math.max(3, c.v), -0.35, 0.35)
    c.facing = Math.atan2(wx - wz * lean, wz + wx * lean)
  }
  /** Cars are solid: it goes no deeper into another than it was; along its side it goes on, into it it does not. */
  private keepOut(c: Car, was: Pick<Car, 's' | 'side' | 'x' | 'z' | 'facing'>) {
    const others = this.others(c).filter((o) => !isBike(o.look) && Math.abs(o.x - c.x) < CAR_L * 1.5 && Math.abs(o.z - c.z) < CAR_L * 1.5)
    const met = () => {
      for (const o of others) {
        const at = deepIn(c, o)
        if (at.deep && at.deep > deepIn({ ...c, ...was }, o).deep + 1e-6) return { o, at }
      }
    }
    if (!met()) return
    Object.assign(c, { side: was.side, sideV: 0 })
    this.place(c)
    const hit = met()
    if (!hit) return
    // (How fast the two of them came together.)
    const { o, at } = hit
    const v = (Math.sin(c.facing) * c.v - Math.sin(o.facing) * o.v) * at.x + (Math.cos(c.facing) * c.v - Math.cos(o.facing) * o.v) * at.z
    Object.assign(c, was)
    this.crash(c, Math.max(0, v), o.id, null)
    c.v = 0
  }
  private move(c: Car, dt: number) {
    if (!c.way.length) return this.roll(c, dt)
    // (Its driver brakes; what no longer goes only rolls to a stop.)
    const power = this.powerOf(c)
    const isFast = c.fright?.does === 'ram' || c.fright?.does === 'bolt'
    const most = (isFast ? Math.max(FAST_V, c.way[0].v * FAST_K) : c.way[0].v) * power
    c.v = c.vTo > most && c.v > most ? Math.max(most, c.v - COAST * dt) : c.v + clamp(Math.min(c.vTo, most) - c.v, -BRAKE * dt, PULL * dt)
    // (It moves over only as it goes, and slows into its new place.)
    const over = Math.min(OVER_V, Math.max(0, c.v) * (OVER_K + (OVER_SLOW_K - OVER_K) * clamp(2 - c.v / SLOW_V, 0, 1)))
    c.sideV += clamp(clamp((c.sideTo - c.side) * 1.6, -over, over) - c.sideV, -OVER_PULL * dt, OVER_PULL * dt)
    const was = { s: c.s, side: c.side, x: c.x, z: c.z, facing: c.facing }
    c.side += c.sideV * dt
    // (Backing off, no farther than its way is known.)
    if (c.v < 0 && c.s + c.v * dt < c.way[0].at + AXLE) c.v = 0
    c.s += c.v * dt
    this.goOn(c)
    if (c.s >= c.way.at(-1)!.at) return false
    this.place(c)
    this.keepOut(c, was)
    c.stuckS = Math.abs(c.v) < 0.6 ? c.stuckS + dt : 0
    while (c.way.length > 3 && c.way[1].at < c.s - BEHIND) c.way.shift()
    const grid = this.host.grid()
    const [sin, cos] = [Math.sin(c.facing) * AXLE, Math.cos(c.facing) * AXLE]
    const [front, back] = [grid.floorUnder(c.x + sin, c.z + cos, c.y + 1.1), grid.floorUnder(c.x - sin, c.z - cos, c.y + 1.1)]
    // (Its springs take up the steps of the ground.)
    const k = 1 - Math.exp(-dt * 9)
    c.y += ((front + back) / 2 - c.y) * k
    c.tilt += (Math.atan2(back - front, AXLE * 2) - c.tilt) * k
    return true
  }

  /** One left by a player, off every lane: it rolls on until it stands. */
  private roll(c: Car, dt: number) {
    if (Math.abs(c.v) < 0.05) return (c.v = 0), true
    const d = { ...c, steer: 0 }
    const hit = drive(d, c.look, NO_HANDS, 0, dt, this.host.grid(), this.others(c))
    Object.assign(c, { x: d.x, y: d.y, z: d.z, tilt: d.tilt, v: d.v })
    if (hit.v) this.crash(c, hit.v, hit.car, null)
    return true
  }
  // ── A taxi of the machines (driverless.ts) ──

  private watchFor(c: Car, all: Walking[]) {
    const isLost = !!lossOfTaxi(c)
    if (!isLost && watch(c, all, this.time, this.host.grid())) this.host.tell({ t: 'honk', id: c.id, isLong: true })
    // (Off its lane it goes, and has none until it is back on one.)
    if (c.way.length && (isLost || isHunting(c, this.time))) (c.way = []), Object.assign(c, { side: 0, sideTo: 0, sideV: 0, stuckS: 0 }), Object.assign(c.hunt, { steer: 0, floors: undefined })
  }
  /** Off its lane: after someone, or on its way back to one. */
  private prowl(c: Car, all: Walking[], dt: number) {
    const [grid, others, power] = [this.host.grid(), this.others(c), this.powerOf(c)]
    const was = { x: c.x, z: c.z }
    let hit = { v: 0, car: null as number | null }
    const loss = lossOfTaxi(c)
    if (loss) hit = goAstray(c, loss, power, dt, this.time, grid, others, this.host.rnd)
    else if (isHunting(c, this.time)) hit = chase(c, all, power, dt, this.time, grid, others)
    else {
      const at = this.homeOf(c)
      if (at && this.joins(c, at)) return
      if (at) hit = goHome(c, this.dots(at.lane)[Math.min(at.i + HOME_ON, this.dots(at.lane).length - 1)], power, dt, this.time, grid, others)
      else this.roll(c, dt)
    }
    if (hit.v) this.crash(c, hit.v, hit.car, null)
    c.stuckS = Math.hypot(c.x - was.x, c.z - was.z) < 0.6 * dt ? c.stuckS + dt : 0
  }
  /** The lane it makes for, and the place of it that it is by. */
  private home = new WeakMap<Car, { lane: number; i: number; at: number } | null>()
  private homeOf(c: Car) {
    const known = this.home.get(c)
    if (known && this.time - known.at < HOME_EVERY_S) return known
    let best: { lane: number; i: number; at: number; cost: number } | null = null
    linesOf(this.lanes).near(c.x, c.z, HOME_R).forEach((lane) => {
      if (!this.lanes[lane].to.length) return
      const dots = this.dots(lane)
      for (let i = 0; i < dots.length - 1; i++) {
        const far = Math.hypot(dots[i].x - c.x, dots[i].z - c.z)
        if (far > HOME_R || far > (best?.cost ?? Infinity)) continue
        const [dx, dz] = [dots[i + 1].x - dots[i].x, dots[i + 1].z - dots[i].z]
        const cost = far + 8 * (1 - (dx * Math.sin(c.facing) + dz * Math.cos(c.facing)) / (Math.hypot(dx, dz) || 1))
        if (cost < (best?.cost ?? Infinity)) best = { lane, i, at: this.time, cost }
      }
    })
    this.home.set(c, best)
    return best as { lane: number; i: number; at: number } | null
  }
  /** On its lane again, once it goes along by it: from there on its way is that. */
  private joins(c: Car, { lane }: { lane: number }) {
    const dots = this.dots(lane)
    let i = 0
    dots.forEach((d, k) => Math.hypot(d.x - c.x, d.z - c.z) < Math.hypot(dots[i].x - c.x, dots[i].z - c.z) && (i = k))
    const [a, b] = [dots[Math.max(0, i - 1)], dots[Math.min(dots.length - 1, i + 1)]]
    const l = Math.hypot(b.x - a.x, b.z - a.z) || 1
    const [wx, wz] = [(b.x - a.x) / l, (b.z - a.z) / l]
    const [dx, dz] = [c.x - dots[i].x, c.z - dots[i].z]
    const side = dz * wx - dx * wz
    if (c.v < 1 || Math.abs(side) > HOME_SIDE || Math.abs(dx * wx + dz * wz) > 2 || wx * Math.sin(c.facing) + wz * Math.cos(c.facing) < Math.cos(HOME_TURN)) return false
    const from = Math.max(0, i - BEHIND)
    c.way = dots.slice(from).map((d) => ({ ...d, at: 0 }))
    this.measure(c.way, 0)
    Object.assign(c, { lane, s: Math.max(0, c.way[i - from].at + dx * wx + dz * wz), side, sideTo: 0, sideV: 0, thinkAt: 0, vTo: c.v, stuckS: 0 })
    this.goOn(c)
    return true
  }
  private others = (c: Car) => [...this.all.values()].filter((o) => o !== c)
  /** A player takes its wheel. */
  take(c: Car, by: string, { gender, look }: As) {
    Object.assign(c.harm, { driver: 'player', who: by, gender, look })
    // (Its way is theirs now.)
    if (c.harm.isFallen) delete c.harm.isFallen, delete c.slide
    this.takeOff(c)
    Object.assign(c, { way: [], v: 0, struckAt: -Infinity, budget: BUDGET_MAX, toldAt: this.time, fright: null, honksLeft: 0, stuckS: 0, side: 0, sideTo: 0, sideV: 0 })
    this.harmed.set(c, { x: c.x, y: c.y + 0.8, z: c.z })
  }
  leave(c: Car) {
    if (isBike(c.look) && Math.abs(c.v) > RIDING.fallV) this.topple(c, Math.sin(c.facing) * c.v * 0.7, Math.cos(c.facing) * c.v * 0.7)
    c.harm.driver = 'out'
    delete c.harm.who
    delete c.harm.gender
    delete c.harm.look
    this.harmed.set(c, { x: c.x, y: c.y + 0.8, z: c.z })
  }
  /** Where a player says the car they drive is; whether it can be. */
  drivenTo(c: Car, to: { x: number; y: number; z: number; facing: number; tilt: number; v: number }) {
    const far = Math.hypot(to.x - c.x, to.z - c.z)
    if (far > c.budget || Math.abs(to.y - c.y) > 4 || !isInside(Math.floor(to.x), 0, Math.floor(to.z)) || this.host.grid().isBlocked(to.x - 0.4, to.y + KERB + 0.2, to.z - 0.4, to.x + 0.4, to.y + 1.2, to.z + 0.4)) return false
    c.budget -= far
    Object.assign(c, { x: to.x, y: to.y, z: to.z, facing: to.facing, tilt: clamp(to.tilt, -0.8, 0.8), v: clamp(to.v, -budgetV(c.look), budgetV(c.look)) })
    c.toldAt = this.time
    return true
  }
  /** It ran into something, so fast, or into another car. */
  crash(c: Car, v: number, other: number | null, by: string | null) {
    if (!crashCost(v) || this.time - c.struckAt < STRUCK_S / 2) return
    c.struckAt = this.time
    const near = other === null ? undefined : this.all.get(other)
    const o = near && Math.hypot(near.x - c.x, near.z - c.z) <= CAR_L * 1.6 ? near : null
    const isRidden = isBike(c.look)
    // (Where the other one is; or, it having been thrown back, the end it went by.)
    const side = o ? paneTo(c.look, ofCar(c, o)) : PANES.indexOf(c.v > 0 ? 'back' : 'front')
    this.crashed(c, side, v, null)
    if (isRidden && v > RIDING.throwV) this.throwOff(c, v)
    else if (c.harm.who && !isRidden) this.host.hurt(c.harm.who, crashHarm(v) * crashShare(side), null, 'car')
    if (!o) return
    const struck = paneTo(o.look, ofCar(o, c))
    // (One that means it hurts whoever is in it.)
    if (c.harm.driver === 'machine' && o.harm.who) this.host.hurt(o.harm.who, crashHarm(v) * crashShare(struck), null, 'car')
    this.crashed(o, struck, v, by, isRidden ? BIKE_HITS.other : 1)
    if (!isRidden) o.v *= 0.5
  }
  /** It was run into, or ran into something, by that side: the window there breaks, if that was hard enough. */
  private crashed(c: Car, side: number, v: number, by: string | null, k = 1) {
    if (isShattering(v) && !isBike(c.look) && k === 1) c.harm.glass |= 1 << side
    const { l, w } = sizeOf(c.look)
    const [along, across] = [[l / 2, 0], [-l / 2, 0], [0, w / 2], [0, -w / 2]][side]
    this.strike(c, side, crashCost(v) * k, { ...inCar(c, along, across), y: c.y + 0.6 }, by)
  }
  /** What it has run into. */
  private meet(c: Car, people: Walking[], robots: Robot[]) {
    // (Backing up, its back is its front.)
    const way = c.v < 0 ? -1 : 1
    const end = PANES.indexOf(way > 0 ? 'front' : 'back')
    let v = Math.abs(c.v)
    const [sin, cos] = [Math.sin(c.facing) * way, Math.cos(c.facing) * way]
    const canStrike = (id: string | number) => (c.struck.get(id) ?? -Infinity) < this.time - STRUCK_S
    // (Only what is before it, or was a moment ago, is run into: the rest walks into its side.)
    const by = c.harm.who ?? null
    const isBefore = (p: { x: number; z: number }) => (p.x - c.x) * sin + (p.z - c.z) * cos > CAR_L / 2 - 1.2 - v * 0.1
    for (const z of robots) {
      if (z.health <= 0 || z.under !== null || Math.abs(z.x - c.x) > 4 || Math.abs(z.z - c.z) > 4) continue
      const { h, mass } = robotOf(z.kind)
      const isLying = z.downS > 0 || h < 1
      const out = outOfCar(z, BODY_R, isLying ? LYING_H : h, c)
      if (!out) continue
      if (c.harm.driver === 'machine') {
        // (They are of a kind: pushed aside, never hurt.)
        const [s, over] = [(z.x - c.x) * cos - (z.z - c.z) * sin < 0 ? -1 : 1, Math.min(ASIDE_MOST, Math.abs(out.x) + Math.abs(out.z))]
        this.host.shove(z, cos * s * over, -sin * s * over)
        continue
      }
      if (isLying) {
        if (v > RAM.from && isBefore(z) && canStrike(z.id) && this.runOver(c, z)) this.host.knock(z, ramHarmToRobot(v, true), { x: 0, z: 0 }, this.downFor(v), by)
        continue
      }
      if (v > RAM.from && isBefore(z) && canStrike(z.id)) {
        c.struck.set(z.id, this.time)
        const side = (z.x - c.x) * cos - (z.z - c.z) * sin < 0 ? -1 : 1
        this.host.tell({ t: 'ram', car: c.id, x: round(z.x), y: round(z.y), z: round(z.z), v: round(v) })
        const isDown = v / mass >= DOWN.v
        this.host.knock(z, ramHarmToRobot(v), { x: sin * v * 0.9 + cos * side * 3.6, z: cos * v * 0.9 - sin * side * 3.6 }, isDown ? this.downFor(v) : 0, by)
        if (isDown) this.headOn(c, z)
        this.strike(c, end, ramHarm(v) * RAM_COST * mass, z, null)
        v = Math.abs((c.v *= 0.82))
      } else this.host.shove(z, out.x, out.z)
    }
    for (const p of people) {
      if (p.isSpared || p.isUnder || v < RAM.from || !isBefore(p) || !canStrike(p.id) || !outOfCar(p, BODY_R, p.isLying ? LYING_H : 1.7, c, 0.92)) continue
      if (p.isLying) {
        if (this.runOver(c, p)) this.host.ram(p.id, ramHarmTo(v, true), { x: 0, z: 0 }, this.downFor(v), by)
        continue
      }
      c.struck.set(p.id, this.time)
      const side = (p.x - c.x) * cos - (p.z - c.z) * sin < 0 ? -1 : 1
      this.host.tell({ t: 'ram', car: c.id, x: round(p.x), y: round(p.y), z: round(p.z), v: round(v) })
      this.host.ram(p.id, ramHarmTo(v), { x: sin * v * 0.55 + cos * side * 4, z: cos * v * 0.55 - sin * side * 4 }, v >= DOWN.v ? this.downFor(v) : 0, by)
      if (v >= DOWN.v) this.headOn(c, p)
      if (p.id === c.hunt.who) giveUp(c, this.time)
      this.strike(c, end, ramHarm(v) * RAM_COST, p, null)
      v = Math.abs((c.v *= 0.85))
    }
    if (c.struck.size > 20) for (const [id, at] of c.struck) if (at < this.time - STRUCK_S) c.struck.delete(id)
  }

  // ── Whom it has under it ──

  private downFor = (v: number) => downBy(v, this.host.rnd)
  /** It goes over one who lies before it; whether they are hurt by that alone, and not caught under it. */
  private runOver(c: Car, who: Robot | Walking) {
    c.struck.set(who.id, this.time)
    this.host.tell({ t: 'ram', car: c.id, x: round(who.x), y: round(who.y), z: round(who.z), v: round(Math.abs(c.v) * 0.6) })
    c.v *= 0.9
    return !this.catches(c, who, CATCH_OVER)
  }
  private headOn(c: Car, who: Robot | Walking) {
    if (Math.abs(ofCar(c, who).across) < HEAD_ON) this.catches(c, who, CATCH_HEAD_ON)
  }
  private catches(c: Car, who: Robot | Walking, chance: number) {
    if (c.under || c.v < CATCH_V || c.harm.driver === 'machine' || this.host.rnd() >= chance || !this.host.pin(who, c.id, 0)) return false
    c.under = { who, ...ofCar(c, who), hurtAt: this.time + DRAG_EVERY_S }
    if (typeof who.id === 'string' && HALTS.has(c.temper)) c.haltUntil = this.time + HALT_S
    return true
  }
  private letGo(c: Car) {
    if (c.under) this.host.pin(c.under.who, null, LET_GO_S)
    c.under = null
  }
  private drag(c: Car, dt: number) {
    const u = c.under
    if (!u) return
    if (c.v < DRAG_END_V) return this.letGo(c)
    u.along += (DRAG_AT - u.along) * (1 - Math.exp(-dt * DRAG_K))
    const at = inCar(c, u.along, u.across)
    const isHurt = this.time >= u.hurtAt
    if (isHurt) u.hurtAt = this.time + DRAG_EVERY_S
    if (!this.host.drag(u.who, { ...at, y: this.host.grid().floorUnder(at.x, at.z, c.y + 1.1) }, c.facing, isHurt ? Math.abs(c.v) * RAM.drag : 0, c.harm.who ?? null)) c.under = null
  }

  // ── What is done to it ──

  /** How much of its speed it still has in it. */
  private powerOf({ look, harm, flatAt }: Car) {
    if (!isDriven(harm) || harm.burnS || harm.isWreck) return 0
    const weak = WEAK.find(([least]) => driveHealth(look, harm) < healthOf(look) * least)?.[1] ?? 1
    if (harm.driver === 'machine') return weak * (harm.flat ? TAXI_FLAT_K : 1)
    return weak * (harm.flat ? Math.max(0, 1 - (this.time - flatAt) / FLAT_S) : 1)
  }
  /** Those harmed since they were last told of, and where last: once a tick, for all the pellets of a shot. */
  private harmed = new Map<Car, { x: number; y: number; z: number }>()
  private tellHarm() {
    for (const [c, { x, y, z }] of this.harmed) if (this.all.has(c.id)) this.host.tell({ t: 'carHarm', id: c.id, harm: this.infoOf(c).harm, x: round(x), y: round(y), z: round(z) })
    this.harmed.clear()
  }
  /** Struck on that side (as PANES go), so hard: what it costs is that side's. */
  private strike(c: Car, side: number, damage: number, at: { x: number; y: number; z: number }, by: string | null) {
    this.wear(c, damage * sideShare(c.look, side), at, by, side)
  }
  /** So much of its health gone, struck there, on that side (none: all round); out of it, it burns. */
  wear(c: Car, damage: number, at: { x: number; y: number; z: number }, by: string | null, side: number | null = null) {
    const { harm } = c
    if (harm.isWreck) return
    if (damage > 0) this.takeOff(c)
    const isTaxi = harm.driver === 'machine'
    const was = harm.health
    harm.health = Math.max(0, was - damage)
    const lost = (was - harm.health) / healthOf(c.look)
    harm.dents = PANES.map((_, i) => (harm.dents?.[i] ?? 0) + (side === null ? lost / PANES.length : side === i ? lost : 0))
    if (side !== null) c.fuel = Math.max(0, c.fuel - leaks(c.look, side, lost))
    // (With no fuel in it, it is only broken.)
    const bike = bikeOf(c.look)
    if (!harm.health && bike && BIKES[bike].goesBy !== 'fuel') return this.breakUp(c)
    // (One that finds its way no more has it from whoever saw to that, whatever it runs into.)
    if (!harm.health && !harm.burnS) (harm.burnS = BURN_S), (c.litBy = by ?? c.hunt.lostBy)
    if (by) this.frighten(c, by, true)
    // (Who strikes one has it after them, wherever they are, but on a side it does not see to.)
    const who = isTaxi && by && !lossOfTaxi(c) && c.hunt.who === null && !harm.burnS ? this.host.people().find((p) => p.id === by && !p.isSpared && !p.isFolk && isSeenBy(c, p)) : undefined
    if (who) goFor(c, who, this.time)
    this.harmed.set(c, { x: at.x, y: at.y, z: at.z })
  }
  /** On two wheels, and no longer to be ridden. */
  private breakUp(c: Car) {
    if (c.harm.who) this.host.alight(c.harm.who)
    Object.assign(c.harm, { isWreck: true, isFallen: true, health: 0, flat: 3, driver: 'out' })
    c.v = 0
    this.harmed.set(c, { x: c.x, y: c.y + 0.3, z: c.z })
  }
  /** Something beats on it from there: the window on that side takes it too, until it breaks. Whether it was broken already, and lets it through to whoever is in it. */
  beaten(c: Car, damage: number, from: { x: number; z: number }) {
    const pane = paneTo(c.look, ofCar(c, from))
    const isOpen = paneOf(c.harm, pane) === 'broken'
    if (!isOpen) {
      c.panes[pane] -= damage
      if (c.panes[pane] <= 0) c.harm.glass |= 1 << pane
      else if (c.panes[pane] <= PANE_HEALTH * CRACKED_AT) c.harm.cracked = (c.harm.cracked ?? 0) | (1 << pane)
    }
    const { l, w } = sizeOf(c.look)
    const [along, across] = [[l * 0.2, 0], [-l * 0.3, 0], [0, w / 2], [0, -w / 2]][pane]
    this.strike(c, pane, damage, { ...inCar(c, along, across), y: c.y + 1 }, null)
    return isOpen
  }
  /** One of the things a taxi sees with struck so hard: enough of that, and it is off. */
  private strikeEye(c: Car, at: number, damage: number, by: string | null) {
    const { harm, hunt } = c
    if (harm.isWreck || isGone(harm.eyes ?? 0, at)) return
    hunt.taken[at] = (hunt.taken[at] ?? 0) + damage
    if (hunt.taken[at] < eyeHealth(eyesOf(c.look)[at])) return
    const couldFind = !lossOf(c.look, harm.eyes)
    harm.eyes = (harm.eyes ?? 0) | (1 << at)
    if (couldFind && lossOf(c.look, harm.eyes)) lose(c, by, this.time)
  }
  private hurtDriver(c: Car, damage: number, by: string | null, what: Cause['what']) {
    if (c.harm.who) return this.host.hurt(c.harm.who, damage, by, what)
    if (c.harm.driver !== 'in' || (c.driverHealth -= damage) > 0) return
    c.harm.driver = 'dead'
    c.honksLeft = 0
    if (this.host.rnd() < SLUMP) this.host.tell({ t: 'honk', id: c.id, isLong: true })
  }
  private flatten(c: Car, tyre: number) {
    if (!c.harm.flat) c.flatAt = this.time
    c.harm.flat |= 1 << tyre
  }
  private burn(c: Car, dt: number) {
    c.harm.burnS -= dt
    if (c.harm.burnS > 0) return
    if (c.harm.who) this.host.alight(c.harm.who)
    if (isBike(c.look)) c.harm.isFallen = true
    Object.assign(c.harm, { burnS: 0, isWreck: true, health: 0, flat: (1 << TYRES) - 1, glass: (1 << PANES.length) - 1, driver: c.harm.driver === 'in' || c.harm.driver === 'dead' ? 'dead' : 'out' })
    c.v = 0
    this.letGo(c)
    if (isTaxiLook(c.look)) this.hush(c, QUIET_S.destroyed)
    this.harmed.set(c, { x: c.x, y: c.y + 0.5, z: c.z })
    this.host.blow(c.x, c.y + 0.5, c.z, c.litBy)
    // (Of a machine a player has destroyed there are parts left, beside it.)
    const taxi = taxiOf(c.look)
    if (taxi && c.litBy) this.host.leaves(taxi, { ...inCar(c, 0, sizeOf(c.look).w / 2 + 0.7), y: c.y }, c.litBy)
  }
  /** The first car a shot from there comes to, going (x, z) and up by `rise` for each metre: how far, and what it does to it. */
  inWay(from: { x: number; y: number; z: number }, x: number, z: number, rise: number, range: number) {
    const met = carInWay(this.all.values(), from, x, z, rise, range)
    if (!met) return null
    const { car: c, at } = met
    return { far: at.far, hit: (damage: number, by: string, pierce: number) => this.shot(c, at, damage, { x: from.x + x * at.far, y: from.y + rise * at.far, z: from.z + z * at.far }, by, pierce) }
  }
  private shot(c: Car, at: Struck, damage: number, spot: { x: number; y: number; z: number }, by: string, pierce = 0) {
    const onPlayers = c.harm.who ? SHOT.onPlayers : 1
    if (at.part === 'tyre') this.flatten(c, at.at)
    if (at.part === 'eye') this.strikeEye(c, at.at, damage, by)
    if (at.part === 'pane') {
      const isWhole = paneOf(c.harm, at.at) !== 'broken'
      c.harm.glass |= 1 << at.at
      if (at.isAtDriver) this.hurtDriver(c, damage * throughGlass(isWhole, pierce) * onPlayers, by, 'player')
    }
    // (A door does not stop the heaviest; an engine does.)
    if (at.part === 'body' && at.isAtDriver && throughDoor(pierce) && !isEngineAt(c.look, at.side)) this.hurtDriver(c, damage * throughDoor(pierce) * onPlayers, by, 'player')
    // (A taxi of the machines has no one behind its windows, but what steers it.)
    const share = shotShare(at.part === 'pane' && c.harm.driver === 'machine' ? 'body' : at.part, pierce)
    if (at.part === 'body') this.strike(c, at.side, damage * share, spot, by)
    else this.wear(c, damage * share, spot, by, at.part === 'eye' ? null : at.part === 'pane' ? at.at : PANES.indexOf(at.at % 2 ? 'right' : 'left'))
  }
  /** A weapon swung at whatever car is in its reach, that way: whether one was struck. */
  struckBy(p: { id: string; x: number; y: number; z: number }, facing: number, w: Weapon, k: number) {
    for (const c of this.all.values()) {
      if (Math.abs(c.y - p.y) > 1.2 || Math.hypot(c.x - p.x, c.z - p.z) > w.reach + CAR_L) continue
      const { l, w: wide, from, to } = sizeOf(c.look)
      const { along, across } = ofCar(c, p)
      // (Where it is nearest to them.)
      const at = { along: clamp(along, -l / 2, l / 2), across: clamp(across, -wide / 2, wide / 2) }
      const spot = { ...inCar(c, at.along, at.across), y: c.y + 0.8 }
      const [dx, dz] = [spot.x - p.x, spot.z - p.z]
      const far = Math.hypot(dx, dz)
      if (far > w.reach || (far > 0.1 && (dx * Math.sin(facing) + dz * Math.cos(facing)) / far < Math.cos((w.arcDeg / 2) * (Math.PI / 180)))) continue
      const isBeside = Math.abs(at.across) > wide / 2 - 0.01
      const damage = w.damage * k * varied(this.host.rnd)
      if (w.isSharp && isBeside && Math.abs(Math.abs(at.along) - axleOf(c.look)) < 0.45 && this.host.rnd() < SLASH) this.flatten(c, tyreAt(c.look, at.along, at.across))
      else if (isBeside && at.along > from && at.along < to && damage > 12 && this.host.rnd() < SMASH) c.harm.glass |= 1 << PANES.indexOf(at.across > 0 ? 'left' : 'right')
      const eyes = eyesOf(c.look).map((e, i) => ({ i, ...e, off: Math.hypot(e.along - at.along, e.across - at.across) })).filter((e) => e.high < EYE_STRUCK_H && e.off < EYE_STRUCK_R)
      if (eyes.length) this.strikeEye(c, eyes.reduce((a, b) => (b.off < a.off ? b : a)).i, damage, p.id)
      this.strike(c, paneTo(c.look, at), damage, spot, p.id)
      return true
    }
    return false
  }
  /** An explosion there, reaching so far, `force` of a bomb's; `what` blew up. */
  blast(x: number, y: number, z: number, r: number, force: number, by: string | null, what: Cause['what']) {
    for (const c of [...this.all.values()]) {
      if (c.harm.isWreck || Math.abs(c.y - y) > r + 1.5) continue
      const { along, across } = ofCar(c, { x, z })
      const { l, w } = sizeOf(c.look)
      const [offL, offW] = [Math.max(0, Math.abs(along) - l / 2), Math.max(0, Math.abs(across) - w / 2)]
      const k = blastAt(Math.hypot(offL, offW), r, force)
      if (k <= 0) continue
      // (Its windows on that side go, and, near enough, all of them.)
      c.harm.glass |= k > 0.45 ? (1 << PANES.length) - 1 : 1 << paneTo(c.look, { along, across })
      if (k > 0.55) this.flatten(c, tyreAt(c.look, along, across))
      // (Whoever rides on two wheels is thrown by it as anyone else is, game.ts.)
      if (isBike(c.look)) c.harm.who || this.topple(c, ((c.x - x) / (Math.hypot(c.x - x, c.z - z) || 1)) * 6 * k, ((c.z - z) / (Math.hypot(c.x - x, c.z - z) || 1)) * 6 * k)
      else this.hurtDriver(c, BLAST.people * k, by, what)
      for (const i of eyesOf(c.look).keys()) this.strikeEye(c, i, BLAST.cars * k, by)
      this.wear(c, BLAST.cars * k, { x: c.x, y: c.y + 0.5, z: c.z }, by, paneTo(c.look, { along, across }))
    }
  }
}
