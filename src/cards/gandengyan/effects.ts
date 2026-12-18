// The skill cards' effects on the gan deng yan table (vfx.ts), and a bomb's: one of each kind, sized by its strength and
// in its colour, the same for every card that names it. Nearly all of it is filmed beforehand (vfx/gandengyan), by its own light
// and by the room's, and stands in the scene where it is: what is cast on the table or over it (cast.ts), a storm, ice, a book.
// A chain is metal; and one lamp goes with them, where they are, that lights the table and has it cast shadows.
// Nothing is painted: no glow, no shadow.
//
// What is not filmed is a few instanced meshes, filled anew for each picture by whatever effects are on (Pool). With none
// on, they are hidden, and the lamp too.

import * as THREE from 'three'

import { FELT } from '../squareTable'
import { STAR_MS, WAVE_SPEED, type Look } from './acts'
import { Blasts, Bolts, Cast, Trails, type Place } from './cast'
import { Book, Film } from './film'
import { smooth } from './flight'
import { Ice, type HandAt } from './ice'
import { Storm, STORM_GONE_MS } from './storm'
import { Summons } from './summon'
import { SUMMON_LEAD_MS, type Summon, type VfxKind } from './vfx'
import { Whirl } from './whirl'

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)
const UP = V(0, 1, 0)
const AHEAD = V(0, 0, 1)
/** Of a paradox's picture, the part its star is in, at its middle. */
const STAR_PART = 0.34
const { lerp, clamp } = THREE.MathUtils

/** A number from 0 to 1, the same for the same `n`. */
function chance(n: number) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453
  return x - Math.floor(x)
}

/** Once its steps are done, an effect dies away over this long (ms), over what comes next. */
const FADE_MS = 480

/** Whom an effect reaches: where (on the baize), when (ms from the act's start), whose, and half the room their things take there (mm). */
export type Reach = { p: THREE.Vector3; at: number; seat: number; half: [x: number, z: number] }

/** Where an effect plays: all on the baize. */
export type Stage = {
  look: Look
  source: THREE.Vector3
  ends: Reach[]
  /** The middle of the baize as it is seen, and the ring a clock's face folds in to there (mm). */
  centre: THREE.Vector3
  ring: number
  deck: THREE.Vector3
  /** The play to be beaten, if any. */
  play: THREE.Vector3 | null
  /** Which way play goes round, from above. */
  spin: 1 | -1
  /** A paradox's: where its book is, facing the lens, how wide its picture is (mm), and which way right and up are on the screen; and the star of each step. */
  stand?: { p: THREE.Vector3; q: THREE.Quaternion; span: number; right: THREE.Vector3; up: THREE.Vector3 }
  stars?: Star[]
}

/** A star a paradox ends as: when it lands (ms from the act's start), where (that may move), and its colour. */
export type Star = { at: number; to: () => THREE.Vector3; colour: string }

/** A card an effect carries, now. */
export type Carried = { id: number; p: THREE.Vector3; q: THREE.Quaternion; t: number }

// The shapes.

const m4 = new THREE.Matrix4()
const q0 = new THREE.Quaternion()
const s0 = V()
const c0 = new THREE.Color()

/** Many of one shape: filled for each picture, from none. */
class Pool {
  mesh: THREE.InstancedMesh
  n = 0

  constructor(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    readonly most: number,
    isSolid = false,
  ) {
    this.mesh = new THREE.InstancedMesh(geo, mat, most)
    this.mesh.setColorAt(0, c0.set('#ffffff'))
    this.mesh.frustumCulled = false
    this.mesh.castShadow = this.mesh.receiveShadow = isSolid
    this.mesh.count = 0
  }

  clear() {
    this.n = 0
  }

  put(p: THREE.Vector3, q: THREE.Quaternion, sx: number, sy: number, sz: number, colour: THREE.Color) {
    if (this.n >= this.most || sx <= 0 || sy <= 0 || sz <= 0) return
    this.mesh.setMatrixAt(this.n, m4.compose(p, q, s0.set(sx, sy, sz)))
    this.mesh.setColorAt(this.n, colour)
    this.n++
  }

  done() {
    const { mesh } = this
    mesh.count = this.n
    mesh.visible = this.n > 0
    if (!this.n) return
    mesh.instanceMatrix.needsUpdate = true
    mesh.instanceColor!.needsUpdate = true
  }
}

/** A colour's light: its brightest part `k` times white (a colour too dark to give off any, a cold grey's). */
function light(colour: string, k: number, white = 0.1) {
  const c = new THREE.Color(colour)
  if (Math.max(c.r, c.g, c.b) < 0.06) c.set('#64748b')
  c.multiplyScalar(1 / Math.max(c.r, c.g, c.b))
  return c.lerp(WHITE, white).multiplyScalar(k)
}
const WHITE = new THREE.Color(1, 1, 1)
/** A scanner's light (核磁共振): cyan. */
const SCAN = new THREE.Color(0.45, 0.92, 1)
/** A flame's hottest, as a colour of light. */
const FLAME_HEART = new THREE.Color(1, 0.42, 0.08)

/** A spark. */
type Mote = { p: THREE.Vector3; v: THREE.Vector3; t0: number; life: number; size: number; drag: number; rise: number; colour: THREE.Color; }

type Effect = Stage & { t0: number; seed: number; hit: number; due: number; lines: THREE.Color; ink: THREE.Color }

/** What is cast, by what the card does (cast.ts). */
const THINGS = ['arc', 'clock', 'curse', 'murk', 'pyre', 'rift', 'scan', 'shaft', 'ward', 'zero'] as const
type Thing = (typeof THINGS)[number]
const CAST_OF: Partial<Record<VfxKind, (look: Look) => Thing[]>> = {
  // (人脸识别 is a trap that scans the face, not a curse's sigil.)
  curse: ({ skill }) => (skill === 'royalCurse' ? ['scan'] : ['curse']),
  fire: ({ doing, verb }) => (doing === 'burn' || doing === 'strike' || verb === 'damage' ? [] : ['pyre']),
  // (The strongest cold is all over the table at once; any other runs to the one it is for.)
  frost: ({ vfx }) => (vfx.power === 3 ? ['zero'] : []),
  light: ({ verb }) => (verb === 'guard' || verb === 'cancelPlay' || verb === 'reflect' ? ['ward'] : verb === 'leeway' ? ['rift'] : verb === 'removeTraps' ? ['scan', 'shaft'] : ['shaft']),
  lightning: () => ['arc'],
  shadow: () => ['murk'],
  time: () => ['clock'],
}
const castsOf = (look: Look) => CAST_OF[look.vfx.kind]?.(look) ?? []
/** Whether something streams off what it has flying. */
const hasTrails = ({ vfx, doing }: Look) => (vfx.kind === 'fire' && doing === 'carry') || (vfx.kind === 'shadow' && doing === 'carry')

