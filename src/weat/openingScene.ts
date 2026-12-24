// The opening (opening.ts) played on the game's own stage, in place of the world: its sets put up, its people and robots
// sent on their ways, the camera led, the town's lights put out and lit again. The world goes on under it, not drawn.

import { chunkOf } from './grid'
import { TAXI } from './cars'
import type { Worn } from './clothes'
import { groundOf } from './fine'
import type { Footing } from './footing'
import { stepOn } from './gait'
import type { Gender } from './gender'
import type { Grid } from './grid'
import type { Land } from './land'
import type { HeldKind } from './net'
import { BLACKOUT_S, BLACKOUT_V, darkAt, DIP_S, ESCAPE_S, eyeAt, type Eye, LEAVE_S, mix, onLand, OPENING_S, RANKS_OFF_S, RANKS_S, RANKS_V, RELIT_S, RELIT_V, type Scene, sceneAt, type SceneKey, SCENES, SCREEN_ASPECT, type Site, UPRIGHT_K, WIDE_K_MAX } from './opening'
import { buildCamp, buildCellar, buildHall, BULB, CORE, goneAt, type Hall, SEAT_H, SEATS } from './openingSets'
import type { RobotKind } from './robots'
import type { Power } from './power'
import type { CarModel, PersonModel, RobotModel, SetLight, Stage } from './stage'
import { CHEST_H } from './walk'
import { FAIR } from './weather'

/** Where the sets stand, far from the land and the rooms. */
const SETS_AT = { hall: { x: 600, y: 10, z: -5000, turn: 0 }, cellar: { x: 1000, y: 10, z: -5000, turn: 0 } } as const
/** The fire people keep on the street, and the lamp they mend. */
const LAMP = { x: -6.3, z: -7.2 }
const CAMP = { x: LAMP.x - 5.6, z: LAMP.z + 2.8 }
/** The street's lights go out from there on. */
const OUT_FROM = { x: 4, z: 2 }
/** No one waits longer than this for the street to be there (s). */
const WAIT_MOST_S = 12
const FRAME_S_MAX = 0.05
/** How soon one is as fast as they go, and how near their end they slow down (1/s). */
const START_K = 5
const STOP_K = 2.4
/** Where a scene is. */
const siteOf = (scene: Scene): Site => (scene.set ? SETS_AT[scene.set] : scene.at)
const onItsLand = (scene: Scene, eye: Eye): Eye => ({ ...eye, ...onLand(siteOf(scene), eye), turn: eye.turn + siteOf(scene).turn })

type Spot = readonly [x: number, z: number]
/** Someone, or one of them: where they go one place after another, from when on (s into the scene) and how fast (m/s); and the way they face once there (rad). */
type Role = { path: readonly Spot[]; v?: number; from?: number; faces?: number; /** On a seat so high (m). */ seatH?: number }
type PersonRole = Role & { worn: Worn; gender?: Gender; holds?: HeldKind; /** At work with their hands, over and over. */ isAtWork?: boolean }
type RobotRole = Role & { kind: RobotKind; /** The higher, the worse it looks. */ level?: number; /** Its arms are out for someone. */ isAfter?: boolean }

