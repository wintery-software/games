// The lift a building of flats has (ride.ts), as it is seen from inside: its own small scene, with its own lights. Its near
// walls are left out, as a room's are. Behind its doors are the floors it goes by: their light comes in by the doors'
// windows as it passes them, and by the doors as they open.

import * as T from 'three'

import type { GearKind } from './gear'
import type { Gender } from './gender'
import type { Worn } from './clothes'
import { Builder } from './model'
import { FLOOR_H, HOME_FLOORS, type Ride } from './ride'
import type { PersonModel } from './stage'

/** Its size inside (m), and its doors'. */
const W = 2
const D = 1.6
const H = 2.5
const DOOR_W = 1.04
const DOOR_H = 2.08
const WALL_T = 0.08
const LEAF_T = 0.045
/** The window in each of its two doors: how wide, from where, how high, and how far from where they meet. */
const PANE = { w: 0.13, y: 0.95, h: 0.85, in: 0.14 }
/** From its doors to the landing's. */
const GAP = 0.09
const LANDING_D = 1.5

const STEEL = '#a9b1ba'
const STEEL_DARK = '#6f7882'
const LEAF = '#c0c7cf'
const WOOD = '#8d6746'
const FLOOR = '#5b5f68'
const FLOOR_DARK = '#4b4f58'
const PLASTER = '#dccfb6'
const CARPET = '#7d4f45'
const CONCRETE = '#4a4d52'
const LIT = '#ffb347'
const PLATE = '#23272d'

/** Turned so far from straight before its doors is it looked at (rad), and from so far over (rad). */
const YAW = 0.5
const RAISED = Math.PI / 6
/** It takes so much of the picture's height, or its width, at the most; and comes nearer by so much as they go out. */
const SHARE_H = 0.62
const SHARE_W = 0.8
const NEARER = 0.35

/** Which bars of a figure are lit: across at the top, the right two, across at the foot, the left two, the middle. */
const BARS: Record<number, string> = { 1: '0110000', 2: '1101101', 3: '1111001', 4: '0110011', 5: '1011011' }

/** A figure of the floors' display, 0.2 wide and 0.3 high, about (0, 0). */
function figure(b: Builder, n: number) {
  const bar = ([w, h, x, y]: readonly [number, number, number, number]) => b.part('box', LIT, x, y, 0, w, h, 0.02, 0, 0, 0, 2.4, 0)
  const [x, y, t] = [0.075, 0.125, 0.04]
  const all = [[0.15, t, 0, y], [t, 0.125, x, y / 2], [t, 0.125, x, -y / 2], [0.15, t, 0, -y], [t, 0.125, -x, -y / 2], [t, 0.125, -x, y / 2], [0.15, t, 0, 0]] as const
  all.forEach((a, i) => BARS[n][i] === '1' && bar(a))
}

export class Lift {
  readonly scene = new T.Scene()
  readonly camera: T.OrthographicCamera
  private toCamera = new T.Vector3(Math.sin(YAW) * Math.cos(RAISED), Math.sin(RAISED), Math.cos(YAW) * Math.cos(RAISED))
  private right = new T.Vector3(Math.cos(YAW), 0, -Math.sin(YAW))
  private up = new T.Vector3().crossVectors(this.toCamera, this.right)
  /** Its own: a material both scenes use would be made ready anew each time it goes from one to the other. */
  private material = glowing(new T.MeshLambertMaterial({ vertexColors: true }))
  private bodyMaterial = glowing(new T.MeshLambertMaterial({ vertexColors: true }))
  /** What is behind the doors is seen by them alone. */
  private outside = glowing(new T.MeshLambertMaterial({ vertexColors: true, clippingPlanes: this.doorway() }))
  private leaves: T.Mesh[]
  private figures = new Map<number, T.Mesh>()
  private arrows: Record<'up' | 'down', T.Mesh>
  private buttons = new Map<number, T.Mesh>()
  /** The landing it is at or nearest to, and that one's light. */
  private landing = new T.Group()
  private light = new T.SpotLight('#ffdfae', 0, 7, 0.75, 0.5, 1)
  person: PersonModel | null = null