/** Whether rocks fall on those it strikes. */
const hasRocks = ({ vfx, doing, verb }: Look) => vfx.kind === 'fire' && doing === 'strike' && verb === 'destroy'
/** A rock's fall (ms), how large it is (mm to a metre of its film: some 80 across), and where it comes from, over where it lands (mm). */
const FALL_MS = 680
const ROCK_SIZE = 108
const ROCK_FROM = new THREE.Vector3(250, 900, -380)

type Shock = { t0: number; at: THREE.Vector3; k: number; isBomb: boolean; isLanded: boolean }

/** A bomb's shock wave in the baize: this high and this wide (mm); and how long the table trembles after it (ms). */
const WAVE_HIGH = 11
const WAVE_WIDE = 46
const TREMBLE_MS = 1700
/** A stronger one's swell is wider, goes farther before it dies, and what it shook trembles for longer. */
const wideOf = (s: Shock) => WAVE_WIDE * Math.max(1, 1 + 0.3 * (s.k - 1))
/** How high its swell is, so far out (mm). */
const highOf = (s: Shock, r: number) => s.k * WAVE_HIGH * Math.exp(-r / (620 * Math.max(1, s.k))) * smooth(r / 40)
/** A card's corner from its middle (mm). */
const CARD_REACH = 54
const tremblesFor = (s: Shock) => TREMBLE_MS * Math.max(1, 1 + 0.35 * (s.k - 1))

export class Effects {
  /** What is solid, and what is not (smoke, flame, light: in no depth, so the occlusion finds nothing there). */
  private solid = new THREE.Group()
  private air = new THREE.Group()
  private lamp = new THREE.PointLight('#ffffff', 0, 0, 2)
  private spark: Pool
  private link: Pool
  private storm: Storm
  /** What a card casts, filmed. */
  private casts: Record<Thing, Cast>
  /** What goes off: bombs, blasts, rocks. */
  private blasts: Blasts
  private bolts: Bolts
  private trails: Trails
  /** Burning rocks, each at the head of its fire. */
  private rocks: Trails
  /** Where each thing with a trail was, and the way it flies (as fast as it does, mm a second). */
  private ways = new Map<number, { p: THREE.Vector3; v: THREE.Vector3; now: number }>()
  /** The sand and dust a minion drives out from under it as it lands (one at a time: the last). */
  private dust: Film
  /** A paradox's book, and the one that holds them all. */
  private book: Book
  private bookOfAll: Book
  /** The ice over the hand of a player with a turn to miss. */
  private frost: Ice
  /** The minions seen coming up out of their tokens. */
  private summons: Summons
  /** Where a seat's hand is now, for it. */
  handAt: (seat: number) => HandAt | null = () => null
  /** One more on its way. */
  private isLanding = false
  private landing: { at: THREE.Vector3; t0: number; size: number } | null = null
  private wave: THREE.Mesh
  private motes: Mote[] = []
  private effects: Effect[] = []
  private shocks: Shock[] = []
  /** The order of play turned round: a whirl round the turn's clock, and one for the clock it was round before, dying away there. */
  private whirls = [new Whirl(), new Whirl()]
  private last = 0
  private isWarm = false
  /** Something that stays has changed, to be drawn again once. */
  private isStale = false
  /** How bright the lamp is wanted, where, and in what colour, by what is on in this picture. */
  private want = { k: 0, p: V(), c: new THREE.Color() }

  constructor(
    private scene: THREE.Scene,
    baize: THREE.Material,
    gl: THREE.WebGLRenderer,
    private camera: THREE.Camera,
  ) {
    const basic = () => new THREE.MeshBasicMaterial({ color: '#ffffff' })
    this.spark = new Pool(new THREE.OctahedronGeometry(1), basic(), 420)
    this.link = new Pool(new THREE.TorusGeometry(1, 0.27, 7, 14), new THREE.MeshStandardMaterial({ metalness: 0.85, roughness: 0.34, envMapIntensity: 2.5 }), 110, true)
    this.storm = new Storm(gl)
    this.casts = Object.fromEntries(THINGS.map((k) => [k, new Cast(k, gl)])) as Record<Thing, Cast>
    this.bolts = new Bolts(gl)
    this.trails = new Trails(gl)
    this.rocks = new Trails(gl, 'meteor')
    this.blasts = new Blasts(gl)
    this.dust = new Film('dust', gl)
    this.frost = new Ice(gl)
    this.book = new Book('paradox', gl)
    this.bookOfAll = new Book('paradox-all', gl)
    this.summons = new Summons(gl)
    this.wave = new THREE.Mesh(waveGeometry(), baize)
    this.wave.receiveShadow = true
    this.wave.frustumCulled = false
    this.wave.visible = false
    this.solid.add(this.link.mesh, this.wave)
    this.air.add(this.spark.mesh, ...this.whirls.map((w) => w.mesh), this.storm.group, ...Object.values(this.casts).map((c) => c.group), this.blasts.group, this.bolts.mesh, this.trails.mesh, this.rocks.mesh, this.dust.mesh, this.frost.group, this.book.mesh, this.bookOfAll.mesh, this.summons.group)
    for (const p of this.pools) p.mesh.visible = false
    this.lamp.castShadow = true
    this.lamp.shadow.mapSize.set(512, 512)
    this.lamp.shadow.camera.near = 8
    this.lamp.shadow.camera.far = 1600
    this.lamp.shadow.bias = -0.002
    this.lamp.shadow.normalBias = 1
    this.lamp.shadow.radius = 3
    this.lamp.visible = false
    scene.add(this.solid, this.air, this.lamp)
    // What gives the occlusion nothing to find is left out of its own drawing of the scene (post.ts).
    scene.onBeforeRender = () => {
      this.air.visible = this.scene.overrideMaterial === null
    }
    scene.onAfterRender = () => {
      this.air.visible = true
    }
  }

  private get pools() {
    return [this.spark, this.link]
  }

  /** The layers the lamp's shadows are of, besides the scene's own (see room.ts, SHADOW_LAYER). */
  shadowsOf(layer: number) {
    this.lamp.shadow.camera.layers.enable(0)
    this.lamp.shadow.camera.layers.enable(layer)
  }

  /** Every shader made that an effect needs, and every other thing's with the lamp on: by `compile`, with all of it in the scene. */
  warm(compile: () => void) {
    if (this.isWarm) return
    this.isWarm = true
    const shown = [...this.pools.map((p) => p.mesh), ...this.storm.group.children, ...Object.values(this.casts).flatMap((c) => c.group.children), ...this.blasts.meshes, this.bolts.mesh, this.trails.mesh, this.rocks.mesh, this.dust.mesh, ...this.frost.warm, this.book.mesh, this.bookOfAll.mesh, this.wave, ...this.whirls.map((w) => w.mesh), ...this.summons.warm(this.steep, Object.keys(SUMMON_LEAD_MS) as Summon[])]
    const was = shown.map((m) => m.visible)
    for (const m of shown) m.visible = true
    this.lamp.visible = true
    this.storm.fetch(this.steep)
    for (const c of Object.values(this.casts)) c.fetch(this.steep)
    this.blasts.fetch(this.steep)
    this.bolts.fetch()
    this.trails.fetch()
    this.rocks.fetch()
    this.dust.fetch(this.steep)
    this.frost.fetch()
    this.book.fetch()
    this.bookOfAll.fetch()
    compile()
    shown.forEach((m, i) => (m.visible = was[i]))
    this.lamp.visible = false
  }

