// A lesson of how Weat is played: the game's own stage, small, with one survivor and what the lesson needs, who does
// it over and over by a script (lessons.ts). No server, no sound: what each step does is made up here, as it looks in
// the game. What is pressed for it is shown over the picture by the page (components/WeatLessons.tsx).

import { t } from '@/i18n'
import type { Camera } from '@/shared/settings'
import { unharmed, SEAT } from './carHarm'
import { inCar, partPlace, sizeOf, type CarInfo } from './cars'
import type { Channel } from './chat'
import { drive, DRIVE_ZOOM, stickWheel, type Driven, type Wheel } from './driving'
import { stepOn } from './gait'
import { besideOf, sideOf } from './filling'
import { type Food, gearOf, isSwallowed, newStack, type GearKind, type Pack, PACK_SLOTS, type Stack, weaponAt } from './gear'
import { type GunKind, GUNS } from './guns'
import { Grid, HEIGHT } from './grid'
import { MUZZLE_H, muzzleAt } from './shot'
import { doingsOf, type Doing } from './doings'
import type { Land } from './land'
import { NORTH_TURN } from './map'
import { ZOOM_FIRST } from './mapZoom'
import { swingingOf } from './motion'
import type { Using } from './play'
import type { Timed } from './ring'
import { FIRST_WAY } from './turning'
import { FLOOR_Y, originOf } from './rooms'
import { HOME } from './rooms/home'
import { thingName } from './say'
import { solidsOf } from './solids'
import { type CarModel, type PersonModel, Stage, type RobotModel } from './stage'
import { GRAVITY, WALK } from './walk'
import { robotOf } from './robots'
import { chipsOf, isOut } from './robotShell'

/** Where on the land it is played: a street by the park, level and with nothing in the way (units, from the birthplace). */
const SPOT = { x: 46, z: -28 }
const ZOOM = 1.6
/** CSS pixels to a unit at a zoom of 1. */
const UNIT_PX = 26
const DAY = { height: 46, azimuth: 205 }
const CHEST_H = 1
const TURN_K = 16
const LEAP_K = 18
const SHOT_S = 0.6
const KICK = 0.8
/** A blow lands so long after it is begun (s); one struck is red so long, and is thrown back so fast (1/s). */
const LAND_S = 0.2
const RED_S = 0.22
const PUSH_K = 10
/** Its arms are out for someone so near (m). */
const AFTER_R = 5
const SHOT_L = 7
const FRAME_S_MAX = 0.05
/** Beside a car one stands so far from its side (m); the camera comes after it so soon (1/s). */
const BESIDE = 0.5
const FOLLOW_K = 6

export type Way = readonly [right: number, up: number]
/** A place of the picture: by the name of what is there (`data-place`), or a point of the world. */
export type Spot = string | { x: number; y: number; z: number }
export type Control = 'jump' | 'attack' | 'reload' | 'bag' | 'chat' | 'brake' | 'getOut'

/** What the page shows over the picture. */
export type LessonShown = {
  /** The keys and the mouse's buttons held, by their names. */
  held: string[]
  /** How far the stick is pushed; null: not touched. */
  stick: Way | null
  /** The button of the screen under the finger. */
  pressed: Control | null
  pack: Pack
  hand: number
  panel: 'pack' | 'store' | 'map' | null
  /** How near the small map is (mapZoom.ts). */
  mapZoom: number
  /** The places picked in the open pack. */
  picked: readonly number[]
  /** The place of the pack whose thing is dragged. */
  dragged: number | null
  /** The thing of the room that is lit: its name and where it is on the picture (px), its middle and its top; what there is to do with it; and whether its menu is open. */
  thing: { name: string; x: number; y: number; top: number; doings: readonly Doing[]; isOpen: boolean } | null
  /** The gun is being filled, or was: where the ring of it is on the picture (px), its middle. */
  fill: (Timed & { x: number; y: number }) | null
  /** What is being eaten or put to use. */
  using: Using | null
  /** The chat: the channel, what is written in its field (null: it is shut), and what has been said. */
  chat: { channel: Channel; text: string | null; said: string | null } | null
  /** At the wheel: the screen has a car's buttons. */
  isDriving: boolean
}
export const LESSON_REST: LessonShown = { held: [], stick: null, pressed: null, pack: [], hand: 0, panel: null, mapZoom: ZOOM_FIRST, picked: [], dragged: null, thing: null, fill: null, using: null, chat: null, isDriving: false }