  constructor(near: number, far: number) {
    this.camera = new T.OrthographicCamera(-1, 1, 1, -1, near, far)
    this.camera.up.copy(this.up)
    // (As round a room, which it goes over into.)
    this.scene.background = new T.Color('#0f1d27')
    const sun = new T.DirectionalLight('#fff3df', 1.75)
    sun.position.set(0.7, 6, 1.6)
    sun.castShadow = true
    sun.shadow.mapSize.setScalar(1024)
    Object.assign(sun.shadow.camera, { left: -2.4, right: 2.4, top: 2.4, bottom: -2.4, near: 0.5, far: 10 })
    sun.shadow.bias = -0.002
    sun.shadow.normalBias = 0.02
    this.light.castShadow = true
    this.light.shadow.mapSize.setScalar(1024)
    this.light.shadow.camera.near = 0.2
    this.light.shadow.bias = -0.002
    this.light.shadow.normalBias = 0.02
    this.scene.add(sun, sun.target, new T.HemisphereLight('#e8edf4', '#6d645a', 1.25), this.light, this.light.target, this.landing)

    this.scene.add(this.mesh((b) => this.cab(b)))
    this.leaves = [-1, 1].map((side) => {
      const m = this.mesh((b) => this.leaf(b, side))
      this.scene.add(m)
      return m
    })
    const at = (m: T.Mesh, x: number, y: number, z: number) => (m.position.set(x, y, z), (m.visible = false), this.scene.add(m), m)
    const over = (DOOR_H + H) / 2 + 0.015
    for (const n of [1, 2, ...HOME_FLOORS]) this.figures.set(n, at(this.mesh((b) => figure(b, n)), 0.13, over, -D / 2 + 0.035))
    const arrow = (way: number) => at(this.mesh((b) => {
      for (let i = 0; i < 4; i++) b.part('box', LIT, 0, way * (0.075 - i * 0.05), 0, 0.045 + i * 0.05, 0.05, 0.02, 0, 0, 0, 2.4, 0)
    }), -0.16, over, -D / 2 + 0.035)
    this.arrows = { up: arrow(1), down: arrow(-1) }
    for (const n of [1, 2, ...HOME_FLOORS]) this.buttons.set(n, at(this.mesh((b) => b.part('box', LIT, 0, 0, 0, 0.075, 0.075, 0.03, 0, 0, 0, 2.2, 0)), this.buttonX, this.buttonY(n), -D / 2 + 0.03))
    // (One landing over another, so that one is always there to be gone by.)
    for (const n of [-1, 0, 1]) {
      const m = this.mesh((b) => this.floorOf(b))
      m.material = this.outside
      m.position.y = n * FLOOR_H
      this.landing.add(m)
    }
  }

  private buttonX = DOOR_W / 2 + 0.24
  private buttonY = (n: number) => 0.98 + n * 0.12
  private mesh(make: (b: Builder) => void) {
    const b = new Builder(3)
    make(b)
    const m = new T.Mesh(b.geometry(), this.material)
    m.castShadow = m.receiveShadow = true
    return m
  }
  /** The planes that keep what is behind the doorway to what is seen through it. */
  private doorway() {
    const z = -D / 2
    const through = (ax: number, ay: number, bx: number, by: number, inX: number, inY: number) => {
      const a = new T.Vector3(ax, ay, z)
      const n = new T.Vector3(bx, by, z).sub(a).cross(this.toCamera).normalize()
      const p = new T.Plane().setFromNormalAndCoplanarPoint(n, a)
      return p.distanceToPoint(new T.Vector3(inX, inY, z)) < 0 ? p.negate() : p
    }
    const x = DOOR_W / 2
    const mid = [0, DOOR_H / 2] as const
    return [through(-x, 0, -x, DOOR_H, ...mid), through(x, 0, x, DOOR_H, ...mid), through(-x, 0, x, 0, ...mid), through(-x, DOOR_H, x, DOOR_H, ...mid)]
  }

