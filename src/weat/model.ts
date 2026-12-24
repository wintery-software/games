// The world's models, each built out of small shapes into one mesh: a colour to every vertex, and how much it glows
// of itself. Light and shade are never in them: they come from the scene's lights (stage.ts).

import * as T from 'three'

import type { Item } from './hotbar'
import { cellOf, facingOf, growthOf, headingOf, isMaterial, isPart, isTiledSlab, isTree, kindOf, lookOf, shapeOf, treeOf, trunkOf, type Material, type Part } from './kinds'
import { BODIES, sizeOf } from './cars'
import { Foliage, rollOf, type Root, type Spray } from './foliage'
import { GENDERS, type Gender } from './gender'
import { hash } from './land'
import { buildPlane } from './planeModel'
import { harmAt } from './ruin'
import { carBody } from './carBody'
import { designOf } from './carDesigns'
import { wreck } from './wreckModel'

const TAU = Math.PI * 2

type ShapeName = 'box' | 'ball' | 'bit' | 'rock' | 'tube' | 'cone' | 'stump' | 'gem' | 'blade' | 'clump' | 'flat'
type Raw = { at: Float32Array; normal: Float32Array; n: number }
const raw = (g: T.BufferGeometry): Raw => {
  const flat = g.index ? g.toNonIndexed() : g
  flat.computeVertexNormals()
  const at = flat.attributes.position.array as Float32Array
  return { at, normal: flat.attributes.normal.array as Float32Array, n: at.length / 3 }
}
let shapes: Record<ShapeName, Raw> | null = null
const shapesOf = () =>
  (shapes ??= {
    box: raw(new T.BoxGeometry(1, 1, 1)),
    ball: raw(new T.IcosahedronGeometry(1, 1)),
    bit: raw(new T.OctahedronGeometry(1, 0)),
    rock: raw(new T.DodecahedronGeometry(1, 0)),
    tube: raw(new T.CylinderGeometry(1, 1, 1, 8)),
    cone: raw(new T.ConeGeometry(1, 1, 7)),
    stump: raw(new T.CylinderGeometry(0.7, 1, 1, 6)),
    gem: raw(new T.OctahedronGeometry(1, 0)),
    clump: raw(new T.IcosahedronGeometry(1, 0)),
    flat: raw(new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)),
    blade: raw(new T.ConeGeometry(0.5, 1, 3, 1, true)),
  })

const color = new T.Color()
const colors = new Map<string, [number, number, number]>()
const rgbOf = (c: string) => {
  let v = colors.get(c)
  if (!v) {
    color.set(c)
    colors.set(c, (v = [color.r, color.g, color.b]))
  }
  return v
}
const m = new T.Matrix4()
const n3 = new T.Matrix3()
const euler = new T.Euler()
const turn = new T.Quaternion()
const place = new T.Vector3()
const size = new T.Vector3()
const v = new T.Vector3()
const turned = new T.Vector3()

/** A window's pane, that shows what is outside (outside.ts): the middle of its foot, the way it faces into the room (x, z), how large it is, and how much of it is open to the light (0 to 1). */
export type Pane = { x: number; y: number; z: number; out: readonly [x: number, z: number]; w: number; h: number; open: number }

/** The stem of what is of no such thing: a place no land reaches. */
const NO_STEM = [-32768, -32768] as const

/** Gathers small shapes into one mesh. */
export class Builder {
  private at: number[] = []
  private normal: number[] = []
  private color: number[] = []
  /** Where in the cars' pictures each point is (carSkin.ts), as far as there are any that are; 0: nowhere. */
  private skin: number[] = []
  /** The cell of the tree, or of whatever stands as one, that each point is of, along x and z (veil.ts). */
  private stem: number[] = []
  private stack = [new T.Matrix4()]
  private seed: number
  /** The leaves of what is built, that are drawn apart (foliage.ts); and the tree those to come are on. */
  readonly foliage: Foliage
  readonly panes: Pane[] = []
  private root: Root = { x: 0, y: 0, z: 0, tall: 1, turn: 0 }
  private stands: readonly [x: number, z: number] = NO_STEM

  /** `foliage`: where its leaves go, if they are to go with others'. */
  constructor(seed = 1, foliage = new Foliage()) {
    this.foliage = foliage
    this.seed = (Math.floor(seed * 2654435761) ^ 0x5bd1e995) >>> 0
  }
  /** The corners of its triangles, x, y and z by turns. */
  get corners(): readonly number[] {
    return this.at
  }
  get count() {
    return this.at.length / 3
  }
  rnd = () => {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 2 ** 32
  }
  pick = <X>(a: readonly X[]) => a[Math.floor(this.rnd() * a.length)]
  span = (a: number, b: number) => a + this.rnd() * (b - a)