/** What a lesson does, step by step: each step gives how long until the next (s); 0, the next frame. */
export type Script = (t: LessonPlay) => Generator<number, void>
/** The page's part: what is shown over the picture; the pointers, the mouse's or up to two fingers', where they are and whether they press (null: none); and where on the picture a named thing is. */
export type LessonPage = {
  show: (shown: LessonShown) => void
  point: (points: { x: number; y: number }[] | null, isDown: boolean) => void
  placeOf: (name: string) => { x: number; y: number } | null
}

type Figure = { x: number; y: number; z: number; facing: number; stride: number; step: number }
/** A car: how its wheel is held, by the keys, or the way the stick is pushed. */
type Car = Driven & CarInfo & { model: CarModel; wheel: Wheel; way: Way | null; isIn: boolean }
const NO_HANDS: Wheel = { gas: 0, steer: 0, isBraking: false }
type Robot = Figure & { model: RobotModel; health: number; redS: number; deadS: number | null; push: { x: number; z: number }; t: number }

const turnTo = (a: number, b: number, k: number) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k
const ease = (k: number) => k * k * (3 - 2 * k)

export class LessonPlay {
  readonly stage: Stage
  /** The keys that turn the camera now, as Stage.draw takes them. */
  turnKeys = 0
  /** The camera looks so far aside (units). */
  aside = { x: 0, z: 0 }
  private grid: Grid
  private model: PersonModel
  private me = { x: 0, y: 0, z: 0, facing: 0, stride: 0, step: 0, vy: 0, leap: 0, floor: 0 }
  private way: Way = [0, 0]
  private to: { x: number; z: number } | null = null
  private isRunning = false
  private blowS: number | null = null
  private robot: Robot | null = null
  private car: Car | null = null
  /** How far from the middle the camera has gone after the car. */
  private gone = { x: 0, z: 0 }
  private isIndoors = false
  private script: Script | null = null
  private steps: Generator<number, void> | null = null
  private waitS = 0
  private shown = LESSON_REST
  private points: { x: number; y: number }[] | null = null
  private raf = 0
  private last = 0

  constructor(
    canvas: HTMLCanvasElement,
    land: Land,
    readonly isTouch: boolean,
    private page: LessonPage,
  ) {
    this.grid = new Grid((c) => land.chunk(c), solidsOf(land))
    this.stage = new Stage(canvas, this.grid)
    this.stage.unitPx = UNIT_PX
    this.stage.setGrid(this.grid, land)
    this.home = { x: land.birthplace.x + SPOT.x, z: land.birthplace.z + SPOT.z }
    this.model = this.stage.person('lesson')
    this.stage.setZoom(ZOOM)
  }
  /** The middle of the picture. */
  private home: { x: number; z: number }

  /** Another lesson, from its start. */
  teach(script: Script) {
    this.script = script
    this.again()
  }
  private again() {
    this.clear()
    this.steps = this.script!(this)
    this.waitS = 0
  }
  private clear() {
    if (this.robot) this.stage.remove(this.robot.model)
    if (this.car) this.stage.remove(this.car.model)
    this.robot = this.car = this.to = this.blowS = null
    this.gone = { x: 0, z: 0 }
    this.model.userData.motion.stop()
    this.way = [0, 0]
    this.isRunning = false
    this.turnKeys = 0
    this.aside = { x: 0, z: 0 }
    if (this.isIndoors) this.stage.setRoom(null)
    this.isIndoors = false
    this.faceNorth()
    this.stage.setZoom(ZOOM)
    Object.assign(this.me, { vy: 0, leap: 0, step: 0 })
    this.show(LESSON_REST)
    this.point(null)
    this.place([0, 0], [0, -1])
  }

  // ── What a script does ──