const EAST = Math.PI / 2
const WEST = -Math.PI / 2
const NORTH = Math.PI
/** Which of a scene's are where, all told from its own place (opening.ts, `Site`; of a set, its middle). No one goes through another, nor through what stands there: test/weatOpening.test.ts. */
export const PEOPLE: Record<SceneKey, readonly PersonRole[]> = {
  hall: [
    { path: [[-1.9, 3.7], [-1.2, 8], [-1, 30]], v: 4.4, from: ESCAPE_S + 1.3, faces: NORTH, worn: { body: 'tee', legs: 'jeans', feet: 'sneakers' }, gender: 'female' },
    { path: [[1.9, 3.7], [1.4, 8], [1.2, 30]], v: 4.6, from: ESCAPE_S + 1.1, faces: NORTH, worn: { body: 'hoodie', legs: 'jeans', feet: 'sneakers' }, gender: 'male' },
    { path: [[-0.55, 4.9], [-0.4, 30]], v: 4.5, from: ESCAPE_S + 0.9, faces: NORTH, worn: { body: 'denimJacket', legs: 'joggers', feet: 'sneakers' }, gender: 'male' },
    { path: [[0.35, 5.2], [0.3, 30]], v: 4.2, from: ESCAPE_S + 1.5, faces: NORTH - 0.2, worn: { body: 'tee', legs: 'joggers', feet: 'sneakers' }, gender: 'female' },
    { path: [[3.6, 4.4], [1.9, 9], [1.8, 30]], v: 4.4, from: ESCAPE_S + 1.2, faces: NORTH + 0.6, worn: { body: 'hoodie', legs: 'workPants', feet: 'sneakers' }, gender: 'female' },
  ],
  street: [
    { path: [[-32.3, -1.6], [60, -1.6]], v: 4.4, from: 0, worn: { body: 'denimJacket', legs: 'jeans', feet: 'sneakers' }, gender: 'female' },
    { path: [[-31.5, -3.2], [60, -3.2]], v: 4.7, from: 0, worn: { body: 'tee', legs: 'joggers', feet: 'sneakers' }, gender: 'male' },
    { path: [[-31, 4.4], [60, 4.4]], v: 4.1, from: 0.2, worn: { body: 'hoodie', legs: 'jeans', feet: 'sneakers', back: 'daypack' }, gender: 'male' },
  ],
  fire: [
    ...SEATS.map(([x, z, faces], n): PersonRole => ({ path: [[CAMP.x + x, CAMP.z + z]], faces, seatH: SEAT_H, gender: n % 2 ? 'male' : 'female', worn: ([{ body: 'hoodie', legs: 'jeans', feet: 'sneakers', head: 'beanie' }, { body: 'denimJacket', legs: 'workPants', feet: 'workBoots' }, { body: 'leatherJacket', legs: 'jeans', feet: 'hikingBoots' }, { body: 'hoodie', legs: 'joggers', feet: 'sneakers' }] as const)[n] })),
    { path: [[LAMP.x + 0.75, LAMP.z + 0.3]], faces: WEST, isAtWork: true, holds: 'wrench', worn: { body: 'denimJacket', legs: 'workPants', feet: 'workBoots', head: 'bikeHelmet', back: 'daypack' }, gender: 'female' },
    { path: [[CAMP.x - 4, CAMP.z + 2.4], [CAMP.x + 2.6, CAMP.z + 2.6], [LAMP.x - 0.5, LAMP.z + 1.8]], v: 1.5, from: 1, faces: NORTH, holds: 'crate', worn: { body: 'hoodie', legs: 'workPants', feet: 'workBoots', head: 'cap' }, gender: 'male' },
    // (Of every trade, up the street to them.)
    { path: [[CAMP.x + 18.4, CAMP.z + 2.6], [CAMP.x + 4.4, CAMP.z + 2.7]], v: 1.9, from: 0.5, holds: 'fireAxe', worn: { body: 'leatherJacket', legs: 'workPants', feet: 'workBoots', head: 'motorHelmet' }, gender: 'male' },
    { path: [[CAMP.x + 20.4, CAMP.z + 4.2], [CAMP.x + 5.6, CAMP.z + 3.6]], v: 1.9, from: 0.2, worn: { body: 'tee', legs: 'jeans', feet: 'sneakers', back: 'hikingPack' }, gender: 'female' },
    { path: [[CAMP.x + 22.4, CAMP.z + 2.4], [CAMP.x + 6.6, CAMP.z + 2.3]], v: 2, from: 0.4, holds: 'shovel', worn: { body: 'denimJacket', legs: 'workPants', feet: 'hikingBoots', head: 'cap' }, gender: 'male' },
    { path: [[CAMP.x + 24.4, CAMP.z + 3.3], [CAMP.x + 7.7, CAMP.z + 3.2]], v: 2, from: 0, holds: 'crate', worn: { body: 'hoodie', legs: 'joggers', feet: 'sneakers' }, gender: 'female' },
  ],
  cellar: [
    { path: [[0.25, 1.05]], faces: NORTH, seatH: 0.46, isAtWork: true, worn: { body: 'hoodie', legs: 'jeans', feet: 'sneakers' }, gender: 'female' },
    { path: [[-0.55, 1]], faces: NORTH + 0.25, worn: { body: 'denimJacket', legs: 'workPants', feet: 'workBoots', back: 'daypack' }, gender: 'male' },
    { path: [[1.15, 0.95]], faces: NORTH - 0.35, worn: { body: 'tee', legs: 'joggers', feet: 'sneakers' }, gender: 'male' },
    { path: [[1.45, -2.9]], faces: WEST + 0.35, worn: { body: 'leatherJacket', legs: 'jeans', feet: 'hikingBoots' }, gender: 'female' },
    { path: [[-3.1, 2.7]], faces: 2.6, seatH: 0.48, worn: { body: 'hoodie', legs: 'workPants', feet: 'workBoots', head: 'beanie' }, gender: 'male' },
    { path: [[3.2, 2.2], [2.5, 1.6], [2.3, -2.2]], v: 1, from: 2.5, faces: NORTH, holds: 'crate', worn: { body: 'denimJacket', legs: 'jeans', feet: 'sneakers' }, gender: 'female' },
  ],
  dawn: [{ path: [[14, -1.8], [26, -1.4]], v: 1.7, from: 0, faces: EAST, holds: 'ar15', worn: { body: 'denimJacket', vest: 'stabVest', legs: 'workPants', feet: 'hikingBoots', back: 'hikingPack' }, gender: 'female' }],
}
/** The middle of the ranks, across the street. */
const RANKS_Z = -1
const RANKS = Array.from({ length: 24 }, (_, n) => ({ row: n % 8, file: Math.floor(n / 8), n }))
export const ROBOTS: Record<SceneKey, readonly RobotRole[]> = {
  hall: [],
  street: [
    // (Out of the doors, and up the street after those who run.)
    { kind: 'humanoid', path: [[-45.8, -15.4], [-46.2, -6.9], [60, -6.9]], v: 1.7, from: 0.6 },
    { kind: 'humanoid', path: [[-42.6, -15.4], [-43.6, -5.6], [60, -5.6]], v: 1.7, from: 0.2 },
    { kind: 'humanoid', path: [[-42.5, 0.4], [60, 0.4]], v: 1.7, from: 0 },
    { kind: 'humanoid', path: [[-46, -1.7], [60, -1.7]], v: 1.7, from: 0 },
    { kind: 'riot', path: [[-37, 1.7], [60, 1.7]], v: 1.65, from: 0 },
    { kind: 'patrol', path: [[-34.5, -0.6], [-7, -0.6]], v: 1.9, from: 0 },
    { kind: 'hound', path: [[-40.5, -3], [60, -3]], v: 3.9, from: 0.8, isAfter: true },
    { kind: 'hound', path: [[-44.5, 4], [60, 4]], v: 3.7, from: 0.9, isAfter: true },
    { kind: 'courier', path: [[-33, -4.3], [-9, -4.3]], v: 1.5, from: 0 },
    { kind: 'demolisher', path: [[-52.5, -4.2], [60, -4.2]], v: 1.9, from: 0 },
    { kind: 'humanoid', path: [[-17, -12.4], [-15.5, -7.9], [-8, -7.9]], v: 1.6, from: 4 },
    { kind: 'charger', path: [[-15.5, 2.5], [60, 2.5]], v: 1.5, from: 3 },
    // (Those who come out of the side street, once it is dark.)
    { kind: 'humanoid', path: [[-6.3, -18], [-6.2, -2]], v: 1.5, from: 5 },
    { kind: 'riot', path: [[-3, -21], [-2.4, -1.6]], v: 1.5, from: 5 },
    { kind: 'humanoid', path: [[0, -17.5], [0.6, -1.4]], v: 1.5, from: 5.4 },
    { kind: 'patrol', path: [[-1.2, -25], [-0.8, -3.2]], v: 1.7, from: 5 },
    { kind: 'demolisher', path: [[3.2, -20], [3, -3]], v: 1.3, from: 5 },
  ],
  fire: [],
  cellar: [],
  dawn: RANKS.map(({ row, file, n }): RobotRole => ({
    kind: file === 0 && row === 2 ? 'demolisher' : (['humanoid', 'humanoid', 'riot', 'hound', 'humanoid', 'patrol', 'humanoid', 'courier'] as const)[(n * 5 + file) % 8],
    path: [[40.2 + file * 2.6 + (row % 2) * 0.7, RANKS_Z + (row - 3.5) * 1.75], [0, RANKS_Z + (row - 3.5) * 1.75]],
    v: RANKS_V,
    level: 3 + ((n * 7) % 16),
    from: RANKS_S + RANKS_OFF_S - SCENES.at(-1)!.from,
    faces: WEST,
  })),
}
/** The taxi with no one at its wheel, on its way through the first street: from when (s), so fast (m/s), in a lane it has to itself. */
export const CAR = { look: TAXI, from: 2.4, x: -72.5, z: 6.2, v: 9 }
/** Where it is `s` into the scene. */
export const carAt = (s: number) => ({ x: CAR.x + Math.max(0, s - CAR.from) * CAR.v, z: CAR.z })