  /** One shape, in the middle at (x, y, z), `w`, `h`, `d` large, turned; `glow`, how much light it gives of its own (0 to 2.5). */
  part(shape: ShapeName, c: string, x: number, y: number, z: number, w: number, h = w, d = w, rx = 0, ry = 0, rz = 0, glow = 0, jitter = 0.06) {
    const s = shapesOf()[shape]
    m.compose(place.set(x, y, z), turn.setFromEuler(euler.set(rx, ry, rz)), size.set(w, h, d)).premultiply(this.stack.at(-1)!)
    n3.getNormalMatrix(m)
    const [r, g, b] = rgbOf(c)
    const j = 1 + (this.rnd() - 0.5) * 2 * jitter
    for (let i = 0; i < s.n; i++) {
      v.fromArray(s.at, i * 3).applyMatrix4(m)
      this.at.push(v.x, v.y, v.z)
      v.fromArray(s.normal, i * 3).applyMatrix3(n3).normalize()
      this.normal.push(v.x, v.y, v.z)
      this.color.push(r * j, g * j, b * j, 1 - glow / 2.55)
      this.stem.push(...this.stands)
    }
  }
  /** Faces of its own, three corners each, and which way each corner faces; in one colour, `glow` as of a part; `skin`: painted with a car's picture, where in it each is. */
  faces(c: string, at: readonly number[], normal: readonly number[], glow = 0, skin?: readonly number[]) {
    if (skin) this.skinned(...skin)
    m.copy(this.stack.at(-1)!)
    n3.getNormalMatrix(m)
    const [r, g, b] = rgbOf(c)
    for (let i = 0; i < at.length; i += 3) {
      v.fromArray(at as number[], i).applyMatrix4(m)
      this.at.push(v.x, v.y, v.z)
      v.fromArray(normal as number[], i).applyMatrix3(n3).normalize()
      this.normal.push(v.x, v.y, v.z)
      this.color.push(r, g, b, 1 - glow / 2.55)
      this.stem.push(...this.stands)
    }
  }
  private skinned(...skin: number[]) {
    while (this.skin.length < this.count * 2) this.skin.push(0)
    this.skin.push(...skin)
  }
  /** A box standing on y. */
  box(w: number, h: number, d: number, c: string, x: number, y: number, z: number, ry = 0, jitter?: number) {
    this.part('box', c, x, y + h / 2, z, w, h, d, 0, ry, 0, 0, jitter)
  }
  /** A window's pane, standing on `y`, its front to +z. */
  pane(w: number, h: number, x: number, y: number, z: number, open = 1) {
    const at = this.stack.at(-1)!
    v.set(x, y, z).applyMatrix4(at)
    turned.set(0, 0, 1).transformDirection(at)
    this.panes.push({ x: v.x, y: v.y, z: v.z, out: [turned.x, turned.z], w, h, open })
  }
  tube(c: string, x: number, y: number, z: number, r: number, h: number, rx = 0, rz = 0, glow = 0) {
    this.part('tube', c, x, y, z, r, h, r, rx, 0, rz, glow)
  }
  /** A bar from one point to another. */
  beam(a: readonly number[], b: readonly number[], w: number, c: string, glow = 0, shape: ShapeName = 'box') {
    const A = new T.Vector3(...(a as [number, number, number]))
    const d = new T.Vector3(...(b as [number, number, number])).sub(A)
    const far = d.length()
    const e = new T.Euler().setFromQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()))
    A.addScaledVector(d, 0.5)
    this.part(shape, c, A.x, A.y, A.z, w, far, w, e.x, e.y, e.z, glow)
  }
  /** What `f` builds, moved to (x, y, z), turned by `ry` and `s` times as large. */
  in(x: number, y: number, z: number, ry: number, f: () => void, s = 1) {
    this.stack.push(new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0)), new T.Vector3(s, s, s)).premultiply(this.stack.at(-1)!))
    f()
    this.stack.pop()
  }

  /** The leaves to come are on a tree `tall` high that stands here. */
  rootHere(tall: number) {
    v.set(0, 0, 0).applyMatrix4(this.stack.at(-1)!)
    this.root = { x: v.x, y: v.y, z: v.z, tall, turn: this.rnd() }
    this.standsAt(v.x, v.z)
  }
  /** What is to come is all of one thing that stands there: seen through all together, or not (veil.ts). */
  standsAt(x: number, z: number) {
    this.stands = [Math.floor(x), Math.floor(z)]
  }
  /** A spray of leaves, its middle at (x, y, z), that faces `out` (foliage.ts); `up`: the way its picture's top points, any way if not said. */
  spray(kind: Spray, c: string, x: number, y: number, z: number, size: number, out: readonly [number, number, number], loose: number, bough: number, up?: readonly [number, number, number]) {
    const at = this.stack.at(-1)!
    v.set(x, y, z).applyMatrix4(at)
    place.set(...out).transformDirection(at)
    const roll = up ? rollOf(place, turned.set(...up).transformDirection(at)) : this.rnd()
    this.foliage.add(this.root, { kind, color: rgbOf(c), x: v.x, y: v.y, z: v.z, size, out: [place.x, place.y, place.z], roll, loose, bough })
  }

  /** All of another's shapes, as they stand. */
  add(b: Builder) {
    if (b.skin.length) this.skinned(...b.skin)
    for (const [mine, theirs] of [[this.at, b.at], [this.normal, b.normal], [this.color, b.color], [this.stem, b.stem]]) for (let i = 0; i < theirs.length; i++) mine.push(theirs[i])
    this.panes.push(...b.panes)
  }

  geometry() {
    const g = new T.BufferGeometry()
    // (One by one, not by `from`, that takes ten times as long: a square of the land has hundreds of thousands, and is made between two pictures.)
    const [normal, color] = [new Int8Array(this.normal.length), new Uint8ClampedArray(this.color.length)]
    for (let i = 0; i < normal.length; i++) normal[i] = Math.round(this.normal[i] * 127)
    for (let i = 0; i < color.length; i++) color[i] = Math.round(this.color[i] * 255)
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(this.at), 3))
    g.setAttribute('normal', new T.BufferAttribute(normal, 3, true))
    g.setAttribute('color', new T.BufferAttribute(new Uint8Array(color.buffer), 4, true))
    g.setAttribute('stem', new T.BufferAttribute(new Int16Array(this.stem), 2))
    if (this.skin.length) {
      const skin = new Uint16Array(this.count * 2)
      for (let i = 0; i < this.skin.length; i++) skin[i] = Math.round(this.skin[i] * 65535)
      g.setAttribute('aSkin', new T.BufferAttribute(skin, 2, true))
    }
    return g
  }
}

// ── Colours ──

const RUST = '#9a5b3a'
const IRON = '#929a9f'
const STEEL = '#6f7b86'
const DARK = '#3c444c'
export const CYAN = '#46d3dd'
const CYAN_GLOW = 1.1
const LEAVES = [
  ['#4f8a3a', '#5f9c43', '#73ad4c'],
  ['#5f9639', '#74aa45', '#8abb54'],
  ['#3f7a49', '#4d8c53', '#5f9d5e'],
  ['#97a43f', '#adb84c', '#7f9238'],
]
/** Each material's own colours: its face, a darker and a lighter of it. */
export const TONES: Record<Material, readonly [string, string, string]> = {
  dirt: ['#8a6442', '#765134', '#9c7650'],
  sand: ['#d8c188', '#c7ad72', '#e6d3a0'],
  stone: ['#8d867e', '#6f6962', '#a39c92'],
  wood: ['#a87b49', '#7a5a36', '#c0935b'],
  straw: ['#c9a24a', '#a57f35', '#e3c56c'],
  brick: ['#a34a36', '#7f3728', '#bb5f47'],
  glass: ['#a9d8e4', '#7f8a90', '#d2f0f5'],
  iron: ['#929a9f', '#9a5b3a', '#a9b1b5'],
  steel: ['#6f7b86', '#3c444c', '#8a96a1'],
  alloy: ['#2c4a53', '#1f363d', '#3f6772'],
  crystal: ['#59c8d8', '#6d6876', '#a5f0f2'],
  asphalt: ['#5b5e63', '#4b4e53', '#6a6d72'],
  concrete: ['#b9b5ac', '#9d998f', '#cbc7be'],
  gravel: ['#9b958b', '#7f7a71', '#b3ada2'],
  plaster: ['#e6e1d6', '#c9c3b6', '#f1ede4'],
  panel: ['#c3c9cd', '#9aa2a8', '#d6dbde'],
  tile: ['#b5634a', '#8f4a36', '#c87a5f'],
  window: ['#6d8ea3', '#d8d4ca', '#8fb0c2'],
}