  /** How steeply the camera looks down (rad). */
  private get steep() {
    return Math.asin(-s1.set(0, 0, -1).applyQuaternion(this.camera.quaternion).y)
  }

  // What happens.

  start(stage: Stage, t0: number) {
    const { colour, kind } = stage.look.vfx
    // (Its pictures are there by the time it rises: the card is shown first.)
    if (kind === 'tornado') this.storm.load(this.steep)
    else if (!this.effects.some((e) => e.look.vfx.kind === 'tornado')) this.storm.unload()
    const things = castsOf(stage.look)
    for (const k of THINGS)
      if (things.includes(k)) this.casts[k].load(this.steep)
      else if (!this.effects.some((e) => castsOf(e.look).includes(k))) this.casts[k].unload()
    if (hasTrails(stage.look)) this.trails.load()
    else if (!this.effects.some((e) => hasTrails(e.look))) this.trails.unload()
    if (hasRocks(stage.look)) this.rocks.load()
    else if (!this.effects.some((e) => hasRocks(e.look))) this.rocks.unload()
    if (kind === 'lightning') this.bolts.load()
    else if (!this.effects.some((e) => e.look.vfx.kind === 'lightning')) this.bolts.unload()
    if (kind === 'fire' && stage.look.doing === 'strike') this.blasts.ready(stage.look.verb === 'destroy' ? stage.ends.length : 1 + stage.ends.length, this.steep)
    if (kind === 'frost' && stage.look.verb === 'skip') this.frost.ready()
    const book = kind === 'paradox' ? this.bookOf(stage.look) : null
    book?.load()
    for (const b of [this.book, this.bookOfAll]) if (b !== book && !this.effects.some((e) => e.look.vfx.kind === 'paradox' && this.bookOf(e.look) === b)) b.unload()
    if (stage.look.summon) this.summons.start(stage.look.summon, stage.source, t0, this.steep)
    this.effects.push({ ...stage, t0, seed: chance(t0), hit: 0, due: 0, lines: light(colour, 5), ink: light(colour, 1) })
  }

  /** A shock wave from `at`: a bomb's as its cards land, or a blast's (`k`: how strong, a bomb 1). */
  shock(at: THREE.Vector3, t0: number, k: number, isBomb: boolean) {
    this.shocks.push({ at: at.clone(), t0, k, isBomb, isLanded: false })
    if (isBomb) this.blasts.ready(1, this.steep)
  }

  /** A minion is on its way: what it drives out from under it made ready. */
  ready() {
    this.isLanding = true
    this.dust.load(this.steep)
  }

  /** A minion lands at `at` at `t0`, the dearer the harder (`hard`: 1 as it was filmed). */
  land(at: THREE.Vector3, t0: number, hard: number) {
    this.ready()
    this.isLanding = false
    this.landing = { at: at.clone(), t0, size: hard }
  }

  /** The seats whose hands are frozen over (game.ts, isFrozen); the others' thaw. `isAtOnce`: frozen already. */
  settle(now: number, missing: number[], isAtOnce: boolean) {
    this.isStale = true
    for (const s of this.frost.frozen) if (!missing.includes(s)) this.frost.thaw(s, now)
    for (const s of missing) this.frost.freeze(s, now, isAtOnce)
  }

  /** The order of play turned round: a whirl at `at` (mm: its middle, its turn, how far out), in the colour of the card that did it; null: none. */
  reverse(now: number, at: { p: THREE.Vector3; q: THREE.Quaternion; r: number; colour: string } | null) {
    let [on, off] = this.whirls
    if (at && on.isOn && !on.isBy(at.p, at.r)) [on, off] = this.whirls = [off, on]
    off.set(false, now)
    if (at) on.place(at)
    on.set(!!at, now)
    this.isStale = true
  }

  clear() {
    this.effects = []
    this.landing = null
    this.isLanding = false
    this.dust.unload()
    this.storm.unload()
    for (const c of Object.values(this.casts)) c.unload()
    this.blasts.clear()
    this.bolts.unload()
    this.trails.unload()
    this.rocks.unload()
    this.ways.clear()
    this.book.unload()
    this.bookOfAll.unload()
    this.summons.clear()
    this.shocks = []
    this.motes = []
    this.frost.clear()
    this.isStale = true
  }

  /** Whether a shock wave is on its way, or what it shook trembles yet. */
  get isShaking() {
    return this.shocks.length > 0
  }

  /** Where a shock wave has a thing at (x, z) now: thrown up (mm), tilted and turned (rad); `i`, how high in its pile; `scale`, how large; `wide`, how far from its heap's middle its cards lie (mm). Null: nowhere but its place. */
  joltAt(now: number, x: number, z: number, i: number, seed: number, scale = 1, wide = 0): { y: number; rx: number; ry: number; rz: number } | null {
    let out: { y: number; rx: number; ry: number; rz: number } | null = null
    for (const s of this.shocks) {
      const far = Math.hypot(x - s.at.x, z - s.at.z)
      // Borne up by the swell from when it comes under the near edge till it has left the far one: the cloth never over it.
      const r = (now - s.t0) * WAVE_SPEED
      const off = Math.max(0, Math.abs(r - far) - CARD_REACH * scale - wide) / wideOf(s)
      if (r > 0 && off < 1) {
        out ??= { y: 0, rx: 0, ry: 0, rz: 0 }
        out.y += highOf(s, r) * Math.cos((off * Math.PI) / 2) ** 2
      }
      const t = now - s.t0 - far / WAVE_SPEED
      if (t <= 0 || t > tremblesFor(s)) continue
      // The nearer the middle of the table, the harder.
      const near = Math.exp(-Math.hypot(x, z) / 300)
      const hard = s.k * (5 + 34 * near)
      const phase = (t / 160) * Math.PI
      const left = Math.exp(-t / 150)
      const rest = (1 - t / tremblesFor(s)) ** 2 * s.k * (0.35 + near)
      out ??= { y: 0, rx: 0, ry: 0, rz: 0 }
      const tilt = hard * 0.0052 * left
      const rx = tilt * Math.sin(phase * 1.18 + seed * 6) * (seed > 0.5 ? 1 : -1) + rest * 0.004 * Math.sin(t * 0.137 + seed * 9)
      const rz = tilt * Math.sin(phase * 0.93 + seed * 11) + rest * 0.004 * Math.sin(t * 0.151 + seed * 5)
      out.rx += rx
      out.rz += rz
      out.ry += hard * 0.004 * left * Math.sin(phase * 0.8 + seed * 4)
      // (Its corners never through the baize.)
      out.y += hard * (1 + i * 0.012) * left * Math.abs(Math.sin(phase)) + rest * 0.9 * (1 + Math.sin(t * 0.145 + seed * 8)) + (Math.abs(rx) * (49 * scale + wide) + Math.abs(rz) * (35 * scale + wide))
    }
    return out
  }