  show(more: Partial<LessonShown>) {
    this.shown = { ...this.shown, ...more }
    this.page.show(this.shown)
  }
  /** What is carried, and which of it is in hand. */
  carry(things: Partial<Record<number, Stack>>, hand = 0) {
    this.show({ pack: Array.from({ length: PACK_SLOTS }, (_, i) => things[i] ?? null), hand })
  }
  take(hand: number) {
    this.show({ hand })
  }
  /** A place of the pack changed; null: empty now. */
  put(slot: number, stack: Stack | null) {
    this.show({ pack: this.shown.pack.map((s, i) => (i === slot ? stack : s)) })
  }
  swap(a: number, b: number) {
    const { pack } = this.shown
    this.show({ pack: pack.map((s, i) => (i === a ? pack[b] : i === b ? pack[a] : s)) })
  }
  get inHand() {
    return this.shown.pack[this.shown.hand] ?? null
  }
  /** Stands so far right of the picture's middle and up from it, turned some way of the picture. */
  place([right, up]: Way, facing: Way) {
    const at = this.across([right, up])
    const way = this.across(facing)
    Object.assign(this.me, { x: this.home.x + at.x, z: this.home.z + at.z, facing: Math.atan2(way.x, way.z) })
    this.me.y = this.me.floor = this.grid.floorUnder(this.me.x, this.me.z, HEIGHT)
    this.model.userData.motion.yaw = this.me.facing
  }
  /** Walks some way of the picture for so long (s); `cap`, the key it is by. */
  *go(way: Way, s: number, cap: string, isRunning = false) {
    this.way = way
    this.isRunning = isRunning
    const push = isRunning ? 1 : 0.6
    this.show({ held: isRunning ? [cap, 'Shift'] : [cap], stick: [way[0] * push, way[1] * push] })
    yield s
    this.way = [0, 0]
    this.show({ held: [], stick: null })
  }
  /** Walks to a place of the room, from its north-west corner. */
  *walkTo(x: number, z: number) {
    const o = originOf(0)
    this.to = { x: o.x + x, z: o.z + z }
    while (this.to) yield 0
  }
  /** A car no one is in stands so far from the picture's middle, along x and z, turned so. */
  park(x: number, z: number, facing: number, look: number) {
    const at = { x: this.home.x + x, z: this.home.z + z }
    const car: Car = { id: 0, look, ...at, y: this.grid.floorUnder(at.x, at.z, HEIGHT), facing, tilt: 0, v: 0, steer: 0, harm: { ...unharmed(), driver: 'out' }, model: this.stage.car(look), wheel: NO_HANDS, way: null, isIn: false }
    this.car = car
    this.stage.harmCar(car.model, look, car.id, car.harm)
    this.stage.putCar(car.model, car, { v: 0 }, 0)
  }
  /** Beside its driver's door. */
  private get door() {
    return inCar(this.car!, SEAT.along, sizeOf(this.car!.look).w / 2 + BESIDE)
  }
  /** Walks up to the car: its name is over it. */
  *goToCar() {
    const { car, stage } = this
    this.to = this.door
    while (this.to) yield 0
    this.me.facing = Math.atan2(car!.x - this.me.x, car!.z - this.me.z)
    const { x, y, z, high } = partPlace(car!, 'seat')
    this.show({ thing: { name: t('weat.thing.car'), ...stage.toPage(x, y + high * 0.7, z), top: stage.toPage(x, y + high + 0.15, z).y, doings: doingsOf({ does: 'drive' }), isOpen: false } })
  }
  /** Into the car, or out of it. */
  sit(isIn: boolean) {
    const { car, me, stage } = this
    car!.isIn = isIn
    car!.harm = { ...car!.harm, driver: isIn ? 'player' : 'out', ...(isIn && { who: 'lesson' }) }
    stage.harmCar(car!.model, car!.look, car!.id, car!.harm)
    stage.setZoom(ZOOM * (isIn ? DRIVE_ZOOM : 1))
    if (!isIn) Object.assign(me, this.door, { facing: car!.facing + Math.PI / 2 }), (this.model.userData.motion.yaw = me.facing)
    this.show({ thing: null, isDriving: isIn })
    this.point(null)
  }
  /** Drives on for so long (s): by keys held, or with the stick pushed some way of the picture. */
  *drive(caps: string[], way: Way, s: number) {
    const car = this.car!
    const key = (cap: string) => (caps.includes(cap) ? 1 : 0)
    if (this.isTouch) car.way = way
    else car.wheel = { gas: key('W') - key('S'), steer: key('A') - key('D'), isBraking: false }
    this.show({ held: caps, stick: way })
    yield s
    car.way = null
    car.wheel = NO_HANDS
    this.show({ held: [], stick: null })
  }
  /** Stops the car: the key, or the button, is held until it stands. */
  *brake() {
    if (this.isTouch) yield* this.move('brake', 0.3)
    this.point(this.points, this.isTouch)
    this.show({ held: ['space'], pressed: this.isTouch ? 'brake' : null })
    this.car!.wheel = { ...NO_HANDS, isBraking: true }
    while (this.car!.v) yield 0
    yield 0.2
    this.car!.wheel = NO_HANDS
    this.show({ held: [], pressed: null })
    this.point(null)
  }
  /** Into the flat, at a place of it, turned to another. */
  indoors(x: number, z: number, toX: number, toZ: number) {
    const o = originOf(0)
    this.isIndoors = true
    this.stage.setRoom({ plan: HOME, slot: 0 })
    Object.assign(this.me, { x: o.x + x, y: FLOOR_Y, z: o.z + z, floor: FLOOR_Y, facing: Math.atan2(toX - x, toZ - z) })
    this.model.userData.motion.yaw = this.me.facing
  }
  /** A thing of the flat lit, with its menu open or not; null: none. */
  light(id: string | null, isOpen = false) {
    this.stage.outlineThing(id)
    const thing = HOME.fixtures.find((f) => f.id === id)
    const at = id && this.stage.thingOnPage(id)
    this.show({ thing: thing && at ? { name: thingName(thing), ...at, doings: doingsOf(thing, HOME), isOpen } : null })
  }
  jump() {
    if (this.me.y <= this.me.floor) this.me.vy = WALK.jumpV
  }
  /** A walker, so far right of the picture's middle and up from it, who comes for them. */
  haunt([right, up]: Way) {
    const at = this.across([right, up])
    const [x, z] = [this.home.x + at.x, this.home.z + at.z]
    this.robot = { model: this.stage.robot('humanoid', 3), x, z, y: this.grid.floorUnder(x, z, HEIGHT), facing: Math.atan2(this.me.x - x, this.me.z - z), stride: 0, step: 0, health: robotOf('humanoid').health, redS: 0, deadS: null, push: { x: 0, z: 0 }, t: 0 }
  }
  /** How far off it is (m). */
  get farOff() {
    return this.robot ? Math.hypot(this.robot.x - this.me.x, this.robot.z - this.me.z) : Infinity
  }
  /** Its breast. */
  get target(): Spot {
    const z = this.robot!
    return { x: z.x, y: z.y + 1, z: z.z }
  }
  /** What is in hand put to use: swung, or fired. */
  wield() {
    const { me, inHand: held } = this
    const gear = held && gearOf(held.kind)
    if (this.robot && !this.robot.deadS) me.facing = Math.atan2(this.robot.x - me.x, this.robot.z - me.z)
    if (gear?.is === 'gun') {
      this.model.userData.motion.shoot(SHOT_S, KICK)
      const [sin, cos] = [Math.sin(me.facing), Math.cos(me.facing)]
      const kind = held!.kind as GunKind
      const { x, y, z } = muzzleAt(me, me.facing, 0, this.stage.muzzleOut(kind))
      this.stage.effects.shot([x, y, z], [[me.x + sin * SHOT_L, me.y + MUZZLE_H, me.z + cos * SHOT_L]], GUNS[kind].muzzleV)
      this.stage.jolt(0.06)
      return this.put(this.shown.hand, { ...held!, loaded: Math.max(0, held!.loaded! - 1) })
    }
    const w = weaponAt(this.shown.pack, this.shown.hand)
    this.model.userData.motion.swing(swingingOf(held?.kind ?? null), w.kg, me.facing, w.hands === 2)
    this.stage.effects.sweep(me.x, me.y + 0.95, me.z, me.facing, w.reach, (w.arcDeg * Math.PI) / 180)
    this.blowS = LAND_S
  }
  /** The gun in hand filled, in so long (s); null: it is. */
  fill(s: number | null) {
    if (!s) return this.show({ fill: this.shown.fill && { ...this.shown.fill, isDone: true } })
    this.model.userData.motion.reload(s)
    const { stage, me } = this
    const aim = Math.sin(me.facing) * stage.right.x + Math.cos(me.facing) * stage.right.z
    this.show({ fill: { s, from: performance.now(), ...besideOf(sideOf(aim, 0, null) < 0 ? 1 : 0, stage.bodyOnPage(me)) } })
  }
  private land() {
    const { robot: z, me } = this
    const w = weaponAt(this.shown.pack, this.shown.hand)
    if (!z || z.deadS !== null || this.farOff > w.reach + 0.4) return
    z.health -= w.damage
    z.redS = RED_S
    z.model.userData.motion.strike((z.x - me.x) / (this.farOff || 1), (z.z - me.z) / (this.farOff || 1), 1)
    const far = this.farOff || 1
    z.push = { x: ((z.x - me.x) / far) * w.push, z: ((z.z - me.z) / far) * w.push }
    this.stage.effects.dent(z.x, z.y + 0.95, z.z, w.damage, chipsOf('humanoid', 3, 1))
    if (z.health <= 0) z.deadS = 0
  }