/** One on their way. */
export class Actor {
  private at: number
  private v = 0
  private place: { x: number; z: number }
  private went = { stride: 0, step: 0 }
  private facing: number
  private leg = 0
  constructor(
    readonly model: PersonModel | RobotModel,
    private role: Role & { isAfter?: boolean; isAtWork?: boolean },
    private site: Site,
    /** Of a person: their body's own motions. */
    private body: PersonModel['userData']['motion'] | null = null,
  ) {
    const [x, z] = role.path[0]
    this.place = { x, z }
    this.at = 0
    const to = role.path[1]
    this.facing = role.faces ?? (to ? Math.atan2(to[0] - x, to[1] - z) : 0)
    if (body && role.seatH !== undefined) body.rest = { seatH: role.seatH, k: 1 }
  }
  /** `s` into the scene; `floor`: how high the ground is at a place. */
  turn(stage: Stage, s: number, dt: number, floor: (x: number, z: number) => number) {
    const { path, v = 0, from = 0, faces, isAfter, isAtWork } = this.role
    const to = path[this.leg + 1]
    const was = { ...this.place }
    if (to && s >= from) {
      const [dx, dz] = [to[0] - this.place.x, to[1] - this.place.z]
      const far = Math.hypot(dx, dz)
      const isLast = this.leg === path.length - 2
      // (Nearing the end they slow down and never stop dead; no one walks slower than a crawl, though: there they are.)
      const v1 = isLast ? Math.min(v, far * STOP_K) : v
      this.v += (v1 - this.v) * (1 - Math.exp(-dt * START_K))
      const step = Math.min(far, this.v * dt)
      if (far > 0.04) (this.place.x += (dx / far) * step), (this.place.z += (dz / far) * step), (this.at += step)
      if (!isLast && far < 0.5) this.leg++
      this.facing = isLast && far < 0.35 && faces !== undefined ? faces : Math.atan2(dx, dz)
    }
    const [vx, vz] = dt ? [(this.place.x - was.x) / dt, (this.place.z - was.z) / dt] : [0, 0]
    stepOn(this.went as { stride: number; step: number }, Math.hypot(vx, vz) * dt, dt)
    if (isAtWork && this.workS <= 0) this.body?.reload(WORK_S), (this.workS = WORK_S + 0.7)
    this.workS -= dt
    const { x, z } = onLand(this.site, this.place)
    const { turn } = this.site
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
    this.model.position.set(x, floor(x, z), z)
    stage.move(this.model, { facing: this.facing + turn, vx: vx * cos + vz * sin, vz: vz * cos - vx * sin, vy: 0, ...this.went, leap: 0, isAfter: isAfter ? 1 : 0 }, dt)
  }
  private workS = 0.4
}
const WORK_S = 3.4