  /** How far the lens is shaken now (mm). */
  shudder(now: number): THREE.Vector3 | null {
    const out = V()
    let on = false
    for (const s of this.shocks) {
      const t = now - s.t0
      if (t <= 0 || t > tremblesFor(s)) continue
      on = true
      const k = s.k * (7 * Math.exp(-t / 160) + 1.1 * (1 - t / tremblesFor(s)) ** 2)
      out.x += k * 0.6 * Math.sin(t * 0.083)
      out.y += k * Math.sin(t * 0.101 + 1)
    }
    return on ? out : null
  }

  // Each picture.

  /** Everything as it is at `now`, the cards the effects carry where they are. Whether anything is still going on. */
  /** `glow`: where cards burn, and how bright (burn.ts). */
  step(now: number, carried: Carried[], glow: { p: THREE.Vector3; k: number } | null): boolean {
    const dt = clamp(now - this.last, 0, 50)
    this.last = now
    const isWhirling = this.whirls.map((w) => w.step(now)).some(Boolean)
    const isFreezing = this.frost.step(now, this.handAt)
    const isOn = isWhirling || isFreezing || this.effects.length > 0 || !!glow || this.landing !== null || this.blasts.isOn || this.shocks.length > 0 || this.motes.length > 0 || this.summons.isOn
    if (!isOn && !this.lamp.visible && !this.isStale) return false
    this.isStale = false
    for (const p of this.pools) p.clear()
    this.storm.hide()
    for (const c of Object.values(this.casts)) c.hide()
    this.bolts.hide()
    this.trails.at(now % 600000)
    this.rocks.at(now % 600000)
    this.book.hide()
    this.bookOfAll.hide()
    this.want.k = 0

    const summoned = this.summons.step(now, this.camera, this.steep)
    if (summoned) this.lit(summoned.p, summoned.k, summoned.colour)
    for (const e of this.effects) this.play(e, now - e.t0, dt, now, carried)
    this.effects = this.effects.filter((e) => now - e.t0 < e.look.end + this.goneMs(e.look))
    for (const s of this.shocks) this.playShock(s, now, dt)
    this.shocks = this.shocks.filter((s) => now - s.t0 < tremblesFor(s) + 600)
    if (glow) this.lit(a1.copy(glow.p).addScaledVector(p1.copy(this.camera.position).sub(glow.p).normalize(), 60), 2.2 * glow.k, FIRE, 90)
    this.drawLanding(now)
    this.blasts.step(now, this.camera, this.steep)
    this.drawMotes(now, dt)
    this.trails.done()
    this.rocks.done()
    for (const [id, w] of this.ways) if (now - w.now > 200) this.ways.delete(id)
    for (const p of this.pools) p.done()

    // (On while anything is, dark or not: put out between two flashes, every shader would be changed for the one without it and back.)
    const lit = this.effects.length > 0 || !!glow || this.shocks.some((s) => now - s.t0 < 700)
    this.lamp.visible = lit
    this.lamp.intensity = this.want.k
    if (this.want.k > 0) {
      this.lamp.position.copy(this.want.p)
      this.lamp.color.copy(this.want.c)
    }
    return isOn || lit
  }

  /** The lamp at `p`, `k` times as bright as the room's own light is `at` mm from it. The brightest wish of the picture is the one it has. */
  private lit(p: THREE.Vector3, k: number, colour: THREE.Color, at = 170) {
    const i = k * at * at
    if (i <= this.want.k) return
    this.want.k = i
    this.want.p.copy(p)
    this.want.c.copy(colour)
  }

  private mote(now: number, p: THREE.Vector3, v: THREE.Vector3, o: { life: number; size: number; colour: THREE.Color; drag?: number; rise?: number }) {
    if (this.motes.length > 520) return
    this.motes.push({ p: p.clone(), v, t0: now, drag: 1.6, rise: 0, ...o })
  }

  private drawMotes(now: number, dt: number) {
    const s = dt / 1000
    this.motes = this.motes.filter((m) => now - m.t0 < m.life)
    for (const m of this.motes) {
      const t = (now - m.t0) / m.life
      m.v.multiplyScalar(Math.exp(-m.drag * s))
      m.v.y += m.rise * s
      m.p.addScaledVector(m.v, s)
      if (m.p.y < 1.5) {
        m.p.y = 1.5
        m.v.y = Math.abs(m.v.y) * 0.3
      }
      // Drawn out along its way, as fast things are.
      const fast = m.v.length()
      const k = m.size * (1 + 0.6 * t) * (1 - t * t)
      if (fast > 1) q0.setFromUnitVectors(UP, s0.copy(m.v).multiplyScalar(1 / fast))
      else q0.identity()
      this.spark.put(m.p, q0, k, k * (1 + fast * 0.006), k, c0.copy(m.colour).multiplyScalar(1 - t * 0.7))
    }
  }

  /** How many of something that comes `rate` times a second come in this picture. */
  private some(rate: number, dt: number) {
    const n = (rate * dt) / 1000
    return Math.floor(n) + (Math.random() < n % 1 ? 1 : 0)
  }

  // The kinds.

  private kinds: Record<VfxKind, (e: Effect, s: number, env: number, rise: number, dt: number, now: number, carried: Carried[]) => void> = {
    tornado: (...a) => this.tornado(...a),
    frost: (...a) => this.cold(...a),
    fire: (...a) => this.fire(...a),
    lightning: (...a) => this.lightning(...a),
    shadow: (...a) => this.shadow(...a),
    light: (...a) => this.light(...a),
    curse: (...a) => this.curse(...a),
    time: (...a) => this.clock(...a),
    paradox: (e, s) => this.paradox(e, s),
  }

  private play(e: Effect, s: number, dt: number, now: number, carried: Carried[]) {
    const { look } = e
    if (s < look.from) return
    const rise = smooth((s - look.from) / Math.max(200, look.first - look.from + 120))
    const env = rise * (1 - smooth((s - look.end) / FADE_MS))
    this.kinds[look.vfx.kind](e, s, env, rise, dt, now, carried)
  }

  /** How long an effect takes to go, once its steps are done (ms). */
  private goneMs(look: Look) {
    return look.vfx.kind === 'tornado' ? STORM_GONE_MS : Math.max(FADE_MS, ...castsOf(look).map((k) => this.casts[k].goneMs))
  }

  /** Each of the effect's strikes as it lands, once. */
  private landed(e: Effect, s: number, lead = 0) {
    const out: Reach[] = []
    while (e.hit < e.ends.length && s >= e.ends[e.hit].at - lead) out.push(e.ends[e.hit++])
    return out
  }