  /** The pointers at once at places of the picture; null: none. */
  point(points: { x: number; y: number }[] | null, isDown = false) {
    this.points = points
    this.page.point(points, isDown)
  }
  private at(spot: Spot) {
    return typeof spot === 'string' ? this.page.placeOf(spot) : this.stage.toPage(spot.x, spot.y, spot.z)
  }
  /** The mouse, or a finger, goes to a place in so long (s), `isDown` all the way. */
  *move(spot: Spot | (() => Spot), s = 0.5, isDown = false) {
    const find = () => this.at(typeof spot === 'function' ? spot() : spot)
    // (What it goes to may be only now on the page.)
    if (!find()) yield 0
    const first = find()
    if (!first) return
    const from = this.points?.[0] ?? { x: first.x + 46, y: first.y + 52 }
    for (let t = 0; t < s; t += this.dt) {
      const [to, k] = [find() ?? first, ease(Math.min(1, t / s))]
      this.point([{ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k }], isDown)
      yield 0
    }
    this.point([find() ?? first], isDown)
  }
  /** The mouse's button, or the finger, down where it is and up again; `cap`: that button, `does`, as it goes down. */
  *click(does: () => void, cap: string | string[] = 'left') {
    this.point(this.points, true)
    this.show({ held: [cap].flat() })
    does()
    yield 0.2
    this.point(this.points, false)
    this.show({ held: [] })
  }
  /** A key pressed; by touch, a button of the screen, or (`spot`) something else on it, tapped. */
  *press(cap: string | string[], spot: string, does: () => void) {
    if (this.isTouch) yield* this.move(spot, 0.45)
    const button = this.isTouch && (['jump', 'attack', 'reload', 'bag', 'chat', 'getOut'] as string[]).includes(spot) ? (spot as Control) : null
    this.point(this.points, this.isTouch)
    this.show({ held: [cap].flat(), pressed: button })
    yield 0.12
    does()
    yield 0.2
    this.show({ held: [], pressed: null })
    this.point(this.points, false)
  }
  /** What is in hand put to use: a click where the mouse is, or a tap on the attack button. */
  *use(does: () => void) {
    if (this.isTouch) yield* this.press([], 'attack', does)
    else yield* this.click(does)
  }
  /** What is in hand eaten or put to use, which takes so long (s): begun by a press, or, `isHeld`, for as long as that is held. */
  *consume(s: number, isHeld: boolean) {
    const { hand, pack } = this.shown
    const { motion } = this.model.userData
    const begin = () => (motion.use(s, isSwallowed(gearOf(pack[hand]!.kind) as Food)), this.show({ using: { slot: hand, s, from: performance.now() } }))
    if (isHeld) {
      if (this.isTouch) yield* this.move('attack', 0.45)
      this.point(this.points, true)
      this.show(this.isTouch ? { pressed: 'attack' } : { held: ['left'] })
      begin()
    } else yield* this.use(begin)
    yield s - (isHeld ? 0 : 0.2)
    motion.stopUse()
    const { kind, n } = pack[hand]!
    this.show({ using: this.shown.using && { ...this.shown.using, isDone: true }, held: [], pressed: null })
    this.put(hand, n > 1 ? thing(kind, n - 1) : null)
    this.point(this.points, false)
  }
  /** `each` with every frame for so long (s), told how far through it is, smoothly, 0 to 1. */
  *during(s: number, each: (k: number) => void) {
    for (let t = 0; t < s; t += this.dt) {
      each(ease(Math.min(1, t / s)))
      yield 0
    }
    each(1)
  }
  private turn = NORTH_TURN
  /** What the camera has straight up, as the compass shows it. */
  camera: Camera = 'north'
  faceNorth() {
    this.face(NORTH_TURN)
    this.camera = 'north'
  }
  /** The way they face straight up. */
  faceForward() {
    this.face(this.me.facing - Math.PI - FIRST_WAY)
    this.camera = 'forward'
  }
  private face(rad: number) {
    this.turn = rad
    this.stage.turning.face(rad)
  }
  /** The camera turned by hand to an angle (turning.ts). */
  turnTo(rad: number) {
    this.camera = 'free'
    this.stage.turning.by(rad - this.turn)
    this.turn = rad
  }
  /** The land dragged so far to the right (px). */
  lookAside(px: number) {
    const by = this.stage.overGround(px, 0)
    this.aside = { x: -by.x, z: -by.z }
  }
  placeOf(name: string) {
    return this.page.placeOf(name) ?? this.size
  }
  /** Before them, to the picture's right, at breast height. */
  get middle() {
    const at = this.across([2.2, 0.4])
    return { x: this.home.x + at.x, y: this.me.floor + 1, z: this.home.z + at.z }
  }
  /** The picture's middle, and its width (px). */
  get size() {
    const { clientWidth: w, clientHeight: h } = this.stage.canvas.parentElement!
    return { x: w / 2, y: h / 2, w }
  }

