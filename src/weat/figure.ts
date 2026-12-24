// The body of whoever walks the world, a person or one of them: one shape with joints in it, bent by its bones, so that
// all of someone is drawn at once, however many joints they have. Its parts are built where they are as one stands
// upright, each on its bone (model.ts, robotModel.ts); motion.ts says how the bones are turned.

import * as T from 'three'

import { Builder } from './model'

/** How high a person's hips are, and their shoulders; how far from their middle a leg hangs, and an arm. A grown one 1.7 m tall, 0.49 m across the arms, clothed. */
export const LEG_H = 0.88
export const SHOULDER_H = 1.38
export const LEG_X = 0.08
export const ARM_X = 0.2
/** How high the ankle is, and how long the leg is from hip to knee and from knee to ankle; and from the shoulder to the elbow, and the elbow to the hand. */
export const ANKLE_H = 0.07
export const THIGH_L = 0.41
export const SHIN_L = LEG_H - ANKLE_H - THIGH_L
export const UPPER_ARM_L = 0.3
export const FOREARM_L = 0.3

/** `loose`: what hangs on the trunk and comes after it: a pack on the back, a belly. The right side is −x. */
export const BONES = ['hips', 'chest', 'head', 'loose', 'armR', 'foreR', 'armL', 'foreL', 'legR', 'shinR', 'footR', 'legL', 'shinL', 'footL'] as const
export type BoneName = (typeof BONES)[number]
const PARENT: Record<BoneName, BoneName | null> = { hips: null, chest: 'hips', head: 'chest', loose: 'chest', armR: 'chest', foreR: 'armR', armL: 'chest', foreL: 'armL', legR: 'hips', shinR: 'legR', footR: 'shinR', legL: 'hips', shinL: 'legL', footL: 'shinL' }

/** How far from the middle a leg and an arm of this body are. */
export type Build = { legX: number; armX: number }
const PERSON: Build = { legX: LEG_X, armX: ARM_X }
/** Where each bone turns, as one stands. */
function placeOf(bone: BoneName, { legX, armX }: Build): [number, number, number] {
  const side = bone.endsWith('R') ? -1 : 1
  if (bone === 'hips') return [0, LEG_H, 0]
  if (bone === 'chest') return [0, 1, 0]
  if (bone === 'head') return [0, 1.42, 0]
  if (bone === 'loose') return [0, 1.1, 0]
  if (bone.startsWith('arm')) return [side * armX, SHOULDER_H, 0]
  if (bone.startsWith('fore')) return [side * armX, SHOULDER_H - UPPER_ARM_L, 0]
  if (bone.startsWith('leg')) return [side * legX, LEG_H, 0]
  if (bone.startsWith('shin')) return [side * legX, LEG_H - THIGH_L, 0]
  return [side * legX, ANKLE_H, 0]
}

/** A body as it is built: what is on each bone. */
export class Body {
  private on = new Map<BoneName, Builder>()
  constructor(
    private seed: number,
    readonly build: Build = PERSON,
  ) {}
  /** What is on a bone, built in the body's own place, from between its feet. */
  bone(name: BoneName) {
    let b = this.on.get(name)
    if (!b) this.on.set(name, (b = new Builder(this.seed + this.on.size)))
    return b
  }
  /** The same on the bone of either side: `make` builds it from where the bone turns; `side`: 1 on the left, −1 on the right. */
  both(name: 'arm' | 'fore' | 'leg' | 'shin' | 'foot', make: (b: Builder, side: number) => void) {
    for (const bone of [`${name}R`, `${name}L`] as const) {
      const b = this.bone(bone)
      b.in(...placeOf(bone, this.build), 0, () => make(b, bone.endsWith('R') ? -1 : 1))
    }
  }
  geometry() {
    return jointed([...this.on].map(([bone, b]) => ({ bone: BONES.indexOf(bone), g: b.geometry() })))
  }
}
/** Their eyes, as high as that; shut, a line. */
export const drawEyes = (head: Builder, isShut = false, y = 1.575) => {
  for (const s of [-1, 1]) head.box(0.026, isShut ? 0.009 : 0.035, 0.01, '#241d22', s * 0.036, y, 0.102, 0, 0)
}
/** One shape of many, each whole on the bone of that number. */
export function jointed(parts: { bone: number; g: T.BufferGeometry }[]) {
  const n = parts.reduce((sum, { g }) => sum + g.attributes.position.count, 0)
  const all = { position: new Float32Array(n * 3), normal: new Int8Array(n * 3), color: new Uint8Array(n * 4) }
  const [index, weight] = [new Uint8Array(n * 4), new Uint8Array(n * 4)]
  let at = 0
  for (const { bone, g } of parts) {
    for (const k of ['position', 'normal', 'color'] as const) all[k].set(g.attributes[k].array as never, at * g.attributes[k].itemSize)
    for (let i = 0; i < g.attributes.position.count; i++, at++) (index[at * 4] = bone), (weight[at * 4] = 255)
  }
  const whole = new T.BufferGeometry()
  whole.setAttribute('position', new T.BufferAttribute(all.position, 3))
  whole.setAttribute('normal', new T.BufferAttribute(all.normal, 3, true))
  whole.setAttribute('color', new T.BufferAttribute(all.color, 4, true))
  whole.setAttribute('skinIndex', new T.BufferAttribute(index, 4))
  whole.setAttribute('skinWeight', new T.BufferAttribute(weight, 4, true))
  return whole
}

export type Bones = Record<BoneName, T.Bone>
/** Whatever they do, they are within this of the point they stand at: looking for it each time would cost more than it saves. */
const WITHIN = new T.Sphere(new T.Vector3(0, 0.9, 0), 2)

/** Where a bone turns, in the body's own place, and the one it hangs on; null: none. */
export type Joint = { of: string | null; at: readonly [number, number, number] }
/** A shape on bones of its own: each after the one it hangs on. */
export function rigged<N extends string>(geometry: T.BufferGeometry, material: T.Material, names: readonly N[], jointOf: (name: N) => Joint) {
  const bones = {} as Record<N, T.Bone>
  for (const name of names) {
    const b = (bones[name] = new T.Bone())
    b.rotation.order = 'YXZ'
    const { of, at } = jointOf(name)
    b.position.set(...at)
    if (!of) continue
    b.position.sub(place.set(...jointOf(of as N).at))
    bones[of as N].add(b)
  }
  const mesh = new T.SkinnedMesh(geometry, material)
  mesh.add(bones[names[0]])
  mesh.bind(new T.Skeleton(names.map((n) => bones[n]), names.map((n) => new T.Matrix4().makeTranslation(...(jointOf(n).at.map((v) => -v) as [number, number, number])))), new T.Matrix4())
  mesh.boundingSphere = WITHIN
  mesh.castShadow = mesh.receiveShadow = true
  return { mesh, bones }
}
const place = new T.Vector3()
/** The same on a person's. */
export function figureOf(geometry: T.BufferGeometry, material: T.Material, build: Build = PERSON): { mesh: T.SkinnedMesh; bones: Bones } {
  const figure = rigged(geometry, material, BONES, (name) => ({ of: PARENT[name], at: placeOf(name, build) }))
  // (An arm is raised after it is held out.)
  figure.bones.armR.rotation.order = figure.bones.armL.rotation.order = 'XYZ'
  return figure
}