  /** How much of the picture is a paradox's book, floating before the table, or a storm, a clock or a scanner over it (0 to 1). */
  get isBefore() {
    let most = this.storm.much
    for (const { look, t0 } of this.effects) {
      const t = this.last - t0 - look.from
      if (look.vfx.kind === 'time' || look.verb === 'removeTraps') most = Math.max(most, smooth(t / 200) * (1 - smooth((this.last - t0 - look.end) / 400)))
      if (look.vfx.kind === 'paradox') most = Math.max(most, smooth(t / 200) * (1 - smooth((t - STAR_MS.born) / 400)))
    }
    return most
  }

  private bookOf(look: Look) {
    return look.verb === 'allRules' ? this.bookOfAll : this.book
  }

  /**
   * A paradox's book over the table; then the star it has become, or, of several rules, the stars that one parts into,
   * each flying to its own place on the screen (Star), there as its step comes.
   */
  private paradox(e: Effect, s: number) {
    const { stand, stars = [] } = e
    if (!stand) return
    const book = this.bookOf(e.look)
    const isOfAll = book === this.bookOfAll
    const t = s - e.look.from
    const own = this.glowOf(e.look.vfx.colour)
    const white = WHITE
    if (!book.at(t, c1.copy(own).multiplyScalar(0.5))) return
    const { q, span } = stand
    const { born } = STAR_MS
    if (t < born || !stars.length) {
      // Out of the card as that goes: grown to its size.
      const grown = 1 - Math.exp(-t / 75) * (1 + t / 75) * 0.45
      const there = smooth(t / 130) * (1 - smooth((s - e.look.end) / FADE_MS))
      // (The star it becomes is in the card's colour.)
      const asStar = smooth((t - born + 320) / 320)
      // (Its own light in the book, the marks on its pages, less than a star's: its light is the colour's, not white.)
      book.put(stand.p, q, span * grown, 1, there, there * lerp(0.4, 1, asStar), isOfAll ? white : own, isOfAll ? 0 : asStar * 0.6)
      this.lit(p1.copy(stand.p), (0.35 + 2.4 * smooth((t - born + 420) / 300)) * there, isOfAll ? white : e.ink, 190)
      book.done()
      return
    }
    const n = stars.length
    const step = 4.5
    const trail = 26
    for (let k = 0; k < n; k++) {
      const star = stars[k]
      const colour = this.glowOf(star.colour)
      const land = star.at - e.look.from
      const leave = land - STAR_MS.flight
      const to = star.to()
      /** Where the star is `at` ms in, how large and how far round. */
      const way = (at: number, out: THREE.Vector3) => this.starAt(e, k, n, at, leave, to, out)
      const apart = n > 1 ? smooth((t - born) / (STAR_MS.part * 0.8)) : 1
      const tint = c1.copy(isOfAll ? white : colour).lerp(colour, apart)
      // (Into the pill: gone in a moment, the pill alight from it.)
      const left = 1 - smooth((t - land) / 110)
      if (left <= 0) continue
      const { size, turn } = way(t, p2)
      // The way it has just come, as the eye keeps it: the fainter the older, and none where it has stood still.
      const was = p3.copy(p2)
      for (let j = 1; j <= trail; j++) {
        const past = t - j * step
        if (past < born) break
        const { size: s1, turn: r1 } = way(past, a1)
        const moved = Math.min(1, a1.distanceTo(was) / (span * 0.009))
        was.copy(a1)
        const faint = left * 0.34 * (1 - j / (trail + 1)) ** 1.6 * moved
        if (faint > 0.004) book.put(a1, this.turned(q, r1), span * s1 * (1 - j * 0.022), STAR_PART, 0, faint, tint, 0)
      }
      book.put(p2, this.turned(q, turn), span * size * (0.6 + 0.4 * left), lerp(1, STAR_PART, smooth((t - born) / 260)), left, left * lerp(1 / n, 1, apart), tint, 0.6 * (isOfAll ? apart : 1))
      this.lit(p2, (2.75 * left) / (1 + (2 * Math.max(0, t - leave)) / STAR_MS.flight), colour, 190)
    }
    book.done()
  }