  // ── Its frames ──

  start() {
    this.last = performance.now()
    const turn = (now: number) => {
      this.raf = requestAnimationFrame(turn)
      // (The first picture's time may be before `last`: it is when that picture was begun, and making the stage took a part of it. Back in time the zoom runs away, and the page with it.)
      this.dt = Math.min(FRAME_S_MAX, Math.max(0, now - this.last) / 1000)
      this.last = now
      this.frame(this.dt)
    }
    this.raf = requestAnimationFrame(turn)
  }
  private dt = 0
  resize(w: number, h: number) {
    if (w && h) this.stage.resize(w, h)
  }
  end() {
    cancelAnimationFrame(this.raf)
    this.stage.end()
  }

  /** So far right on the picture and up it, over the ground (units), with north up: no one walks while the camera is turned. */
  private across([right, up]: Way) {
    const [x, z] = NORTH_RIGHT
    return { x: x * right + z * up, z: z * right - x * up }
  }
  private floorAt({ x, z }: { x: number; z: number }) {
    return this.isIndoors ? FLOOR_Y : this.grid.floorUnder(x, z, this.me.y + 0.6)
  }

  private frame(dt: number) {
    const { me, stage } = this
    // (Nothing is done until there is ground to do it on; a car under way goes on.)
    if ((stage.isWhole || this.car?.isIn) && this.steps && (this.waitS -= dt) <= 0) {
      let step = this.steps.next()
      // (Its first step at once: no frame of the one between two rounds, out of doors.)
      if (step.done) this.again(), (step = this.steps.next())
      this.waitS = step.value || 0
    }
    const was = { x: me.x, z: me.z }
    const v = WALK.v * (this.isRunning ? WALK.runTimes : 1) * dt
    if (this.to) {
      const [dx, dz] = [this.to.x - me.x, this.to.z - me.z]
      const far = Math.hypot(dx, dz)
      if (far <= v) Object.assign(me, this.to), (this.to = null)
      else (me.x += (dx / far) * v), (me.z += (dz / far) * v), (me.facing = turnTo(me.facing, Math.atan2(dx, dz), 1 - Math.exp(-dt * TURN_K)))
    } else if (this.way[0] || this.way[1]) {
      const by = this.across(this.way)
      me.x += by.x * v
      me.z += by.z * v
      me.facing = turnTo(me.facing, Math.atan2(by.x, by.z), 1 - Math.exp(-dt * TURN_K))
    }
    if (me.vy || me.y > me.floor) {
      me.vy -= GRAVITY * dt
      me.y += me.vy * dt
      if (me.y <= me.floor) (me.y = me.floor), (me.vy = 0)
    } else me.y = me.floor = this.floorAt(me)
    me.leap += ((me.y > me.floor ? 1 : 0) - me.leap) * (1 - Math.exp(-dt * LEAP_K))
    stepOn(me, Math.hypot(me.x - was.x, me.z - was.z), dt)
    if (this.car?.isIn) this.moveCar(this.car, dt)
    this.model.visible = !this.car?.isIn
    stage.hold(this.model, this.inHand?.kind ?? null)
    this.model.position.set(me.x, me.y, me.z)
    stage.move(this.model, { facing: me.facing, vx: dt ? (me.x - was.x) / dt : 0, vz: dt ? (me.z - was.z) / dt : 0, vy: me.vy, stride: me.stride, step: me.step, leap: me.leap }, dt)
    if (this.blowS !== null && (this.blowS -= dt) <= 0) (this.blowS = null), this.land()
    this.moveRobot(dt)
    const look = this.isIndoors ? { x: originOf(0).x + LOOK_IN.x, z: originOf(0).z + LOOK_IN.z } : { x: this.home.x + this.gone.x, z: this.home.z + this.gone.z }
    stage.draw(look.x + this.aside.x, me.floor + CHEST_H, look.z + this.aside.z, 1, DAY, dt, this.turnKeys)
  }
  private moveCar(car: Car, dt: number) {
    const by = car.way && this.across(car.way)
    const wheel = by ? { ...stickWheel(car, by.x, by.z, Math.hypot(by.x, by.z)), isBraking: false } : car.wheel
    if (dt) drive(car, car.look, wheel, 1, dt, this.grid, [])
    this.stage.putCar(car.model, car, car, dt)
    Object.assign(this.me, { x: car.x, y: car.y, z: car.z, floor: car.y })
    const k = 1 - Math.exp(-dt * FOLLOW_K)
    this.gone.x += (car.x - this.home.x - this.gone.x) * k
    this.gone.z += (car.z - this.home.z - this.gone.z) * k
  }
  private moveRobot(dt: number) {
    const z = this.robot
    if (!z) return
    const info = robotOf('humanoid')
    z.t += dt
    z.redS = Math.max(0, z.redS - dt)
    const k = 1 - Math.exp(-dt * PUSH_K)
    z.x += z.push.x * k
    z.z += z.push.z * k
    z.push = { x: z.push.x * (1 - k), z: z.push.z * (1 - k) }
    const far = this.farOff
    const was = { x: z.x, z: z.z }
    let went = 0
    if (z.deadS !== null) z.deadS += dt
    else if (far > info.reach && z.redS === 0) {
      went = info.v * dt
      z.x += ((this.me.x - z.x) / far) * went
      z.z += ((this.me.z - z.z) / far) * went
      z.facing = Math.atan2(this.me.x - z.x, this.me.z - z.z)
    }
    stepOn(z, went, dt)
    z.model.position.set(z.x, z.y, z.z)
    this.stage.move(z.model, { facing: z.facing, vx: dt ? (z.x - was.x) / dt : 0, vz: dt ? (z.z - was.z) / dt : 0, vy: 0, stride: z.stride, step: z.deadS === null ? z.step : 0, leap: 0, isAfter: far < AFTER_R ? 1 : 0, deadS: z.deadS }, dt)
    this.stage.redden(z.model, z.redS > 0, 0, isOut(z.deadS))
  }
}

/** The picture's right over the ground (x, z), with north up. */
const NORTH_RIGHT = [Math.cos(FIRST_WAY + NORTH_TURN), -Math.sin(FIRST_WAY + NORTH_TURN)] as const
/** What of the flat is looked at, from its north-west corner. */
const LOOK_IN = { x: 2.2, z: 2 }

/** Something new to carry. */
export const thing = (kind: GearKind, n = 1, loaded?: number): Stack => ({ ...newStack(kind, Date.now(), n), ...(loaded !== undefined && { loaded }) })