// ── What stands in one cell: from its middle at the foot, (−½ to ½, 0 to 1, −½ to ½) ──

type Make = (b: Builder) => void

const SHAPED: Record<'slab' | 'pillar' | 'wall' | 'roof', (b: Builder, k: Material) => void> = {
  slab: (b, k) => {
    const [a, dark, light] = TONES[k]
    b.box(0.98, 0.42, 0.98, dark, 0, 0, 0, 0, 0)
    for (let i = 0; i < 4; i++) b.box(0.235, 0.5, 1, i % 2 ? a : light, -0.375 + i * 0.25, 0, 0, 0, 0.08)
  },
  pillar: (b, k) => {
    const [a, dark, light] = TONES[k]
    // (Of steel, a post.)
    if (k === 'steel') return b.box(0.17, 1, 0.17, dark, 0, 0, 0, 0, 0)
    b.box(0.5, 0.12, 0.5, dark, 0, 0, 0)
    for (let i = 0; i < 4; i++) b.box(0.32 + (i % 2) * 0.02, 0.19, 0.32 + (i % 2) * 0.02, i % 2 ? light : a, 0, 0.12 + i * 0.19, 0, 0, 0.08)
    b.box(0.5, 0.12, 0.5, dark, 0, 0.88, 0)
  },
  wall: (b, k) => {
    const [a, dark, light] = TONES[k]
    // (Of steel, a railing.)
    if (k === 'steel') {
      for (const y of [0.1, 0.9]) b.box(1, 0.06, 0.06, dark, 0, y, 0, 0, 0)
      for (let i = 0; i < 5; i++) b.box(i % 4 ? 0.035 : 0.07, 1, i % 4 ? 0.035 : 0.07, dark, -0.48 + i * 0.24, 0, 0, 0, 0)
      return
    }
    b.box(0.96, 0.98, 0.18, dark, 0, 0, 0, 0, 0)
    for (let j = 0; j < 4; j++) for (let i = 0; i < 3; i++) b.box(0.3, 0.215, 0.24, b.rnd() < 0.5 ? a : light, -0.335 + i * 0.335, 0.02 + j * 0.245, 0, 0, 0.08)
  },
  roof: (b, k) => {
    const [a, dark, light] = TONES[k]
    // Its steps underneath, and rows of tiles over them, falling to +z.
    for (let i = 0; i < 4; i++) b.box(1, 0.25 * (i + 0.7), 0.25, dark, 0, 0, 0.375 - i * 0.25, 0, 0)
    for (let r = 0; r < 5; r++)
      for (let c = 0; c < 4; c++) {
        const x = -0.375 + c * 0.25 + (r % 2 ? 0.06 : -0.06)
        b.part('box', b.rnd() < 0.3 ? light : a, Math.max(-0.38, Math.min(0.38, x)), 0.1 + r * 0.2, 0.42 - r * 0.2, 0.235, 0.06, 0.32, 0.62, 0, 0, 0, 0.13)
      }
  },
}

const wheel = (b: Builder, x: number, y: number, z: number, r = 0.42) => {
  b.tube('#322e2c', x, y, z, r, 0.24, 0, Math.PI / 2)
  b.tube(RUST, x, y, z, r * 0.66, 0.27, 0, Math.PI / 2)
  b.tube(IRON, x, y, z, r * 0.24, 0.36, 0, Math.PI / 2)
  for (let i = 0; i < 10; i++) {
    const t = (i / 10) * TAU
    b.part('box', '#201d1c', x, y + Math.sin(t) * r, z + Math.cos(t) * r, 0.26, 0.07, 0.07, -t)
  }
}
const eye = (b: Builder, x: number, y: number, z: number, s = 1) => {
  b.part('ball', DARK, x, y, z, 0.27 * s)
  b.part('ball', '#e9eef0', x, y, z + 0.08 * s, 0.22 * s)
  b.part('ball', CYAN, x, y, z + 0.2 * s, 0.13 * s, 0.13 * s, 0.13 * s, 0, 0, 0, CYAN_GLOW, 0)
  b.part('ball', '#14202a', x, y, z + 0.3 * s, 0.055 * s)
}
const horn = (b: Builder, x: number, y: number, z: number, s = 1) => {
  for (let i = 0; i < 7; i++) b.tube(i < 6 ? '#c9973a' : '#8c6522', x, y, z - 0.16 * s + i * 0.075 * s, (0.07 + i * i * 0.0065) * s, 0.09 * s, Math.PI / 2)
}
const cannon = (b: Builder, s = 1) => {
  b.box(0.6 * s, 0.24 * s, 0.6 * s, STEEL, 0, 0, 0)
  const e = 0.35
  const at = (t: number) => [0, 0.42 * s + Math.sin(e) * t * s, Math.cos(e) * t * s]
  b.beam(at(-0.3), at(0.62), 0.17 * s, DARK, 0, 'tube')
  b.beam(at(0.52), at(0.7), 0.22 * s, RUST, 0, 'tube')
  b.beam(at(-0.38), at(-0.22), 0.22 * s, RUST, 0, 'tube')
  for (const q of [-1, 1]) b.box(0.09 * s, 0.42 * s, 0.26 * s, IRON, q * 0.22 * s, 0.18 * s, 0)
}
const claw = (b: Builder, y: number, open = 0.3) => {
  for (let i = 0; i < 3; i++) {
    const t = i * 2.09 + 0.5
    const [c, s] = [Math.cos(t), Math.sin(t)]
    b.beam([c * 0.1, y, s * 0.1], [c * open, y - 0.24, s * open], 0.08, RUST)
    b.beam([c * open, y - 0.24, s * open], [c * open * 0.35, y - 0.5, s * open * 0.35], 0.07, IRON)
  }
}
const drum = (b: Builder, c: string, band: string) => {
  b.tube(c, 0, 0.42, 0, 0.34, 0.84)
  for (const y of [0.04, 0.29, 0.55, 0.8]) b.tube(band, 0, y, 0, 0.36, 0.06)
  b.tube(DARK, 0, 0.85, 0, 0.28, 0.02)
}
/** The leg of a machine, its foot swung by `swing`. (In a machine it is a mesh of its own: stage.ts moves it.) */
export const legModel: Make = (b) => {
  b.part('ball', DARK, 0, 0.86, 0, 0.17)
  b.beam([0, 0.86, 0], [0.22, 0.98, 0.22], 0.15, STEEL)
  b.beam([0.22, 0.98, 0.22], [0.3, 0.16, 0.3], 0.12, RUST)
  b.beam([0.14, 0.72, 0.14], [0.27, 0.45, 0.27], 0.06, '#c9d0d4')
  b.part('ball', DARK, 0.22, 0.98, 0.22, 0.13)
  b.part('stump', DARK, 0.3, 0.08, 0.3, 0.2, 0.16, 0.2)
}
/** The blades of a propeller, about their own middle. */
export const bladesModel: Make = (b) => {
  for (let i = 0; i < 4; i++) {
    const t = (i * Math.PI) / 2
    b.part('box', '#c3cacd', Math.cos(t) * 0.3, 0, Math.sin(t) * 0.3, 0.56, 0.04, 0.14, 0.25, -t, 0)
  }
  b.part('ball', '#c0533c', 0, 0.03, 0, 0.1)
}
export const BLADES_Y = 0.84