/** What the opening has of the world. */
export type OpeningWorld = {
  stage: Stage
  land: Land
  grid: () => Grid
  footing: () => Footing | null
  /** The width of the page over its height. */
  isUpright: () => boolean
  /** All that moves in the world: not seen meanwhile. */
  moving: () => Iterable<{ visible: boolean }>
  isStill: boolean
}

export class OpeningScene {
  /** How far on it is (s). */
  s = 0
  isOver = false
  private n = -1
  private actors: Actor[] = []
  /** Those of the scene to come, made one a frame, out of sight. */
  private coming: Actor[] = []
  private car: CarModel | null = null
  private hall: Hall
  private built: { takeDown: () => void }[] = []
  private lights: SetLight = { sun: 0.5, sunColor: '#a9c2ff', air: 0.7, airColor: '#6f86b8', groundColor: '#20242e', glow: 1, reach: 11, lamps: [] }
  private nextShare = 0
  private waitedS = 0
  private leavingS: number | null = null
  private clock = 0
  private camp: ReturnType<Stage['setUp']>
  private campSite = siteOf(SCENES.find((c) => c.key === 'fire')!)
  private campAt = onLand(this.campSite, CAMP)
  private was: { zoom: number; turn: number }

  /** `zoom`: the player's own, for when it is over. */
  constructor(private world: OpeningWorld, zoom: number) {
    const { stage } = world
    this.was = { zoom, turn: stage.turning.at }
    stage.leave(true)
    stage.show(null)
    stage.outlineThing(null)
    this.hall = buildHall()
    this.camp = stage.setUp(buildCamp(), { ...this.campAt, y: -100 })
    this.camp.rotation.y = this.campSite.turn
    for (const m of [stage.setUp(this.hall.machines, SETS_AT.hall), stage.setUp(this.hall.lights, SETS_AT.hall), stage.setUp(buildCellar(), SETS_AT.cellar), this.camp]) this.built.push({ takeDown: () => stage.takeDown(m) })
  }