  /** The stars go round one another as they part, then each leaves as fast as it was going round, along an arc, the faster the nearer its place. */
  private starAt(e: Effect, k: number, n: number, t: number, leave: number, to: THREE.Vector3, out: THREE.Vector3) {
    const { p, span, right, up } = e.stand!
    const { born, part, flight } = STAR_MS
    const round = (at: number, put: THREE.Vector3) => {
      const s = Math.max(0, at - born)
      const r = n > 1 ? span * 0.15 * smooth(s / (part * 1.15)) : 0
      const a = Math.PI / 2 + (k / n) * 2 * Math.PI - e.spin * 0.0042 * (s - 130 * (1 - Math.exp(-s / 130)))
      return put.copy(p).addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r)
    }
    const u = clamp((t - leave) / flight, 0, 1)
    // (Each of several a smaller one.)
    const whole = n > 1 ? lerp(1, 0.72, smooth((t - born) / part)) : 1
    if (u <= 0) {
      round(t, out)
      return { size: whole, turn: 0 }
    }
    const from = round(leave, b0)
    round(leave + 1, b1).sub(from)
    // Slow at first, and there at its fastest.
    const g = 0.5 * u + 0.5 * u * u * u
    const far = b2.copy(to).sub(from).length()
    const side = n > 1 ? (k % 2 ? 1 : -1) : e.spin
    b1.multiplyScalar(flight / 1.5).add(from)
    b3.copy(to).addScaledVector(up, -far * 0.42).addScaledVector(right, side * far * 0.34)
    const v = 1 - g
    out
      .set(0, 0, 0)
      .addScaledVector(from, v * v * v)
      .addScaledVector(b1, 3 * v * v * g)
      .addScaledVector(b3, 3 * v * g * g)
      .addScaledVector(to, g * g * g)
    return { size: whole * lerp(1, 0.42, smooth(u)), turn: side * -5 * u * u }
  }

  private turned(q: THREE.Quaternion, turn: number) {
    return q0.setFromAxisAngle(AHEAD, turn).premultiply(q)
  }

  /** A colour as a light: as deep as it is, its brightest part 1. */
  private glowOf(colour: string) {
    const c = new THREE.Color(colour)
    const most = Math.max(c.r, c.g, c.b)
    // (A pale one deeper: in light it would be white.)
    return c.setRGB((c.r / most) ** 1.8, (c.g / most) ** 1.8, (c.b / most) ** 1.8)
  }

  private tornado(e: Effect, s: number, env: number, _rise: number, _dt: number, _now: number, _carried: Carried[] = []) {
    const { from, end } = e.look
    // Dark dust, with a little of the card's light on it.
    this.storm.show(s - from, end - from, e.centre, e.spin, c1.copy(WHITE).lerp(e.ink, 0.22), this.camera)
    this.lit(p1.copy(e.centre).setY(150), 1.5 * env, e.ink)
  }

  private cold(e: Effect, s: number, env: number, _rise: number, _dt: number, _now: number, _carried: Carried[] = []) {
    const { look } = e
    if (castsOf(look).includes('zero')) {
      // It goes off in the middle of the table, its front at their hands as they freeze over.
      this.landed(e, s)
      const by = (e.ends[0]?.at ?? look.first) - look.from
      const t = s - look.from
      this.casts.zero.show(t, look.end - look.from, [{ p: a2.copy(e.centre).setY(0), size: 1 }], this.glowOf(look.vfx.colour), this.camera, this.steep, by)
      // (Brightest as it breaks out, and still cold while the ice stands.)
      return this.lit(a1.copy(e.centre).setY(150), env * lerp(0.5, 2.2, smooth(t / 90) * (1 - smooth((t - by * 0.6) / 500))), e.ink, 200)
    }
    if (!e.due) {
      // Rime along the baize, to each of them by the time it is to be there; with nobody, a little way to the middle.
      e.due = e.t0 + look.from
      const ends = e.ends.length ? e.ends : [{ p: e.source.clone().lerp(e.centre, 0.6), at: look.from + 500 }]
      for (const end of ends) this.frost.run(e.source, end.p, e.due, Math.max(e.due + 300, e.t0 + end.at))
    }
    this.landed(e, s)
    this.lit(a1.copy(e.source).setY(80), 0.5 * env, e.ink, 120)
  }

  private drawLanding(now: number) {
    const l = this.landing
    if (!l) return
    const ms = now - l.t0
    // (Its way of flying is its place's: two side by side are not the same.)
    this.dust.show(ms, l.at, l.size, chance(l.at.x + l.at.z) > 0.5, this.camera, this.steep)
    if (ms < this.dust.ms) return
    this.landing = null
    if (this.isLanding) this.dust.rewind()
    else this.dust.unload()
  }

  private fire(e: Effect, s: number, env: number, _rise: number, dt: number, now: number, carried: Carried[]) {
    const { look } = e
    // (A flame's body in the card's colour, its heart nearer to yellow: never white, which a red one would turn pink.)
    // (What goes off is fire first, the card's second.)
    const blaze = light(look.vfx.colour, 1, 0).lerp(FLAME_HEART, look.doing === 'strike' ? 0.85 : 0.5)
    const flick = 0.8 + 0.2 * Math.sin(s * 0.041) + 0.15 * Math.sin(s * 0.093)
    // (What burns has its own: burn.ts.)
    if (look.doing === 'burn') return
    if (look.doing === 'strike' && look.verb === 'destroy') {
      // A burning rock out of the dark for each, down on it as the step comes.
      let low: THREE.Vector3 | null = null
      e.ends.forEach((end, i) => {
        const t = (s - (end.at - FALL_MS)) / FALL_MS
        if (t <= 0 || t >= 1) return
        // (Falling: the faster the farther.)
        const p = V().copy(ROCK_FROM).multiplyScalar(1 - (t * t * 0.5 + t * 0.5)).add(end.p)
        this.rocks.put(p, a3.copy(ROCK_FROM).normalize().negate(), ROCK_SIZE, 1, smooth(t / 0.06), 1, blaze, this.camera, i % 2 > 0)
        low = p
      })
      for (const end of this.landed(e, s)) {
        this.blasts.go(now, end.p, 1.3, blaze, this.steep)
        this.shock(end.p, now, 0.5, false)
        e.due = now
      }
      const flash = Math.max(0, 1 - (now - e.due) / 260)
      const at = low ?? e.ends[Math.min(e.hit, e.ends.length - 1)]?.p ?? e.source
      if (flash > 0 && e.hit) this.lit(a1.copy(e.ends[e.hit - 1].p).setY(60), 6 * flash, FIRE, 120)
      if (low) this.lit(at, 2.2, FIRE, 160)
      return
    }
    if (look.doing === 'strike' || (look.verb === 'damage' && !e.ends.length)) {
      // It counts down in flashes; then the blast.
      const until = look.first + 40
      if (s < until) {
        const beat = Math.sin(((s - look.from) / (until - look.from)) ** 1.6 * 9.4) ** 2
        this.lit(a1.copy(e.source).setY(50), 2.4 * beat, FIRE, 90)
        return
      }
      if (!e.due) {
        e.due = now
        this.blasts.go(now, e.source, 1.7, blaze, this.steep)
        this.shock(e.source, now, 0.45, false)
      }
      for (const end of this.landed(e, s)) this.blasts.go(now, end.p, 0.6, blaze, this.steep)
      this.lit(a1.copy(e.source).setY(90), 7 * Math.exp(-(now - e.due) / 170), FIRE, 170)
      return
    }
    // A ring of fire about where it comes from, and fire off every card it carries.
    const k = this.casts.pyre.show(s - look.from, look.end - look.from, [{ p: e.source, size: 0.85 }], blaze, this.camera, this.steep)
    let at = e.source
    let much = 1.6 * k
    for (const c of carried) {
      const held = env * smooth(c.t / 0.15) * (1 - smooth((c.t - 0.7) / 0.3))
      this.stream(c.id, c.p, now, 58, held, 0.8, blaze)
      for (let i = this.some(14 * held, dt); i > 0; i--) this.mote(now, p1.copy(c.p), V((Math.random() - 0.5) * 120, 90 + Math.random() * 130, (Math.random() - 0.5) * 120), { life: 800, size: 1.6, colour: e.lines, rise: 10, drag: 1 })
      if (held * 2 > much) {
        much = held * 2
        at = c.p
      }
    }
    this.lit(a1.copy(at).add(V(0, 46, 0)), much * flick, FIRE, 130)
  }

  /** What streams off a thing flying: the longer the faster; off one that hardly moves, up. */
  private stream(id: number, p: THREE.Vector3, now: number, wide: number, much: number, fire: number, ink: THREE.Color) {
    const w = this.ways.get(id) ?? { p: p.clone(), v: V(), now }
    if (now > w.now) {
      w.v.lerp(a3.copy(p).sub(w.p).multiplyScalar(1000 / (now - w.now)), 1 - Math.exp(-(now - w.now) / 45))
      w.p.copy(p)
      w.now = now
    }
    this.ways.set(id, w)
    // (Down the picture: so it streams up it.)
    a3.set(0, -1, 0).applyQuaternion(this.camera.quaternion).multiplyScalar(220).add(w.v)
    const fast = a3.length()
    this.trails.put(p, a3.multiplyScalar(1 / fast), wide, clamp(fast / 1100, 0.42, 1.15), much, fire, ink, this.camera, id % 2 > 0)
  }

  private lightning(e: Effect, s: number, env: number, _rise: number, _dt: number, now: number, carried: Carried[]) {
    const { look } = e
    const isStrike = look.doing === 'strike' || look.verb === 'damage'
    // (It flickers as it is struck again and again.)
    const flick = 0.5 + 0.5 * chance(Math.floor(now / 46) * 3.7)
    const from = p2.copy(e.source).setY(22).clone()
    // Arcs about where it comes from, and about each it reaches from when it does.
    const places = [{ p: e.source, size: isStrike ? 1.25 : 0.8 }, ...e.ends.map((end, i) => ({ p: end.p, size: isStrike ? 0.55 : 0.8, isFlipped: i % 2 === 0, much: smooth((s - (isStrike ? end.at : look.first)) / 60) }))]
    this.casts.arc.show(s - look.from, look.end - look.from, places, e.ink, this.camera, this.steep)
    this.lit(a1.copy(from).setY(90), 1.6 * env * flick, e.ink, 130)
    // A bolt to each: alive till what it brings has come, or for as long as a strike is.
    this.bolts.at(s - look.from)
    e.ends.forEach((end, i) => {
      const at = isStrike ? end.at : look.first
      const reach = clamp((s - at + 90) / 90, 0, 1)
      const much = isStrike ? 1 - smooth((s - at - 60) / 170) : 1 - smooth((s - look.end + 160) / 200)
      if (reach <= 0 || much <= 0) return
      const to = a2.copy(end.p).setY(14)
      this.bolts.put(from, to, much, reach, e.ink, this.camera, i % 2 > 0)
      if (reach >= 1) this.lit(p1.copy(to).setY(70), 2.4 * much * flick, e.ink, 120)
    })
    // And over every card it carries, from edge to edge.
    for (const c of carried) {
      const held = smooth(c.t / 0.1) * (1 - smooth((c.t - 0.8) / 0.2))
      const beat = Math.floor(now / 60)
      for (let i = 0; i < 3; i++) {
        if (chance(beat * 1.3 + i * 17 + c.p.x) > held) continue
        const edge = (n: number, side: number) => V((chance(beat + n) - 0.5) * 70, 2, side * (30 + 24 * chance(beat * 3 + n))).applyQuaternion(c.q).add(c.p)
        this.bolts.put(edge(i, 1), edge(i + 40, -1), 0.8 * held, 1, e.ink, this.camera, i % 2 > 0)
      }
    }
    this.bolts.done()
  }

  private shadow(e: Effect, s: number, env: number, _rise: number, _dt: number, now: number, carried: Carried[]) {
    const { look } = e
    // Black water and its feelers, where it takes hold and whom it reaches; over a place it only hides, as large as that is.
    const over = look.doing === 'mark' ? e.ends[0] : null
    const places = over ? [{ p: over.p, size: clamp(Math.max(...over.half) / 78, 0.8, 1.35) }] : [{ p: e.source, size: 1.15 }, ...e.ends.map((end, i) => ({ p: end.p, size: 1.15, isFlipped: i % 2 === 0, much: smooth((s - look.first) / 160) }))]
    const k = this.casts.murk.show(s - look.from, look.end - look.from, places, e.ink, this.camera, this.steep)
    this.lit(a1.copy(places[0].p).setY(90), 0.6 * k, e.ink, 110)
    // It goes with each card it carries, as smoke.
    for (const c of carried) this.stream(c.id, c.p, now, 62, env * smooth(c.t / 0.1) * (1 - smooth((c.t - 0.82) / 0.18)), 0.16, e.ink)
  }

  private light(e: Effect, s: number, env: number, _rise: number, dt: number, now: number, carried: Carried[]) {
    const { look } = e
    const t = s - look.from
    const end = look.end - look.from
    const flash = s > look.first ? Math.exp(-(s - look.first) / 160) : 0
    if (castsOf(look).includes('ward')) {
      // Panes of light close over whom it shields, whole as what comes strikes them.
      const p = e.ends[0]?.p ?? e.source
      const k = this.casts.ward.show(t, end, [{ p: a2.copy(p).setY(0), size: look.verb === 'guard' ? 0.56 : 1.4 }], e.ink, this.camera, this.steep, look.first - look.from)
      this.lit(a1.copy(p).setY(120), (0.7 + 3.4 * flash) * k, e.ink, 130)
      return
    }
    // Light falls on each it reaches; where it looks for something, on one after another.
    const aim = smooth(t / (look.first - look.from + 60))
    let places: Place[]
    if (look.verb === 'removeTraps') {
      const i = Math.max(0, e.ends.findIndex((x) => s < x.at + 520))
      const was = e.ends[i - 1]
      const to = (was?.p ?? e.source).clone().lerp(e.ends[i]?.p ?? e.centre, smooth((s - (was ? was.at + 520 : look.from)) / 420))
      places = [{ p: to, size: 0.95 }]
      // (Its light is the scanner's own cyan, whatever the card's.)
      this.casts.scan.show(t, end, [{ p: a2.copy(e.centre).setY(40), size: 1.35 }], SCAN, this.camera, this.steep)
    } else if (look.verb === 'leeway') {
      // The rule breaks over the play there is to beat, struck as the step comes; its pieces hang over it.
      const p = e.play ?? e.centre
      const k = this.casts.rift.show(t, end, [{ p, size: 1.85 }], e.ink, this.camera, this.steep)
      this.lit(a1.copy(p).setY(80), (1.2 + 2.4 * flash) * k, e.ink, 120)
      return
    }
    else places = e.ends.map((x, i) => ({ p: x.p, size: look.verb === 'swapHands' ? 1.1 : lerp(1.75, 1.35, aim), isFlipped: i % 2 > 0 }))
    const k = this.casts.shaft.show(t, end, places, e.ink, this.camera, this.steep)
    // (Cards go up through it where hands change places: the lamp over them, and less of it.)
    const isSwap = look.verb === 'swapHands'
    if (places.length) this.lit(a1.copy(places[0].p).setY(isSwap ? 320 : 150), (isSwap ? 0.8 + 0.5 * flash : 1.4 + 2.4 * flash) * k, e.ink, 150)
    for (const c of carried) {
      const held = env * smooth(c.t / 0.12) * (1 - smooth((c.t - 0.85) / 0.15))
      for (let i = this.some(70 * held, dt); i > 0; i--) {
        p1.set((Math.random() - 0.5) * 60, 0, (Math.random() - 0.5) * 84).applyQuaternion(c.q).add(c.p)
        this.mote(now, p1, V((Math.random() - 0.5) * 26, (Math.random() - 0.3) * 30, (Math.random() - 0.5) * 26), { life: 620, size: 1.6, colour: e.lines, drag: 0.8 })
      }
    }
    if (look.verb === 'swapHands' && carried.length) {
      a1.set(0, 0, 0)
      for (const c of carried) a1.add(c.p)
      this.lit(a1.multiplyScalar(1 / carried.length).add(V(0, 170, 0)), 0.9 * env, e.ink, 150)
    }
  }

  private curse(e: Effect, s: number, _env: number, _rise: number, _dt: number, _now: number, carried: Carried[]) {
    const { look } = e
    // A sigil burns itself into the baize under each of them, the stronger the larger.
    const ends = e.ends.length ? e.ends : [{ p: e.source }]
    if (look.skill === 'royalCurse') {
      // A scanner's ring stands over the one it has found, its line running over them.
      const k = this.casts.scan.show(s - look.from, look.end - look.from, ends.map(({ p }) => ({ p: p.clone().setY(40), size: 1.0 })), SCAN, this.camera, this.steep)
      this.lit(a1.copy(ends[0].p).setY(70), 1.6 * k, SCAN, 110)
      return
    }
    const size = 0.72 + 0.12 * look.vfx.power
    const k = this.casts.curse.show(s - look.from, look.end - look.from, ends.map(({ p }, i) => ({ p, size, isFlipped: i % 2 > 0 })), e.ink, this.camera, this.steep)
    // (One lamp: each in its turn would flicker, so the first has it.)
    this.lit(a1.copy(ends[0].p).setY(60), 2.1 * k * (0.86 + 0.1 * Math.sin(s * 0.021) + 0.06 * Math.sin(s * 0.047)), e.ink, 110)
    // A chain from the sigil to each card it pulls: out to it, then in with it.
    const steel = c1.copy(e.ink).lerp(WHITE, 0.4).multiplyScalar(0.7).clone()
    const reach = (from: THREE.Vector3, to: THREE.Vector3, k: number) => {
      const way = to.clone().sub(from)
      const l = way.length() * k
      const n = Math.min(44, Math.floor(l / 15))
      const along = way.clone().normalize()
      const q = new THREE.Quaternion().setFromUnitVectors(V(1, 0, 0), along)
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / Math.max(1, way.length() / 15)
        p1.copy(from).addScaledVector(way, t)
        p1.y += Math.sin(Math.PI * Math.min(1, t / Math.max(k, 0.01))) * 16 + Math.sin(s * 0.03 + i) * 1.5
        q0.setFromAxisAngle(s1.set(1, 0, 0), i % 2 ? Math.PI / 2 : 0)
        this.link.put(p1, q0.premultiply(q), 9.5, 6, 6, steel)
      }
    }
    e.ends.forEach((end, i) => {
      const c = p2.copy(end.p).setY(8).clone()
      const mine = carried.filter((x) => x.t < 0.97 && (e.ends.length < 2 || i === Math.min(e.ends.length - 1, carried.indexOf(x))))
      for (const x of mine) reach(c, x.p, Math.max(0.2, smooth(x.t / 0.12 + 0.5)))
      if (!mine.length && s < end.at + 60 && look.doing === 'carry') reach(c, p3.copy(look.verb === 'give' ? e.source : e.deck).setY(look.verb === 'give' ? 8 : 24), smooth((s - look.from) / (end.at - look.from + 1)))
    })
  }

  private clock(e: Effect, s: number, env: number, _rise: number, _dt: number, _now: number, _carried: Carried[]) {
    const { look } = e
    const p = p2.copy(e.centre).setY(0).clone()
    const k = this.casts.clock.show(s - look.from, look.end - look.from, [{ p, size: 1.2 + 0.5 * look.vfx.power }], e.ink, this.camera, this.steep)
    this.lit(a1.copy(p).setY(170), 1.1 * env * k, e.ink, 170)
  }

  /** A shock wave through the baize; a bomb's with its fire as it lands. */
  private playShock(s: Shock, now: number, dt: number) {
    const t = now - s.t0
    if (t < 0) return
    if (!s.isLanded) {
      s.isLanded = true
      if (s.isBomb) this.blasts.go(now, s.at, 1.45 + 0.95 * (s.k - 1), FLAME_HEART, this.steep)
    }
    const r = t * WAVE_SPEED
    const high = highOf(s, r)
    const isOver = r > FELT * 2.6 || high < 0.4
    // (Two at once: the last one's.)
    if (s === this.shocks.at(-1)) {
      this.wave.visible = !isOver
      if (!isOver) shapeWave(this.wave.geometry, s.at, r, high, wideOf(s))
    }
    if (s.isBomb) {
      this.lit(a1.copy(s.at).setY(80), 9 * s.k * Math.exp(-t / (110 * s.k)), FIRE, 170)
    }
  }

  dispose() {
    for (const p of this.pools) {
      p.mesh.geometry.dispose()
      ;(p.mesh.material as THREE.Material).dispose()
      p.mesh.dispose()
    }
    this.lamp.dispose()
    for (const w of this.whirls) w.dispose()
    this.storm.dispose()
    for (const c of Object.values(this.casts)) c.dispose()
    this.blasts.dispose()
    this.bolts.dispose()
    this.trails.dispose()
    this.rocks.dispose()
    this.dust.dispose()
    this.frost.dispose()
    this.book.dispose()
    this.bookOfAll.dispose()
    this.summons.dispose()
  }
}