const PART_MODELS: Record<Part, Make> = {
  leg: legModel,
  wheel: (b) => wheel(b, 0, 0.44, 0),
  propeller: (b) => {
    b.box(0.4, 0.42, 0.4, STEEL, 0, 0, 0)
    b.box(0.5, 0.08, 0.5, '#d8a13a', 0, 0.4, 0)
    b.tube(DARK, 0, 0.64, 0, 0.06, 0.4)
  },
  eye: (b) => {
    b.box(0.3, 0.3, 0.3, STEEL, 0, 0, 0)
    eye(b, 0, 0.55, 0, 1.25)
  },
  horn: (b) => {
    b.box(0.34, 0.3, 0.34, STEEL, 0, 0, -0.1)
    horn(b, 0, 0.55, 0, 1.3)
  },
  cannon: (b) => cannon(b, 1.15),
  claw: (b) => {
    b.box(0.5, 0.3, 0.5, STEEL, 0, 0.66, 0)
    b.tube(DARK, 0, 0.62, 0, 0.13, 0.2)
    claw(b, 0.6)
  },
  battery: (b) => {
    b.box(0.62, 0.78, 0.5, DARK, 0, 0, 0)
    b.box(0.66, 0.14, 0.54, '#d8a13a', 0, 0.62, 0)
    for (const s of [-1, 1]) b.tube(IRON, s * 0.16, 0.84, 0, 0.07, 0.14)
    for (let i = 0; i < 3; i++) b.part('box', '#7be07a', 0, 0.14 + i * 0.15, 0.255, 0.36, 0.09, 0.02, 0, 0, 0, CYAN_GLOW, 0)
  },
  solar: (b) => {
    b.beam([0, 0, 0], [0, 0.5, 0], 0.1, DARK)
    b.part('box', '#aeb6ba', 0, 0.58, 0, 1, 0.05, 0.82, 0.5)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++) {
        const at = (j - 1) * 0.25
        b.part('box', b.pick(['#24477a', '#2c5590', '#1f3d6b']), -0.35 + i * 0.235, 0.62 - at * Math.sin(0.5), at * Math.cos(0.5) + 0.02, 0.2, 0.03, 0.21, 0.5)
      }
  },
  lamp: (b) => {
    b.box(0.34, 0.1, 0.34, DARK, 0, 0, 0)
    b.part('box', '#ffc266', 0, 0.36, 0, 0.3, 0.44, 0.3, 0, 0, 0, 1.6, 0)
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.05, 0.5, 0.05, DARK, x * 0.17, 0.1, z * 0.17)
    b.part('cone', DARK, 0, 0.7, 0, 0.32, 0.24, 0.32, 0, 0.4)
  },
  powder: (b) => {
    drum(b, '#8a4a2c', '#4a4442')
    b.box(0.36, 0.28, 0.02, '#e6d9b8', 0, 0.28, 0.35)
    b.part('ball', '#2b2526', 0, 0.42, 0.37, 0.09, 0.09, 0.03)
    b.beam([0, 0.85, 0], [0.1, 1, 0.05], 0.03, '#d9cbb0')
  },
  tablet: (b) => {
    b.box(0.95, 0.14, 0.6, '#6f6c78', 0, 0, 0)
    b.box(0.82, 1.2, 0.26, '#4b4f66', 0, 0.12, 0)
    b.box(0.68, 0.88, 0.03, '#182036', 0, 0.32, 0.135, 0, 0)
    const lines = [[0.3, 0], [0.42, 1], [0.32, 1], [0.44, 2], [0.2, 1], [0.36, 1], [0.12, 0]]
    lines.forEach(([w, t], i) => b.part('box', ['#46d3dd', '#f0c65a', '#f07f9a', '#86d078'][i % 4], -0.27 + t * 0.06 + w / 2, 1.1 - i * 0.11, 0.16, w, 0.05, 0.02, 0, 0, 0, 1.2, 0))
    b.part('gem', CYAN, 0, 1.55, 0, 0.12, 0.24, 0.12, 0, 0, 0, CYAN_GLOW, 0)
  },
}

