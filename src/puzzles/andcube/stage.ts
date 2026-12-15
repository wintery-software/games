// andcube's board in 3D: its columns, the exit's pit, and the cube, in the dark, lit from above by a light
// box and a lamp that casts the shadows (all the light and shade the engine's: see CLAUDE.md). The camera
// looks down on the board from a corner, and turns round it a quarter at a time. The cube's moves play out
// here (game.ts says what they do): it slides, drops, falls into the void or into the exit.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import { RectAreaLightUniformsLib } from 'three/examples/jsm/lights/RectAreaLightUniformsLib.js'

import { sceneReady } from '@/layouts/curtain'
import { extentOf, nearestFitting } from '@/shared/camera'
import { Pacer } from '@/shared/pace'
import { Post } from '@/shared/post'
import { type RenderingKey, type SceneParts, applyRendering, isRenderingKey, isRigKey, renderingTuning } from '@/shared/rendering'
import { compileFor, quiet } from '@/shared/warm'
import { type Board, type Direction, type Move, DIRECTIONS, move, readLevel, type Level } from './game'
import { andcubeTuning as T } from './tuning'

/** A column's side (mm), the gap between two, the cube's side, its edges' rounding. */
const CELL = 100
const GAP = 4
const CUBE = 84
const ROUND_R = 7
/** The exit's pit: its opening and its depth (deep enough for the cube to go in below the top). */
const PIT = 92
const PIT_DEPTH = 94
/** The columns stand on nothing: their feet this far below height 0. */
const FOOT = CELL

/** The dark round the board, and the page's colour at its top (nav.ts SCREENS). */
const BACKGROUND = '#050404'
const COLUMN_COLOR = '#d4d9e0'
const CUBE_COLOR = '#7dd3fc'

/** Where the board's middle is: the pictured part of the screen, CSS px from each edge. */
export type Insets = { top: number; right: number; bottom: number; left: number }

export type StageOptions = {
  insets?: () => Insets
  still?: boolean
  /** A move began (`moves`: how many the level has taken now, undone ones not counted). */
  onMove?: (m: Move, moves: number) => void
  /** The cube is at rest, after a move, a fall or an undo; `won` once it is in the exit. */
  onRest?: (state: { moves: number; won: boolean }) => void
  /** Each sound to play, as it happens. */
  onSound?: (kind: 'slide' | 'stop' | 'land' | 'fall' | 'win') => void
}

/** A stretch of the cube's way: from, to, how long, and how it goes. */
type Leg = { from: THREE.Vector3; to: THREE.Vector3; ms: number; kind: 'slide' | 'drop' | 'arc' | 'sink'; sound?: 'stop' | 'land' | 'win' }

/** Uniformly faster over the first quarter, then on at that speed to a dead stop. */
function slideEase(t: number) {
  const a = 0.25
  const v = 1 / (1 - a / 2)
  return t < a ? (v * t * t) / (2 * a) : v * (a / 2 + t - a)
}

export class Stage {
  private gl: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private camera = new THREE.PerspectiveCamera(30, 1, 50, 50000)
  private post: Post
  private pacer = new Pacer([
    () => {
      if (!this.post.occlusion) return false
      this.post.occlusion = false
      this.dirty = true
      return true
    },
  ])
  private key: THREE.SpotLight
  private fill: THREE.RectAreaLight
  private bounce: THREE.HemisphereLight
  private boardGroup = new THREE.Group()
  private cube: THREE.Mesh
  private columnMaterial = new THREE.MeshStandardMaterial({ color: COLUMN_COLOR, roughness: 0.82, metalness: 0 })
  private pitMaterial = new THREE.MeshStandardMaterial({ color: CUBE_COLOR, roughness: 0.7, metalness: 0 })
  private board: Board | null = null
  /** The cube's column, and those it came from, a move each. */
  private at = 0
  private history: number[] = []
  private won = false
  private legs: Leg[] = []
  private legAt = 0
  /** After the legs: the cube is then at rest (or, having fallen, back at the start). */
  private after: (() => void) | null = null
  /** A move asked for while one was playing: played next. */
  private next: Direction | null = null
  /** The camera's turn round the board: quarters, and the turn on its way. */
  private quarter = 0
  private turning: { from: number; to: number; t0: number } | null = null
  private yawNow = 0
  /** How far the camera stands from the board's middle: far enough to see it whole whichever way it is turned. */
  private distance = 2000
  private corners: THREE.Vector3[] = []
  private middle = new THREE.Vector3()
  private size = { w: 1, h: 1 }
  private raf = 0
  private dirty = true
  private compiled = false
  private disposed = false
  private untune: () => void
  /** Nothing drawn and nothing played while set (kept for later, out of sight). */
  paused = false