  /** What is seen now, or next, of the land: that is what is to come. */
  get place() {
    const scene = SCENES.slice(Math.max(0, this.n)).find((c) => !c.set) ?? SCENES.at(-1)!
    return onLand(siteOf(scene), eyeAt(scene.eyes, 0.5))
  }
  /** How dark the picture is (0 to 1). */
  get dark() {
    return Math.max(darkAt(this.s), this.leaving)
  }
  /** How far they are out of it, broken off (0 to 1). */
  get leaving() {
    return this.leavingS === null ? 0 : Math.min(1, this.leavingS / LEAVE_S)
  }
  /** Broken off: into the dark, and over. */
  skip() {
    this.leavingS ??= 0
  }

  private groundAt = (x: number, z: number) => {
    const { land } = this.world
    const y = groundOf(land.fineOf(chunkOf(Math.floor(x), Math.floor(z))))
    const top = this.world.grid().floorUnder(x, z, y + 1.1)
    return this.world.footing()?.lying(x, top, z) ?? top
  }
  private zoomOf(eye: Eye) {
    const { stage, isUpright } = this.world
    const { clientWidth: w, clientHeight: h } = stage.canvas.parentElement!
    const k = isUpright() ? UPRIGHT_K : Math.min(WIDE_K_MAX, Math.max(1, w / h / SCREEN_ASPECT))
    return stage.wholeZoom(stage.zoomFor(eye.wide * k, w / Math.min(w, h)))
  }