/** How long a tube on a ceiling is, along z (scripts/weat_under.py puts them so far apart). */
const TUBE_L = 4
/** A lamp of another make: one length of a row of tubes along a ceiling, over it and the cells after it. */
const tube: Make = (b) => {
  b.box(0.3, 0.05, TUBE_L, '#8b8f92', 0, 0.86, TUBE_L / 2 - 0.5, 0, 0)
  b.part('box', '#fff6e2', 0, 0.8, TUBE_L / 2 - 0.5, 0.2, 0.12, TUBE_L - 0.12, 0, 0, 0, 1.7, 0)
}

const crystal: Make = (b) => {
  for (let i = 0; i < 6; i++) b.part('rock', '#6d6876', b.span(-0.35, 0.35), 0.1, b.span(-0.35, 0.35), b.span(0.14, 0.24), 0.16, 0.2, b.rnd() * 3, b.rnd() * 3, 0, 0, 0.12)
  for (const [x, z, h, r, t] of [[0, 0, 1.1, 0.19, 0], [0.26, 0.1, 0.75, 0.13, -0.35], [-0.26, 0.05, 0.8, 0.13, 0.35], [0.05, 0.28, 0.6, 0.11, 0.1], [-0.1, -0.26, 0.7, 0.12, 0.15]])
    b.part('gem', b.pick(['#7fe3ea', '#a5f0f2', '#59c8d8']), x * 1.2, h * 0.5, z * 1.2, r, h * 0.6, r, 0, b.rnd() * 1.5, t, 0.5, 0.05)
}
const glass: Make = (b) => {
  for (const y of [0, 0.92]) for (const q of [-1, 1]) b.box(1, 0.08, 0.08, '#7f8a90', 0, y, q * 0.46), b.box(0.08, 0.08, 0.84, '#7f8a90', q * 0.46, y, 0)
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.08, 0.84, 0.08, '#7f8a90', x * 0.46, 0.08, z * 0.46)
  b.box(0.86, 0.86, 0.86, '#9fcfdc', 0, 0.07, 0, 0, 0)
  for (let i = 0; i < 3; i++) b.part('box', '#d2f0f5', 0.44, 0.35 + i * 0.12, -0.1 + i * 0.12, 0.01, 0.05, 0.3, 0.8), b.part('box', '#d2f0f5', -0.1 + i * 0.12, 0.35 + i * 0.12, 0.44, 0.3, 0.05, 0.01, 0, 0, 0.8)
}

type Species = { spray: Spray; leaves: readonly string[]; /** How far down the crown is widest (0, its foot; 1, its top), how much of it is leaves, and how high it is for its width. */ widest: number; dense: number; high: number }
/** What a tree may be, by its look (kinds.ts growthOf): one of the old trees; a young one of a street's, thin and light; an evergreen; and one with red leaves. */
const SPECIES: readonly (readonly Species[])[] = [
  [
    { spray: 'broad', leaves: LEAVES[0], widest: 0.42, dense: 1, high: 2.1 },
    { spray: 'broad', leaves: LEAVES[1], widest: 0.36, dense: 0.95, high: 1.9 },
    { spray: 'fine', leaves: LEAVES[2], widest: 0.45, dense: 1.05, high: 2.2 },
    { spray: 'fine', leaves: LEAVES[3], widest: 0.5, dense: 0.85, high: 1.9 },
  ],
  [{ spray: 'broad', leaves: ['#6f9f42', '#86b552', '#9cc563'], widest: 0.4, dense: 0.62, high: 2.6 }],
  [{ spray: 'fine', leaves: ['#3a6d3f', '#477d48', '#588d53'], widest: 0.4, dense: 1.25, high: 1.9 }],
  [{ spray: 'broad', leaves: ['#7c2f3a', '#94404a', '#a9554f'], widest: 0.42, dense: 0.95, high: 2.1 }],
]
const BARK = '#64503e'