  constructor(
    canvas: HTMLCanvasElement,
    private o: StageOptions = {},
  ) {
    this.gl = quiet(new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true }))
    this.gl.toneMapping = THREE.CustomToneMapping
    this.gl.shadowMap.enabled = true
    this.gl.shadowMap.type = THREE.PCFShadowMap
    this.scene.background = new THREE.Color(BACKGROUND)
    const pmrem = new THREE.PMREMGenerator(this.gl)
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
    pmrem.dispose()

    RectAreaLightUniformsLib.init()
    this.fill = new THREE.RectAreaLight(0xffffff, 1, 1000, 1000)
    this.fill.rotation.x = -Math.PI / 2
    this.key = new THREE.SpotLight(0xffffff, 1, 0, 0.6, 0.5, 0)
    this.key.castShadow = true
    this.key.shadow.mapSize.set(2048, 2048)
    const bounce = new THREE.HemisphereLight('#dfe6ee', '#1a1614', 1)
    this.scene.add(this.fill, this.key, this.key.target, bounce, this.camera, this.boardGroup)

    this.cube = new THREE.Mesh(new RoundedBoxGeometry(CUBE, CUBE, CUBE, 4, ROUND_R), new THREE.MeshStandardMaterial({ color: CUBE_COLOR, roughness: 0.35, metalness: 0 }))
    this.cube.castShadow = this.cube.receiveShadow = true
    this.scene.add(this.cube)

    this.post = new Post(this.gl, this.scene, this.camera, renderingTuning.values, o.still)
    this.bounce = bounce
    const parts = this.parts()
    const tune = (k: RenderingKey | keyof typeof T.values) => {
      if (isRenderingKey(k) || isRigKey(k)) applyRendering(k, renderingTuning.values, T.values, parts)
      else if (k === 'elevation' || k === 'yaw' || k === 'fov' || k === 'margin') this.fit()
      this.dirty = true
    }
    for (const k of [...Object.keys(renderingTuning.values), ...Object.keys(T.values)] as (RenderingKey | keyof typeof T.values)[]) tune(k)
    const unshared = renderingTuning.on(tune)
    const unown = T.on(tune)
    this.untune = () => {
      unshared()
      unown()
    }
  }

  // The level.

  /** Sets out `level`, the cube dropping in at its start. */
  setLevel(level: Level) {
    const b = readLevel(level)
    this.board = b
    for (const m of [...this.boardGroup.children] as THREE.Mesh[]) {
      m.geometry.dispose()
      this.boardGroup.remove(m)
    }
    this.buildBoard(b)
    this.lightBoard(b)
    this.fit()
    this.history = []
    this.won = false
    this.next = null
    this.drop(b.start)
    this.dirty = true
  }

  /** The columns, those of a height all in one instanced mesh (a few draws for the whole board), and the exit's. */
  private buildBoard(b: Board) {
    const byHeight = new Map<number, number[]>()
    for (let i = 0; i < b.heights.length; i++) {
      const h = b.heights[i]
      if (h < 0 || i === b.exit) continue
      byHeight.set(h, [...(byHeight.get(h) ?? []), i])
    }
    const m = new THREE.Matrix4()
    for (const [h, cells] of byHeight) {
      const tall = h * CELL + FOOT
      const mesh = new THREE.InstancedMesh(new RoundedBoxGeometry(CELL - GAP, tall, CELL - GAP, 3, ROUND_R), this.columnMaterial, cells.length)
      cells.forEach((c, i) => {
        const p = this.columnTop(c)
        mesh.setMatrixAt(i, m.makeTranslation(p.x, p.y - tall / 2, p.z))
      })
      mesh.castShadow = mesh.receiveShadow = true
      this.boardGroup.add(mesh)
    }
    // The exit: its column up to the pit's floor, and the pit's floor and rim in the cube's colour, to be seen from afar.
    const top = this.columnTop(b.exit)
    const below = b.heights[b.exit] * CELL + FOOT - PIT_DEPTH
    const base = new THREE.Mesh(new RoundedBoxGeometry(CELL - GAP, below, CELL - GAP, 3, ROUND_R), this.columnMaterial)
    base.position.set(top.x, top.y - PIT_DEPTH - below / 2, top.z)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(PIT, 2, PIT), this.pitMaterial)
    floor.position.set(top.x, top.y - PIT_DEPTH + 1, top.z)
    const wall = (CELL - GAP - PIT) / 2
    const rim = new THREE.Shape()
    const s = (CELL - GAP) / 2
    rim.moveTo(-s, -s).lineTo(s, -s).lineTo(s, s).lineTo(-s, s).closePath()
    const hole = new THREE.Path()
    const p = PIT / 2
    hole.moveTo(-p, -p).lineTo(-p, p).lineTo(p, p).lineTo(p, -p).closePath()
    rim.holes.push(hole)
    const rimGeo = new THREE.ExtrudeGeometry(rim, { depth: PIT_DEPTH - Math.min(wall, 2), bevelEnabled: true, bevelThickness: Math.min(wall, 2), bevelSize: Math.min(wall / 2, 1.5), bevelSegments: 2 })
    rimGeo.rotateX(Math.PI / 2)
    const rimMesh = new THREE.Mesh(rimGeo, this.pitMaterial)
    rimMesh.position.set(top.x, top.y - Math.min(wall, 2), top.z)
    for (const o of [base, floor, rimMesh]) {
      o.castShadow = o.receiveShadow = true
      this.boardGroup.add(o)
    }
    // The corners of every column, top and foot, for the camera to take in.
    this.corners = []
    let hi = 0
    for (let i = 0; i < b.heights.length; i++) {
      if (b.heights[i] < 0) continue
      const t = this.columnTop(i)
      hi = Math.max(hi, t.y + CUBE)
      for (const y of [t.y + CUBE * (i === b.start ? 1 : 0), -FOOT]) for (const [dx, dz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) this.corners.push(new THREE.Vector3(t.x + (dx * CELL) / 2, y, t.z + (dz * CELL) / 2))
    }
    this.middle.set(0, (hi - FOOT) / 2, 0)
  }

  /** The light box over the board and the lamp, sized to it. */
  private lightBoard(b: Board) {
    const span = Math.max(b.w, b.d) * CELL
    this.fill.width = this.fill.height = span * 1.4
    this.fill.position.set(0, span * 1.6, 0)
    // From high up at one side: the tops brightest, the sides on that side lit, the others in shade.
    this.key.position.set(-span * 1.1, span * 2, span * 0.45)
    this.key.target.position.set(0, 0, 0)
    this.key.angle = Math.atan((span * 0.85) / this.key.position.length())
    this.key.shadow.camera.near = span
    this.key.shadow.camera.far = span * 4
    this.key.shadow.camera.updateProjectionMatrix()
    // The shadows' softness is in mm on the board: the lamp's beam changed, so has the map's scale.
    applyRendering('shadowSoft', renderingTuning.values, T.values, this.parts())
  }

  /** What the rendering settings go into (see rendering.ts). */
  private parts(): SceneParts {
    return { gl: this.gl, scene: this.scene, post: this.post, fill: this.fill, key: this.key, bounce: this.bounce, shadowSpan: () => 2 * this.key.position.distanceTo(this.key.target.position) * Math.tan(this.key.angle) }
  }

  /** The middle of the top of column `cell`. */
  private columnTop(cell: number) {
    const b = this.board!
    const x = cell % b.w
    const z = Math.floor(cell / b.w)
    return new THREE.Vector3((x - (b.w - 1) / 2) * CELL, b.heights[cell] * CELL, (z - (b.d - 1) / 2) * CELL)
  }

  /** Where the cube's middle is on a column (or at a height `y`, in columns' heights, over it). */
  private cubeAt(x: number, z: number, y: number) {
    const b = this.board!
    return new THREE.Vector3((x - (b.w - 1) / 2) * CELL, y * CELL + CUBE / 2, (z - (b.d - 1) / 2) * CELL)
  }

  private cubeOn(cell: number) {
    const b = this.board!
    return this.cubeAt(cell % b.w, Math.floor(cell / b.w), b.heights[cell])
  }

  /** The cube dropped onto `cell` from above (a level begun, or begun again). */
  private drop(cell: number) {
    const to = this.cubeOn(cell)
    const from = to.clone().add(new THREE.Vector3(0, CELL * 5, 0))
    this.at = cell
    this.cube.visible = true
    this.cube.position.copy(from)
    this.play([{ from, to, ms: T.values.dropMs * Math.sqrt(5), kind: 'drop', sound: 'land' }], () => this.rest())
  }

  private rest() {
    this.o.onRest?.({ moves: this.history.length, won: this.won })
    if (this.next !== null && !this.won) {
      const d = this.next
      this.next = null
      this.push(d)
    }
  }

  // The player's moves.

  /** Whether the cube is moving. */
  get busy() {
    return this.legs.length > 0
  }

  /** The cube sent the way `dir` (once it is at rest, if it is moving: the last asked for). */
  push(dir: Direction) {
    const b = this.board
    if (!b || this.won) return
    if (this.busy) {
      this.next = dir
      return
    }
    const m = move(b, this.at, dir)
    if (m.outcome === 'blocked') return
    this.history.push(this.at)
    this.o.onMove?.(m, this.history.length)
    this.o.onSound?.('slide')
    const legs: Leg[] = []
    let from = this.cube.position.clone()
    let run: THREE.Vector3[] = []
    const endRun = (sound?: Leg['sound']) => {
      if (!run.length) return
      const to = run[run.length - 1]
      legs.push({ from, to, ms: T.values.slideFirstMs + run.length * T.values.slideMs, kind: 'slide', sound })
      from = to
      run = []
    }
    m.steps.forEach((s, i) => {
      const p = this.cubeAt(s.x, s.z, s.y)
      if (s.kind === 'slide') return run.push(p)
      endRun()
      const fall = Math.max(0.2, (from.y - p.y) / CELL)
      legs.push({ from, to: p, ms: T.values.dropMs * Math.sqrt(fall), kind: 'drop', sound: s.y >= 0 && i === m.steps.length - 1 ? 'land' : undefined })
      from = p
    })
    endRun(m.outcome === 'stopped' ? 'stop' : undefined)
    if (m.outcome === 'won') {
      const to = from.clone().add(new THREE.Vector3(0, -PIT_DEPTH, 0))
      legs.push({ from, to, ms: 260, kind: 'sink', sound: 'win' })
    }
    if (m.outcome === 'fell') this.o.onSound?.('fall')
    this.play(legs, () => {
      if (m.outcome === 'fell') {
        // Into the void: the level begins again.
        this.history = []
        this.drop(b.start)
        return
      }
      this.at = m.end
      if (m.outcome === 'won') this.won = true
      this.rest()
    })
  }

  /** The cube back where it was a move ago. */
  undo() {
    if (!this.board || this.busy || this.won || !this.history.length) return
    const back = this.history.pop()!
    const from = this.cube.position.clone()
    const to = this.cubeOn(back)
    this.at = back
    this.next = null
    this.play([{ from, to, ms: 240, kind: 'arc' }], () => this.rest())
  }

  /** The level begun again. */
  restart() {
    if (!this.board || this.busy) return
    this.history = []
    this.won = false
    this.next = null
    this.drop(this.board.start)
  }

  /** The way on the board a stroke across the screen (`dx`, `dy`: CSS px, y down) goes, as the camera sees it. */
  directionOf(dx: number, dy: number): Direction {
    const o = this.middle.clone().project(this.camera)
    let best: Direction = 0
    let most = -Infinity
    DIRECTIONS.forEach(([x, z], d) => {
      const p = this.middle.clone().add(new THREE.Vector3(x * CELL, 0, z * CELL)).project(this.camera)
      const sx = (p.x - o.x) * this.size.w
      const sy = -(p.y - o.y) * this.size.h
      const dot = (sx * dx + sy * dy) / Math.hypot(sx, sy)
      if (dot > most) {
        most = dot
        best = d as Direction
      }
    })
    return best
  }

  // The camera.

  /** The camera turned round the board a quarter, to the left (-1) or the right (1). */
  turn(by: -1 | 1) {
    const from = this.yawNow
    this.quarter += by
    this.turning = { from, to: this.quarter * 90, t0: performance.now() }
    this.dirty = true
  }

  /** The camera at `yaw` (degrees, the quarters' own) from the board's corner, at the distance kept. */
  private aim(quarterDeg: number, distance = this.distance) {
    const yaw = THREE.MathUtils.degToRad(quarterDeg + T.values.yaw + 180)
    const el = THREE.MathUtils.degToRad(T.values.elevation)
    const c = this.camera
    c.fov = T.values.fov
    c.position.set(this.middle.x + Math.sin(yaw) * Math.cos(el) * distance, this.middle.y + Math.sin(el) * distance, this.middle.z + Math.cos(yaw) * Math.cos(el) * distance)
    c.lookAt(this.middle)
  }

  /** The picture's part the board is kept in (CSS px). */
  private free() {
    const i = this.o.insets?.() ?? { top: 0, right: 0, bottom: 0, left: 0 }
    const m = T.values.margin
    const l = i.left + m
    const t = i.top + m
    return { l, t, w: Math.max(40, this.size.w - l - i.right - m), h: Math.max(40, this.size.h - t - i.bottom - m) }
  }

  /** The camera as far from the board as it needs to be to show it whole in the free part, whichever way it is turned. */
  private fit() {
    if (!this.corners.length) return
    const { w, h } = this.size
    const f = this.free()
    this.camera.aspect = w / h
    this.camera.clearViewOffset()
    let far = 0
    for (let q = 0; q < 4; q++) {
      far = Math.max(
        far,
        nearestFitting(
          (d) => {
            this.aim(q * 90, d)
            const e = extentOf(this.camera, this.corners)
            return ((e.x2 - e.x1) / 2) * w <= f.w && ((e.y2 - e.y1) / 2) * h <= f.h
          },
          100,
          60000,
        ),
      )
    }
    this.distance = far
    this.frame()
  }

  /** The camera where it is now on its turn, the board's picture moved to the middle of the free part. */
  private frame() {
    const { w, h } = this.size
    this.aim(this.yawNow)
    this.camera.clearViewOffset()
    const e = extentOf(this.camera, this.corners)
    const f = this.free()
    const cx = ((e.x1 + e.x2) / 2 + 1) * 0.5 * w
    const cy = (1 - (e.y1 + e.y2) / 2) * 0.5 * h
    this.camera.setViewOffset(w, h, cx - (f.l + f.w / 2), cy - (f.t + f.h / 2), w, h)
    this.camera.updateProjectionMatrix()
  }

  /** The picture's part the board is kept in changed (the page's bars moved). */
  refit() {
    this.fit()
    this.dirty = true
  }

  resize(w: number, h: number) {
    if (w < 2 || h < 2) return
    this.size = { w, h }
    const ratio = devicePixelRatio || 1
    this.gl.setPixelRatio(ratio)
    this.gl.setSize(w, h, false)
    this.post.setSize(w, h, ratio)
    this.fit()
    this.dirty = true
    if (this.compiled && !this.paused && !this.disposed) this.tick(performance.now())
  }

  // Drawing.

  private play(legs: Leg[], after: () => void) {
    this.legs = legs
    // (From the first frame it is drawn in: a level set out before the scene's first picture plays whole.)
    this.legAt = -1
    this.after = after
    this.dirty = true
  }

  /** The cube on its way: where it is now, the legs done let go. */
  private stepCube(now: number) {
    if (this.legAt < 0) this.legAt = now
    while (this.legs.length) {
      const leg = this.legs[0]
      const t = Math.min(1, (now - this.legAt) / Math.max(1, leg.ms))
      const k = leg.kind === 'slide' ? slideEase(t) : leg.kind === 'arc' ? t * t * (3 - 2 * t) : t * t
      this.cube.position.lerpVectors(leg.from, leg.to, k)
      if (leg.kind === 'arc') this.cube.position.y += Math.sin(Math.PI * t) * CELL * 0.8
      if (t < 1) return true
      this.legs.shift()
      this.legAt += leg.ms
      if (leg.sound) this.o.onSound?.(leg.sound)
    }
    if (this.won) this.cube.visible = false
    const after = this.after
    this.after = null
    after?.()
    return true
  }

  start() {
    const done = () => {
      this.compiled = true
      this.dirty = true
      if (!this.paused && !this.disposed) this.tick(performance.now())
    }
    void compileFor(this.gl, this.scene, this.camera, this.post.target).then(done, done)
    const loop = (now: number) => {
      this.raf = requestAnimationFrame(loop)
      if (this.paused || !this.compiled || this.disposed) return
      this.tick(now)
    }
    this.raf = requestAnimationFrame(loop)
  }

  private tick(now: number) {
    let moving = false
    if (this.turning) {
      const { from, to, t0 } = this.turning
      const t = Math.min(1, (now - t0) / T.values.turnMs)
      const k = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
      this.yawNow = from + (to - from) * k
      if (t >= 1) this.turning = null
      this.frame()
      moving = true
    }
    if (this.legs.length || this.after) moving = this.stepCube(now) || moving
    if (moving || this.dirty) {
      this.post.render()
      this.dirty = false
      this.pacer.frame()
    } else if (!this.post.present()) return
    sceneReady(this.gl.domElement)
  }

  dispose() {
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.untune()
    this.post.dispose()
    this.scene.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose()
    })
    this.columnMaterial.dispose()
    this.pitMaterial.dispose()
    this.scene.environment?.dispose()
    this.gl.dispose()
  }
}