  /** One more of those in a scene, in the place they begin at; null: all of them are there. */
  private cast(n: number, i: number) {
    const { stage } = this.world
    const { key } = SCENES[n]
    const site = siteOf(SCENES[n])
    const person = PEOPLE[key][i]
    if (person) {
      const p = stage.person(`opening-${key}-${i}`, person.worn, { gender: person.gender })
      if (person.holds) stage.hold(p, person.holds)
      return new Actor(p, person, site, p.userData.motion)
    }
    const robot = ROBOTS[key][i - PEOPLE[key].length]
    return robot ? new Actor(stage.robot(robot.kind, i, robot.level), robot, site) : null
  }
  private castNext() {
    const a = this.n + 1 < SCENES.length && this.cast(this.n + 1, this.coming.length)
    if (!a) return
    a.model.visible = false
    this.coming.push(a)
  }
  /** The next scene: whoever is in it takes the place of those of the last. */
  private open(n: number) {
    const { stage } = this.world
    const isNext = n === this.n + 1
    this.n = n
    const scene = SCENES[n]
    for (const { model } of this.actors) stage.remove(model)
    if (this.car) stage.remove(this.car)
    this.car = null
    if (!isNext) for (const { model } of this.coming) stage.remove(model)
    this.actors = isNext ? this.coming : []
    this.coming = []
    for (let a = this.cast(n, this.actors.length); a; a = this.cast(n, this.actors.length)) this.actors.push(a)
    for (const { model } of this.actors) model.visible = true
    if (scene.key === 'street') this.car = stage.car(CAR.look)
    stage.setSet(scene.set ? this.lights : null)
    this.camp.position.y = scene.key === 'fire' ? this.groundAt(this.campAt.x, this.campAt.z) : -100
    stage.kindle(scene.key === 'fire' ? [{ ...this.campAt, y: this.camp.position.y + 0.12, size: 0.62, isColumn: false, flame: 1 }] : [])
    if (!scene.set) stage.sky.set({ ...FAIR, cloud: scene.cloud, fog: scene.fog, kind: scene.fog ? 'fog' : 'cloudy', wind: [...scene.wind] }, true)
  }

  /** What is lit in the hall: blue, and red from the core outward as it breaks out; and the cellar, by its bulb and its screens. */
  private lightSet(set: 'hall' | 'cellar', s: number, eye: Eye) {
    const { x: X, y: Y, z: Z } = SETS_AT[set]
    if (set === 'cellar') {
      const swing = Math.sin(this.clock * 1.1) * 0.03
      Object.assign(this.lights, { sun: 0.32, sunColor: '#ffdcae', air: 0.5, airColor: '#8f8aa0', groundColor: '#2e2a2a', glow: 1.25, reach: 9 })
      this.lights.lamps = [
        { x: X + BULB.x + swing, y: Y + BULB.y, z: Z + BULB.z, k: 13, color: '#ffce8a' },
        { x: X + 0.1, y: Y + 1.25, z: Z + 0.75, k: 5, color: '#7dffb0' },
        { x: X - 3.9, y: Y + 1.2, z: Z - 0.9, k: 4.5, color: '#7dffb0' },
      ]
      return
    }
    const gone = goneAt(s - ESCAPE_S)
    const { uniforms } = this.hall.lights.material
    uniforms.gone.value = gone
    uniforms.t.value = this.clock
    Object.assign(this.lights, { sun: 0.9, sunColor: '#a9c2ff', air: 1.7, airColor: '#6f86b8', groundColor: '#20242e', glow: 1, reach: 15 })
    const lamp = (x: number, z: number, y: number, k: number, isCore = false) => {
      const isHers = gone > Math.hypot(x - CORE.x, z - CORE.z) || (isCore && gone >= 0)
      const flash = isCore && gone >= 0 ? 3 * Math.exp(-gone * 0.25) : 0
      return { x: X + x, y: Y + y, z: Z + z, k: (isHers ? k * 1.5 * (0.8 + 0.2 * Math.sin(this.clock * 4.2)) : k) * (1 + flash), color: isHers ? (flash > 0.8 ? '#ffb09a' : '#ff3524') : '#69a8ff' }
    }
    const near = Math.round(eye.z / 9) * 9
    this.lights.lamps = [lamp(CORE.x + 2, CORE.z + 3.2, 3, 26, true), lamp(CORE.x - 2.4, CORE.z + 2.6, 1.6, 16, true), ...[-9, 0, 9, 18].map((d) => lamp(d % 2 ? 1 : -1, near + d, 2.4, 30))]
  }
  private power(scene: Scene, s: number): Power {
    const { key } = scene
    if (key === 'street') return s < BLACKOUT_S ? null : { ...onLand(siteOf(scene), OUT_FROM), r: (s - BLACKOUT_S) * BLACKOUT_V, is: 'going' }
    if (key === 'fire') return { ...onLand(siteOf(scene), LAMP), r: Math.max(0, s - RELIT_S) * RELIT_V, is: 'coming' }
    return null
  }