/** A bough's leaves: sprays over a low dome `r` wide to each side and `up` high, its middle at (x, y, z), that face out from it, and up. `loose`: how freely it moves. */
const leafy = (b: Builder, kind: Spray, leaves: readonly string[], x: number, y: number, z: number, r: number, up: number, size: number, dense: number, loose: number) => {
  const bough = b.rnd()
  // (Most of a bough's leaves are of one green, a little another's.)
  const most = b.pick(leaves)
  const n = Math.max(12, Math.round((dense * TAU * r * (r + up) * (r < 1 ? 0.95 : 0.7)) / (size * size)))
  for (let i = 0; i < n; i++) {
    // (From the rim's underside to its top, each as much as there is of it.)
    const u = b.span(-0.22, 1)
    const q = Math.sqrt(1 - u * u)
    const t = i * 2.4 + b.span(-0.5, 0.5)
    const [c, s] = [Math.cos(t), Math.sin(t)]
    // (A few inside, too: one sees into it.)
    const k = i % 4 ? b.span(0.8, 1.02) : b.span(0.35, 0.75)
    b.spray(kind, b.rnd() < 0.7 ? most : b.pick(leaves), x + c * q * r * k, y + u * up * k, z + s * q * r * k, size * b.span(0.82, 1.18), [c * q + b.span(-0.4, 0.4), u + 0.2 + b.span(-0.25, 0.25), s * q + b.span(-0.4, 0.4)], loose, bough)
  }
}
/** A tree `h` high with a crown `r` wide to each side: its trunk, that forks into limbs, and at the end of each a bough of leaves; they stand in tiers, one over another, with air between. */
const tree = (b: Builder, h: number, r: number, look = 0) => {
  const of = b.pick(SPECIES[look])
  const thick = trunkOf('tree', h)
  const crownH = Math.max(1.3, Math.min(h * 0.74, r * of.high))
  const foot = h - crownH
  const tiers = Math.max(2, Math.min(6, Math.round(crownH / 1.5)))
  const each = crownH / tiers
  const size = Math.min(0.95, 0.52 + r * 0.09)
  b.part('stump', BARK, 0, (foot + crownH * 0.25) / 2, 0, thick, foot + crownH * 0.25, thick)
  b.beam([0, foot + crownH * 0.2, 0], [b.span(-0.1, 0.1) * r, h - each * 0.7, b.span(-0.1, 0.1) * r], thick * 0.7, BARK)
  const bough = (x: number, y: number, z: number, wide: number, up: number) => {
    const far = Math.hypot(x, z)
    if (far > 0.3) b.beam([0, Math.max(foot * 0.8, y - far * 0.75), 0], [x * 0.9, y, z * 0.9], thick * 0.42, BARK)
    leafy(b, of.spray, of.leaves, x, y, z, wide, up, size, of.dense, 0.35 + (0.65 * far) / r)
  }
  for (let i = 0; i < tiers; i++) {
    const at = (i + 0.35) / tiers
    const reach = r * Math.sqrt(Math.max(0.12, 1 - ((at - of.widest) / (at > of.widest ? 1.06 - of.widest : of.widest + 0.45)) ** 2))
    const y = foot + crownH * at
    if (i === tiers - 1) {
      bough(b.span(-0.12, 0.12) * r, h - each * 0.72, b.span(-0.12, 0.12) * r, Math.max(0.5, reach * 0.8), each * 0.72)
      continue
    }
    const n = Math.max(3, Math.round(2.6 + reach * 0.6))
    const wide = Math.max(0.45, Math.min(reach * 0.62, 0.6 + reach * 0.34))
    for (let k = 0; k < n; k++) {
      const t = ((k + b.span(-0.22, 0.22)) / n) * TAU + i * 1.9
      const far = Math.max(0, reach - wide) * b.span(0.86, 1.08)
      const w = wide * b.span(0.84, 1.14)
      bough(Math.cos(t) * far, y + b.span(-0.16, 0.16) * each, Math.sin(t) * far, w, Math.min(w * 0.6, each * 0.52))
    }
    if (reach > 2.2) bough(b.span(-0.2, 0.2), y + each * 0.25, b.span(-0.2, 0.2), reach * 0.5, each * 0.55)
  }
}
/** A pine: whorls of branches that hang a little, the higher the shorter, with air between. */
const pine = (b: Builder, h: number, r: number) => {
  const c = b.pick([['#2c5a41', '#356849', '#417652'], ['#33644a', '#3d7355', '#4a8060'], ['#27503d', '#305e47', '#3b6b52']])
  const thick = trunkOf('pine', h)
  b.part('cone', '#54392a', 0, h * 0.48, 0, thick, h * 0.96, thick)
  const n = Math.round(Math.max(4, Math.min(15, h * 0.95)))
  const size = Math.min(1.15, 0.6 + r * 0.16)
  for (let i = 0; i < n; i++) {
    const at = i / n
    const reach = Math.max(0.3, r * (1 - at) ** 0.85)
    const y = h * (0.16 + 0.8 * at)
    const m = Math.max(4, Math.round(4 + reach * 2))
    for (let k = 0; k < m; k++) {
      const t = ((k + b.span(-0.2, 0.2)) / m) * TAU + i * 1.3
      const [x, z] = [Math.cos(t), Math.sin(t)]
      const [far, bough] = [reach * b.span(0.85, 1.1), b.rnd()]
      const steps = Math.max(1, Math.round((far / size) * 1.7))
      for (let j = 0; j < steps; j++) {
        const d = ((j + 0.65) / steps) * far
        const aside = b.span(-0.16, 0.16) * d
        b.spray('needles', b.pick(c), x * d - z * aside, y - d * 0.3 + b.span(-0.05, 0.05), z * d + x * aside, size * b.span(0.85, 1.15), [x * 0.5 + b.span(-0.25, 0.25), 0.9, z * 0.5 + b.span(-0.25, 0.25)], 0.25 + (0.6 * d) / Math.max(1, r), bough)
      }
    }
  }
  b.spray('needles', c[1], 0, h * 0.97, 0, size * 0.8, [0.7, 0.3, 0.6], 0.4, 0)
  b.spray('needles', c[1], 0, h * 0.97, 0, size * 0.8, [-0.6, 0.3, 0.7], 0.4, 0)
}
/** A palm: a bare trunk, and long leaves that rise from its top and bend over, each of a few cards end to end. */
const palm = (b: Builder, h: number, r: number) => {
  const greens = ['#4f7f3a', '#5f8f43', '#6f9c4c']
  const top = h - r * 0.55
  for (let i = 0; i < 5; i++) b.part('stump', i % 2 ? '#8a7458' : '#7c684f', 0, (top * (i + 0.5)) / 5, 0, 0.21 - i * 0.012, top / 5 + 0.02, 0.21 - i * 0.012, 0, i)
  b.part('clump', '#8b7a4c', 0, top + 0.05, 0, 0.27, 0.34, 0.27)
  const n = 20
  for (let i = 0; i < n; i++) {
    const t = i * 2.4 + b.span(-0.2, 0.2)
    const bough = b.rnd()
    // The youngest stand up, the oldest hang.
    let rise = 1.25 - (i / n) * 1.6
    const l = r * 0.42
    let [d, y] = [0.12, top + 0.15]
    for (let j = 0; j < 4; j++) {
      const [c, s] = [Math.cos(rise), Math.sin(rise)]
      const [mx, my] = [d + (c * l) / 2, y + (s * l) / 2]
      const [x, z] = [Math.cos(t), Math.sin(t)]
      b.spray('frond', greens[i % 3], x * mx, my, z * mx, l * 1.04, [-x * s, c, -z * s], 0.15 + j * 0.28, bough, [x * c, s, z * c])
      d += c * l
      y += s * l
      rise -= 0.52
    }
  }
}
const bush: Make = (b) => {
  const of = b.pick(SPECIES[0])
  for (let i = 0; i < 3; i++) leafy(b, 'fine', of.leaves, Math.cos(i * 2.1) * 0.2, 0.2 + i * 0.05, Math.sin(i * 2.1) * 0.2, b.span(0.26, 0.34), b.span(0.24, 0.34), 0.36, 0.9, 0.35)
  if (b.rnd() < 0.5) for (let i = 0; i < 6; i++) b.part('bit', '#c9405a', b.span(-0.3, 0.3), b.span(0.3, 0.55), b.span(-0.3, 0.3), 0.05)
}
const wheat: Make = (b) => {
  for (let r = 0; r < 2; r++)
    for (let i = 0; i < 7; i++) {
      const [x, z, h] = [-0.43 + i * 0.143, -0.25 + r * 0.5 + b.span(-0.08, 0.08), b.span(0.5, 0.72)]
      b.part('blade', b.pick(['#d1ab4b', '#c29a3f', '#dcba5f']), x, h / 2, z, 0.1, h, 0.1, b.span(-0.15, 0.15), b.rnd() * 3, b.span(-0.15, 0.15))
      b.part('bit', '#e3c56c', x, h, z, 0.07, 0.13, 0.07)
    }
}
export const CAR_COLOURS = ['#e9eaea', '#26292d', '#8c9298', '#b9bec2', '#4a5058', '#f2f2ef', '#7a2a2c', '#2f4d78'] as const
/** A car, its front to +z, as large as cars.ts says, in one of the looks (kinds.ts lookOf): colours, and a car or a taller one. */
export const car = (b: Builder, look: number) => {
  const c = CAR_COLOURS[look % 8]
  const design = designOf(look)
  if (design) return carBody(b, design, c)
  const { w, l, h, from } = sizeOf(look)
  const glass = '#2b3840'
  b.box(w, 0.42, l, c, 0, 0.3, 0, 0, 0)
  b.box(w - 0.06, 0.18, l - 0.5, c, 0, 0.7, -0.05, 0, 0)
  // The cabin: glass all round, and the roof on it.
  const to = 0.75
  const mid = (from + to) / 2
  b.box(w - 0.22, h - 1.0, to - from, glass, 0, 0.86, mid, 0, 0)
  b.box(w - 0.3, 0.09, to - from - 0.5, c, 0, h - 0.12, mid - 0.05, 0, 0)
  b.part('box', glass, 0, (0.86 + h - 0.1) / 2, to + 0.12, w - 0.3, 0.07, (h - 0.9) * 1.25, 0.75, 0, 0, 0, 0)
  for (const x of [-1, 1]) for (const z of [-0.12, -1.15]) if (z > from) b.box(0.05, h - 1.0, 0.08, c, x * (w / 2 - 0.1), 0.86, z, 0, 0)
  for (const x of [-1, 1]) for (const z of [-1.4, 1.42]) b.tube('#1f2022', x * (w / 2 - 0.08), 0.33, z, 0.33, 0.2, 0, Math.PI / 2), b.tube('#9aa0a5', x * (w / 2 - 0.02), 0.33, z, 0.19, 0.12, 0, Math.PI / 2)
  for (const x of [-1, 1]) b.box(0.36, 0.11, 0.05, '#eef3f5', x * 0.66, 0.56, l / 2, 0, 0), b.box(0.34, 0.12, 0.05, '#9c2320', x * 0.68, 0.6, -l / 2, 0, 0)
  b.box(w - 0.7, 0.1, 0.05, '#23272b', 0, 0.42, l / 2, 0, 0)
}