const FIRE = new THREE.Color('#ff8a3a')

// (Worked with and thrown away within one drawing.)
const p1 = V()
const p2 = V()
const p3 = V()
const a1 = V()
const b0 = V()
const b1 = V()
const b2 = V()
const b3 = V()
const a2 = V()
const a3 = V()
const s1 = V()
const c1 = new THREE.Color()

const ROUND = 120
const ACROSS = 18

/** The swell in the baize: a ring of it, its corners moved as it goes (shapeWave). Its nap is the baize's own, by where it is. */
function waveGeometry() {
  const n = (ROUND + 1) * (ACROSS + 1)
  const g = new THREE.BufferGeometry()
  for (const [k, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(n * size), size).setUsage(THREE.DynamicDrawUsage))
  const at: number[] = []
  for (let i = 0; i < ROUND; i++)
    for (let j = 0; j < ACROSS; j++) {
      const a = i * (ACROSS + 1) + j
      at.push(a, a + ACROSS + 1, a + 1, a + 1, a + ACROSS + 1, a + ACROSS + 2)
    }
  g.setIndex(at)
  return g
}

function shapeWave(g: THREE.BufferGeometry, c: THREE.Vector3, r: number, high: number, wide: number) {
  const p = g.getAttribute('position')
  const n = g.getAttribute('normal')
  const uv = g.getAttribute('uv')
  const edge = FELT + 4
  for (let i = 0; i <= ROUND; i++) {
    const a = (i / ROUND) * 2 * Math.PI
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    for (let j = 0; j <= ACROSS; j++) {
      const k = i * (ACROSS + 1) + j
      const off = (j / ACROSS) * 2 - 1
      const d = Math.max(0, r + off * wide)
      // One swell, flat at both its edges.
      const h = high * Math.cos((off * Math.PI) / 2) ** 2
      const slope = d > 0 ? (-high * Math.PI * Math.sin(off * Math.PI)) / (2 * wide) : 0
      const x = clamp(c.x + cos * d, -edge, edge)
      const z = clamp(c.z + sin * d, -edge, edge)
      p.setXYZ(k, x, 0.08 + h, z)
      const l = Math.hypot(slope, 1)
      n.setXYZ(k, (-slope * cos) / l, 1 / l, (-slope * sin) / l)
      uv.setXY(k, x, -z)
    }
  }
  p.needsUpdate = n.needsUpdate = uv.needsUpdate = true
}