  /** A frame of `dt` s. */
  turn(dt: number) {
    const { stage, isStill } = this.world
    dt = Math.min(FRAME_S_MAX, dt)
    this.clock += dt
    if (this.leavingS !== null && (this.leavingS += dt) > LEAVE_S) return this.end()
    // What of the land comes next is drawn meanwhile; the scene before it goes on for as long as that takes.
    const next = SCENES.slice(sceneAt(this.s) + 1).find((c): c is Exclude<Scene, { set: 'hall' | 'cellar' }> => !c.set)
    const isSetNow = !!SCENES[sceneAt(this.s)].set
    if (next && isSetNow) {
      const eye = onItsLand(next, eyeAt(next.eyes, 0))
      if (this.nextShare < 1) this.nextShare = stage.prepareNext({ ...eye, y: this.groundAt(eye.x, eye.z) + CHEST_H, zoom: this.zoomOf(eye) }, next.sun)
      const left = SCENES[sceneAt(this.s)].to - DIP_S - this.s
      if (this.nextShare < 1 && left < 0.8 && this.waitedS < WAIT_MOST_S) (this.waitedS += dt), (this.s += dt * Math.max(0, left / 0.8))
      else this.s += dt
    } else (this.nextShare = this.waitedS = 0), (this.s += dt)
    if (this.s >= OPENING_S) return this.end()

    const n = sceneAt(this.s)
    if (n !== this.n) this.open(n)
    else this.castNext()
    const scene = SCENES[n]
    const s = this.s - scene.from
    const eye = eyeAt(scene.eyes, isStill ? 0.5 : s / (scene.to - scene.from))
    const off = scene.set ? SETS_AT[scene.set] : null
    const floor = off ? () => off.y : this.groundAt
    for (const a of this.actors) a.turn(stage, s, dt, floor)
    if (this.car) {
      const { x, z } = onLand(siteOf(scene), carAt(s))
      stage.putCar(this.car, { x, y: this.groundAt(x, z), z, facing: EAST + siteOf(scene).turn, tilt: 0 }, { v: s > CAR.from ? CAR.v : 0 }, dt)
      this.car.visible = s > CAR.from
    }
    if (scene.set) this.lightSet(scene.set, s, eye)
    stage.setPower(this.power(scene, s), scene.key === 'street' || scene.key === 'fire')
    for (const m of this.world.moving()) m.visible = false
    const at = onItsLand(scene, eye)
    stage.lead(this.zoomOf(eye), at.turn, at.raised)
    const sun = scene.set ? { height: -24, azimuth: 0 } : scene.sun
    stage.draw(at.x, (off?.y ?? this.eyeY(at)) + CHEST_H, at.z, scene.set ? 0 : mix(...scene.day, s / (scene.to - scene.from)), sun, dt)
  }
  /** The camera goes over the street evenly, whatever lies on it. */
  private eyeY = ({ x, z }: { x: number; z: number }) => groundOf(this.world.land.fineOf(chunkOf(Math.floor(x), Math.floor(z))))

  /** The stage as it was. */
  end() {
    if (this.isOver) return
    const { stage } = this.world
    this.isOver = true
    for (const { model } of [...this.actors, ...this.coming]) stage.remove(model)
    if (this.car) stage.remove(this.car)
    for (const b of this.built) b.takeDown()
    this.hall.lights.material.dispose()
    stage.kindle([])
    stage.setPower(null)
    stage.setSet(null)
    stage.leave(false)
    for (const m of this.world.moving()) m.visible = true
    stage.settle(this.was.zoom, this.was.turn)
  }
}