/** Whether a cell is drawn by a model of its own, not as a cube of the land (chunk.ts). */
export function hasModel(cell: number) {
  const kind = kindOf(cell)
  return !!kind && (!isMaterial(kind) || (shapeOf(cell) !== 'block' && !isTiledSlab(cell)) || kind === 'glass' || kind === 'crystal')
}

/** The model of what a cell holds, stood in the cell (from its corner). */
export function buildCell(b: Builder, cell: number, x: number, y: number, z: number, o: { bare?: boolean } = {}) {
  const kind = kindOf(cell)
  if (!kind || kind === 'carBody' || kind === 'planeBody') return
  // (Of a parked one, the looks past the bodies there are, are the same bodies wrecked: ruin.ts.)
  if (kind === 'car') return b.in(x + 0.5, y, z + 0.5, headingOf(cell), () => (lookOf(cell) < BODIES ? car(b, lookOf(cell)) : wreck(b, lookOf(cell) % BODIES, harmAt(x, z))))
  if (kind === 'plane') return b.in(x + 0.5, y, z + 0.5, headingOf(cell), () => buildPlane(b, cell))
  if (isTree(kind)) {
    const { h, r } = treeOf(cell)
    // (One with no size of its own is a young one.)
    const [H, R] = h ? [h, r] : [b.span(2.4, 3.1), kind === 'tree' ? 1.05 : 0.92]
    return b.in(x + 0.5, y, z + 0.5, b.rnd() * 6, () => {
      b.rootHere(H)
      ;(kind === 'palm' ? palm : kind === 'pine' ? pine : tree)(b, H, R, growthOf(cell))
    })
  }
  const facing = facingOf(cell)
  b.in(x + 0.5, y, z + 0.5, (facing * Math.PI) / 2, () => {
    if (isPart(kind)) {
      if (kind === 'lamp' && shapeOf(cell) !== 'block') tube(b)
      else PART_MODELS[kind](b)
      if (kind === 'propeller' && !o.bare) b.in(0, BLADES_Y, 0, 0.4, () => bladesModel(b))
    } else if (!isMaterial(kind)) b.in(0, 0, 0, b.rnd() * 6, () => (b.rootHere(1), (kind === 'bush' ? bush : wheat)(b)), b.span(0.9, 1.15))
    else {
      const shape = shapeOf(cell)
      if (shape !== 'block') SHAPED[shape](b, kind)
      else if (kind === 'crystal') crystal(b)
      else if (kind === 'glass') glass(b)
      else solid(b, kind)
    }
  })
}