  /** All of it that does not move: its floor, the wall its doors are in, and the one at the left. */
  private cab(b: Builder) {
    b.box(W + WALL_T, 0.12, D + WALL_T, FLOOR_DARK, -WALL_T / 2, -0.13, -WALL_T / 2, 0, 0)
    const n = 5
    for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) b.part('flat', (i + j) % 2 ? FLOOR : FLOOR_DARK, -W / 2 + ((i + 0.5) * W) / n, 0, -D / 2 + ((j + 0.5) * D) / 4, W / n, 1, D / 4, 0, 0, 0, 0, 0.02)
    b.box(DOOR_W, 0.012, 0.09, STEEL, 0, 0, -D / 2 + 0.03, 0, 0)
    const back = -D / 2 - WALL_T / 2
    const beside = (W - DOOR_W) / 2
    for (const s of [-1, 1]) {
      const x = s * (DOOR_W / 2 + beside / 2)
      b.box(beside + (s < 0 ? WALL_T : 0), H, WALL_T, STEEL, x - (s < 0 ? WALL_T / 2 : 0), 0, back, 0, 0)
      b.box(0.045, DOOR_H + 0.045, 0.03, STEEL_DARK, s * (DOOR_W / 2 + 0.022), 0, -D / 2 + 0.015, 0, 0)
      b.box(beside, 0.1, 0.02, STEEL_DARK, x, 0, -D / 2 + 0.01, 0, 0)
    }
    b.box(DOOR_W, H - DOOR_H, WALL_T, STEEL, 0, DOOR_H, back, 0, 0)
    b.box(DOOR_W + 0.09, 0.045, 0.03, STEEL_DARK, 0, DOOR_H, -D / 2 + 0.015, 0, 0)
    b.box(0.62, 0.36, 0.03, PLATE, 0, (DOOR_H + H) / 2 + 0.015 - 0.18, -D / 2 + 0.012, 0, 0)
    // The buttons.
    const least = this.buttonY(1)
    b.box(0.2, 0.86, 0.02, STEEL_DARK, this.buttonX, least - 0.14, -D / 2 + 0.01, 0, 0)
    for (const f of [1, 2, ...HOME_FLOORS]) b.box(0.085, 0.085, 0.03, '#e4e7ea', this.buttonX, this.buttonY(f) - 0.0425, -D / 2 + 0.015, 0, 0)
    // The wall at the left: steel over wood in panels, a rail along it.
    const left = -W / 2 - WALL_T / 2
    b.box(WALL_T, H, D, STEEL, left, 0, 0, 0, 0)
    for (let i = 0; i < 3; i++) {
      const z = -D / 2 + ((i + 0.5) * D) / 3
      b.box(0.02, 0.78, D / 3 - 0.03, WOOD, -W / 2 + 0.01, 0.13, z, 0, 0.05)
      b.box(0.012, 1.34, D / 3 - 0.03, '#bcc4cc', -W / 2 + 0.006, 1.05, z, 0, 0.02)
    }
    b.box(0.02, 0.1, D, STEEL_DARK, -W / 2 + 0.01, 0, 0, 0, 0)
    b.beam([-W / 2 + 0.08, 0.97, -D / 2 + 0.12], [-W / 2 + 0.08, 0.97, D / 2 - 0.12], 0.035, '#d8dde2')
    for (const z of [-0.6, 0, 0.6]) b.box(0.07, 0.025, 0.025, STEEL_DARK, -W / 2 + 0.045, 0.955, z, 0, 0)
  }
  /** One of its doors, the left (−1) or the right (1), as it is shut: with a hole for its window. */
  private leaf(b: Builder, side: number) {
    const w = DOOR_W / 2
    const z = -D / 2 - WALL_T - LEAF_T / 2 + 0.01
    const part = (from: number, to: number, y: number, h: number) => b.box(to - from, h, LEAF_T, LEAF, (side * (from + to)) / 2, y, z, 0, 0)
    part(0, PANE.in, 0, DOOR_H)
    part(PANE.in + PANE.w, w, 0, DOOR_H)
    part(PANE.in, PANE.in + PANE.w, 0, PANE.y)
    part(PANE.in, PANE.in + PANE.w, PANE.y + PANE.h, DOOR_H - PANE.y - PANE.h)
    b.box(0.012, DOOR_H, LEAF_T + 0.006, STEEL_DARK, side * 0.006, 0, z, 0, 0)
  }
  /** A floor of the building as it is seen from the lift: the shaft's wall about the way out to it, and the hall behind that. */
  private floorOf(b: Builder) {
    const z = -D / 2 - WALL_T - LEAF_T - GAP
    const wide = 3.2
    const side = (wide - DOOR_W) / 2
    for (const s of [-1, 1]) b.box(side, DOOR_H, 0.14, CONCRETE, s * (DOOR_W / 2 + side / 2), 0, z - 0.07, 0, 0)
    b.box(wide, FLOOR_H - DOOR_H, 0.14, CONCRETE, 0, DOOR_H, z - 0.07, 0, 0)
    b.box(wide, 0.2, LANDING_D, CONCRETE, 0, -0.2, z - LANDING_D / 2, 0, 0)
    b.part('flat', CARPET, 0, 0.004, z - LANDING_D / 2, wide, 1, LANDING_D, 0, 0, 0, 0, 0.04)
    b.box(DOOR_W, 0.02, 0.14, STEEL, 0, 0, z - 0.07, 0, 0)
    // (The hall's wall, lit as such halls are: by lamps along it.)
    b.box(wide, 2.6, 0.1, PLASTER, 0, 0, z - LANDING_D - 0.05, 0, 0)
    b.box(wide, 0.12, 0.03, WOOD, 0, 0, z - LANDING_D + 0.015, 0, 0)
    b.box(wide, 0.05, 0.03, WOOD, 0, 0.95, z - LANDING_D + 0.015, 0, 0)
    b.part('box', '#ffe6b4', 0.32, 1.62, z - LANDING_D + 0.05, 0.14, 0.24, 0.08, 0, 0, 0, 2)
  }

  /** Someone gets in: `p`, theirs from now on (`empty`). */
  take(p: PersonModel) {
    this.person = p
    p.traverse((o) => o instanceof T.Mesh && (o.material = o === p.userData.mesh ? this.bodyMaterial : this.material))
    this.scene.add(p)
  }
  empty() {
    const { person } = this
    this.person = null
    return person
  }

  /** As it is now, for a picture so large (small pixels). */
  set(ride: Ride, w: number, h: number) {
    const { doors, shown, isUp, shake } = ride
    this.leaves.forEach((m, i) => (m.position.x = (i ? 1 : -1) * doors * (DOOR_W / 2 - 0.03)))
    for (const [n, m] of this.figures) m.visible = n === shown
    this.arrows.up.visible = isUp && ride.v > 0
    this.arrows.down.visible = !isUp && ride.v > 0
    for (const [n, m] of this.buttons) m.visible = n === (isUp ? ride.floor : 1) && ride.isShut
    // From half a floor over to half a floor under: the next one comes as one goes.
    const past = ride.gone - Math.round(ride.gone)
    const y = (isUp ? -past : past) * FLOOR_H
    this.landing.position.y = y
    const z = -D / 2 - WALL_T - LEAF_T - GAP
    this.light.position.set(0.15, y + 1.95, z - LANDING_D + 0.15)
    this.light.target.position.set(0, y + 0.5, 0.5)
    // (No light jumps as one landing's becomes the next one's.)
    this.light.intensity = 34 * (1 - T.MathUtils.smoothstep(Math.abs(y), FLOOR_H * 0.36, FLOOR_H * 0.49))
    if (this.person) {
      this.person.position.z = ride.person.z
      this.person.visible = ride.person.z > z - LANDING_D + 0.3
    }

    const out = 1 - Math.min(1, ride.isOut ? ride.share : 1)
    const across = W * Math.cos(YAW) + D * Math.sin(YAW)
    const high = H * Math.cos(RAISED) + (W * Math.sin(YAW) + D * Math.cos(YAW)) * Math.sin(RAISED)
    const unit = Math.min((h * SHARE_H) / high, (w * SHARE_W) / across) * (1 + NEARER * out * out)
    Object.assign(this.camera, { left: -w / 2 / unit, right: w / 2 / unit, top: h / 2 / unit, bottom: -h / 2 / unit })
    this.camera.updateProjectionMatrix()
    // (By whole pixels, as the world's: nothing shimmers.)
    const at = new T.Vector3(-0.04, H * 0.44, 0)
    at.addScaledVector(this.right, shake.x / unit).addScaledVector(this.up, shake.y / unit)
    this.camera.position.copy(at).addScaledVector(this.toCamera, 20)
    this.camera.lookAt(at)
  }

  end() {
    this.scene.traverse((o) => o instanceof T.Mesh && o.geometry.dispose())
    for (const m of [this.material, this.bodyMaterial, this.outside]) m.dispose()
  }
}

/** Gives off its own colour where its alpha is under a half (model.ts). */
function glowing(m: T.MeshLambertMaterial) {
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += vColor.rgb * (1. - vColor.a) * 2.55;')
  }
  m.customProgramCacheKey = () => 'lift'
  return m
}
export type Boarding = { id: string; worn: Worn; gender?: Gender; held: GearKind | null }