/** A whole block by itself (in a machine, in the bag's pictures): the land draws its own from the tiles. */
function solid(b: Builder, k: Material) {
  const [a, dark, light] = TONES[k]
  b.box(0.96, 0.98, 0.96, dark, 0, 0, 0, 0, 0)
  if (k === 'wood') {
    for (let i = 0; i < 5; i++) b.box(1, 0.175, 1, i % 2 ? a : light, 0, i * 0.2 + 0.01, 0, 0, 0.06)
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.1, 1, 0.1, dark, x * 0.47, 0.005, z * 0.47)
  } else if (k === 'brick' || k === 'stone') {
    const [rows, n] = k === 'brick' ? [4, 3] : [3, 2]
    for (let r = 0; r < rows; r++)
      for (let i = 0; i < n; i++)
        for (let j = 0; j < n; j++) {
          if (i > 0 && i < n - 1 && j > 0 && j < n - 1 && r < rows - 1) continue
          const u = 1 / n
          b.box(u * 0.9, (1 / rows) * 0.86, u * 0.9, b.rnd() < 0.3 ? light : a, -0.5 + u * (i + 0.5), (r + 0.08) / rows, -0.5 + u * (j + 0.5), 0, 0.12)
        }
  } else if (k === 'iron') {
    for (let i = 0; i < 6; i++) for (const s of [-1, 1]) for (const f of [0, 1]) b.box(f ? 0.12 : 0.05, 0.98, f ? 0.05 : 0.12, b.rnd() < 0.3 ? RUST : i % 2 ? a : light, f ? -0.415 + i * 0.166 : s * 0.48, 0, f ? s * 0.48 : -0.415 + i * 0.166, 0, 0.08)
    for (let i = 0; i < 6; i++) b.box(0.12, 0.04, 0.98, b.rnd() < 0.3 ? RUST : i % 2 ? a : light, -0.415 + i * 0.166, 0.97, 0)
  } else if (k === 'steel') {
    for (const s of [-1, 1])
      for (const q of [-1, 1])
        for (const y of [0.03, 0.52]) {
          b.box(0.45, 0.45, 0.04, a, q * 0.24, y, s * 0.49, 0, 0.05)
          b.box(0.04, 0.45, 0.45, a, s * 0.49, y, q * 0.24, 0, 0.05)
        }
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.45, 0.04, 0.45, light, x * 0.24, 0.97, z * 0.24, 0, 0.05)
  } else if (k === 'alloy') {
    for (const s of [-1, 1])
      for (const [u, y, w, h] of [[-0.2, 0.3, 0.05, 0.42], [0, 0.7, 0.45, 0.05], [0.22, 0.45, 0.05, 0.5], [0.05, 0.2, 0.4, 0.05]]) {
        b.part('box', CYAN, u, y, s * 0.485, w, h, 0.02, 0, 0, 0, CYAN_GLOW, 0)
        b.part('box', CYAN, s * 0.485, y, u, 0.02, h, w, 0, 0, 0, CYAN_GLOW, 0)
      }
    b.box(0.6, 0.03, 0.6, light, 0, 0.98, 0)
  } else {
    b.box(1, 0.97, 1, a, 0, 0, 0, 0, 0)
    for (let i = 0; i < 26; i++) b.part('bit', b.rnd() < 0.5 ? dark : light, b.span(-0.47, 0.47), 0.98, b.span(-0.47, 0.47), 0.05), b.part('bit', b.rnd() < 0.5 ? dark : light, 0.5, b.span(0.05, 0.9), b.span(-0.47, 0.47), 0.05), b.part('bit', b.rnd() < 0.5 ? dark : light, b.span(-0.47, 0.47), b.span(0.05, 0.9), 0.5, 0.05)
  }
}

// ── What moves ──

const HAIR = ['#4a2f22', '#2d2527', '#c99a45', '#a8492c', '#d8d2c8', '#6b4a30']
const CLOTH = ['#b5443c', '#3f6ea8', '#4f8a55', '#d19a3a', '#7d559c', '#d9cbb0', '#36808a']
const TROUSERS = ['#4a4038', '#3a4458', '#6a5238']
export const idHash = (id: string) => [...id].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) >>> 0, 7)
export function tonesOf(id: string) {
  const h = idHash(id)
  return [HAIR[h % HAIR.length], CLOTH[(h >>> 4) % CLOTH.length], TROUSERS[(h >>> 8) % TROUSERS.length], '#e8b990']
}
/** The gender of one who chooses none: whoever drives a car, in it and out of it. */
export const genderOf = (id: string): Gender => GENDERS[(idHash(id) >>> 12) % GENDERS.length]
export function sheepModel() {
  const b = new Builder(5)
  for (let i = 0; i < 22; i++) b.part('bit', '#ece6d8', b.span(-0.17, 0.17), b.span(0.34, 0.62), b.span(-0.3, 0.3), b.span(0.15, 0.22), undefined, undefined, b.rnd() * 3, b.rnd() * 3)
  b.box(0.18, 0.2, 0.2, '#3b3330', 0, 0.46, 0.44)
  for (const s of [-1, 1]) b.box(0.12, 0.05, 0.06, '#3b3330', s * 0.13, 0.6, 0.4)
  for (const x of [-1, 1]) for (const z of [-1, 1]) b.box(0.07, 0.3, 0.07, '#3b3330', x * 0.12, 0, z * 0.2)
  return b.geometry()
}
export function bombModel(shell = '#2b2526') {
  const b = new Builder(6)
  b.part('ball', shell, 0, 0.24, 0, 0.24)
  b.tube('#4a4442', 0, 0.47, 0, 0.08, 0.08)
  b.beam([0, 0.5, 0], [0.09, 0.66, 0.04], 0.035, '#d9cbb0')
  b.part('bit', '#ffb84d', 0.09, 0.68, 0.04, 0.09, undefined, undefined, 0, 0, 0, 2.4, 0)
  return b.geometry()
}
/** A pickaxe, leaning across the picture: its handle up to the right, its head over the top of it. */
function pickaxeModel() {
  const b = new Builder(4)
  // (Across the picture is +x −z; up is y.)
  const at = (u: number, y: number) => [u * Math.SQRT1_2, y, -u * Math.SQRT1_2] as const
  b.beam(at(-0.5, -0.12), at(0.3, 0.92), 0.12, '#8a5a34')
  b.beam(at(-0.5, -0.12), at(-0.36, 0.06), 0.15, DARK)
  const head = [at(-0.36, 1.02), at(0.02, 1.14), at(0.38, 1.02), at(0.6, 0.66), at(0.62, 0.24)]
  head.slice(1).forEach((p, i) => b.beam(head[i], p, i === 1 || i === 2 ? 0.2 : 0.14, i % 2 ? '#a9b4bc' : STEEL))
  return b.geometry()
}

/** An item's picture's worth, about the middle of a cell. (A bomb's shell is lighter than the one thrown: the hotbar is dark.) */
export function itemModel(item: Item) {
  if (item.what === 'pickaxe') return pickaxeModel()
  if (item.what === 'bomb') return bombModel('#59626d')
  const b = new Builder(hash(item.kind.length, 3))
  buildCell(b, cellOf(item.kind, item.shape), -0.5, 0, -0.5)
  return b.geometry()
}
