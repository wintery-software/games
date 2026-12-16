// The minions on gan deng yan's table: as a card falls to its place there, its frame and its words go, and its outline
// draws in to a rounded hexagon of its picture alone, in a raised rim of its rarity's metal; taken up again, it is a card
// again. One shape does both: each point of it has its place on the card and its place on the hexagon, and lies so far
// between the two. The rim and the edge are real ones, lit as all else is.

import * as THREE from 'three'

import { CARD_H, CARD_R, CARD_W } from '../art'
import { CARD_T, FaceLayersMaterial, backMaterial } from '../props'
import { PICTURE_ON_CARD, SCENE } from './art'
import { burning } from './burn'

type P = [x: number, y: number]
/** How far a point is out of a shape (mm; less than 0: in it). */
type Outline = (x: number, y: number) => number

/** A hexagon's, so far from its middle to its sides and its corners so round, a corner at its top (else a side). */
const hexagon =
  (apothem: number, round: number, isPointy: boolean) =>
  (out: number): Outline => {
    const a = apothem - round
    const half = a / Math.sqrt(3)
    return (px, py) => {
      // (Its corner at the right; folded into the one sixth of it from a side's middle to a corner.)
      const [x, y] = isPointy ? [py, px] : [px, py]
      const turn = (Math.atan2(y, x) + 2 * Math.PI) % (Math.PI / 3)
      const r = Math.hypot(x, y)
      const u = Math.cos(turn - Math.PI / 6) * r - a
      const v = Math.abs(Math.sin(turn - Math.PI / 6) * r) - half
      return (u <= 0 ? u : v <= 0 ? u : Math.hypot(u, v)) - round - out
    }
  }
const card: Outline = (x, y) => {
  const u = Math.abs(x) - CARD_W / 2 + CARD_R
  const v = Math.abs(y) - CARD_H / 2 + CARD_R
  return Math.hypot(Math.max(u, 0), Math.max(v, 0)) + Math.min(Math.max(u, v), 0) - CARD_R
}

/** The shapes a minion may have on the table, each as wide as a card: how it is drawn, and how wide and high it is (mm). */
const SHAPES = {
  pointy: { outline: hexagon(33, 7, true), w: 66, h: 72 },
  flat: { outline: hexagon(30, 7, false), w: 66, h: 60 },
}
export const SHAPE = SHAPES.pointy
/** Where its health is, on its rim at the lower right: from its middle (mm). */
const HEALTH_TURN = 0.28 * Math.PI
export const HEALTH_AT: P = (() => {
  const r = along(SHAPE.outline(-4), HEALTH_TURN)
  return [r * Math.cos(HEALTH_TURN), r * Math.sin(HEALTH_TURN)]
})()

/** How far out a shape goes from its middle this way. */
function along(shape: Outline, a: number) {
  let [lo, hi] = [0, 80]
  for (let i = 0; i < 30; i++) {
    const r = (lo + hi) / 2
    if (shape(Math.cos(a) * r, Math.sin(a) * r) < 0) lo = r
    else hi = r
  }
  return lo
}

/** Round it, so many points. */
const ROUND = 180
/** How thick it is, its picture's top; and its rim: out from its edge (mm), and how high over the table's. */
const THICK = 2.4
const RIM: [inset: number, high: number][] = [
  [4.4, THICK - 0.1],
  [3.5, THICK + 1.1],
  [2.6, THICK + 1.5],
  [1.4, THICK + 1.5],
  [0.5, THICK + 1.1],
  [0, THICK + 0.1],
]

/**
 * The shape: each point's place on the hexagon (position) and on a card (cardAt), its faces' normals likewise, about a card's
 * middle, as the deck's are. (What draws it with a material of its own, as the occlusion does, has it as it lies on the table.)
 */
function geometry() {
  const pos: number[] = []
  const tok: number[] = []
  const nor: number[] = []
  const tokNor: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const geo = new THREE.BufferGeometry()
  const add = (a: THREE.Vector3, b: THREE.Vector3, na: THREE.Vector3, nb: THREE.Vector3) => {
    pos.push(a.x, a.y, a.z)
    tok.push(b.x, b.y, b.z)
    nor.push(na.x, na.y, na.z)
    tokNor.push(nb.x, nb.y, nb.z)
    uv.push(a.x / CARD_W + 0.5, 0.5 - a.z / CARD_H)
    return pos.length / 3 - 1
  }
  const ring = (shape: Outline, y: number) =>
    Array.from({ length: ROUND + 1 }, (_, i) => {
      const a = ((i % ROUND) / ROUND) * 2 * Math.PI
      const r = along(shape, a)
      return new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r)
    })
  const up = new THREE.Vector3(0, 1, 0)
  let start = 0
  const group = (material: number) => {
    geo.addGroup(start, idx.length - start, material)
    start = idx.length
  }
  const fan = (c: THREE.Vector3[], t: THREE.Vector3[], n: THREE.Vector3) => {
    const mid = add(new THREE.Vector3(0, c[0].y, 0), new THREE.Vector3(0, t[0].y, 0), n, n)
    const at = c.map((p, i) => add(p, t[i], n, n))
    for (let i = 0; i < ROUND; i++) idx.push(...(n.y > 0 ? [mid, at[i + 1], at[i]] : [mid, at[i], at[i + 1]]))
  }
  const strip = (cards: THREE.Vector3[][], tokens: THREE.Vector3[][], flat: THREE.Vector3 | null) => {
    // Each ring's normals, across it from the one before to the one after: smooth over the rim's round.
    const normals = tokens.map((ring, k) =>
      ring.map((p, i) => {
        const [a, b] = [tokens[Math.max(0, k - 1)][i], tokens[Math.min(tokens.length - 1, k + 1)][i]]
        const out = new THREE.Vector3(p.x, 0, p.z).normalize()
        const across = b.clone().sub(a)
        return out.clone().multiplyScalar(-across.y).add(up.clone().multiplyScalar(across.dot(out))).normalize()
      }),
    )
    const at = tokens.map((ring, k) => ring.map((p, i) => add(cards[k][i], p, flat ?? new THREE.Vector3(cards[k][i].x, 0, cards[k][i].z).normalize(), normals[k][i])))
    for (let k = 0; k + 1 < at.length; k++) for (let i = 0; i < ROUND; i++) idx.push(at[k][i], at[k][i + 1], at[k + 1][i], at[k + 1][i], at[k][i + 1], at[k + 1][i + 1])
  }
  const onCard = ring(card, CARD_T)
  const rims = RIM.map(([inset, high]) => ring(SHAPE.outline(-inset), high))
  const foot = ring(SHAPE.outline(0), 0)
  const cardFoot = ring(card, 0)
  fan(onCard, rims[0], up)
  group(0)
  fan(cardFoot, foot, up.clone().negate())
  group(1)
  strip([onCard, cardFoot], [rims.at(-1)!, foot], null)
  group(2)
  strip(
    rims.map(() => onCard),
    rims,
    up,
  )
  group(3)
  const down = new THREE.Matrix4().makeTranslation(0, -CARD_T / 2, 0)
  geo.setAttribute('cardAt', new THREE.Float32BufferAttribute(pos, 3).applyMatrix4(down))
  geo.setAttribute('position', new THREE.Float32BufferAttribute(tok, 3).applyMatrix4(down))
  geo.setAttribute('cardNormal', new THREE.Float32BufferAttribute(nor, 3))
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(tokNor, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  return geo
}

/** `m` for the shape: each instance `turned` so far from a card (0) to a hexagon (1). */
function turning<M extends THREE.Material>(m: M, also?: (s: THREE.WebGLProgramParametersWithUniforms) => void): M {
  const was = m.onBeforeCompile.bind(m)
  const key = m.customProgramCacheKey()
  m.onBeforeCompile = (shader, gl) => {
    also?.(shader)
    was(shader, gl)
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute vec3 cardAt;\nattribute vec3 cardNormal;\nattribute float turned;\nattribute vec3 ink;\nflat varying float vTurned;\nflat varying vec3 vInk;\nvarying vec2 vOnTable;\nvoid main() {\n\tvTurned = turned;\n\tvInk = ink;')
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n\tobjectNormal = normalize( mix( cardNormal, normal, turned ) );')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n\ttransformed = mix( cardAt, position, turned );\n\tvOnTable = transformed.xz;`)
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'flat varying float vTurned;\nflat varying vec3 vInk;\nvarying vec2 vOnTable;\nvoid main() {')
  }
  m.customProgramCacheKey = () => `${key}-turning`
  return m
}

const vec2 = (x: number, y: number) => `vec2( ${x.toFixed(4)}, ${y.toFixed(4)} )`

/** Its top: the card's face, whose picture alone stays, and grows to all of it. */
function faceOf(layers: THREE.DataArrayTexture) {
  const m = new FaceLayersMaterial(layers)
  const { x, y, unit } = PICTURE_ON_CARD
  // (The picture over all of the hexagon.)
  const whole = Math.max(SHAPE.w / SCENE.w, SHAPE.h / SCENE.h)
  return turning(m, (shader) => {
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute float artLayer;\nflat varying float vArtLayer;\nvoid main() {\n\tvArtLayer = artLayer;')
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'flat varying float vArtLayer;\nvoid main() {').replace(
      '#include <map_fragment>',
      `vec3 onCard = texture( faceLayers, vec3( vOnTable.x / ${CARD_W.toFixed(1)} + 0.5, 0.5 - vOnTable.y / ${CARD_H.toFixed(1)}, vFaceLayer ) ).rgb;
      vec2 at = ( vOnTable - mix( ${vec2(x, y)}, vec2( 0.0 ), vTurned ) ) / ( mix( ${unit.toFixed(4)}, ${whole.toFixed(4)}, vTurned ) * ${vec2(SCENE.w, SCENE.h)} );
      vec3 art = texture( faceLayers, vec3( at.x + 0.5, 0.5 - at.y, vArtLayer ) ).rgb;
      diffuseColor.rgb *= mix( onCard, art, smoothstep( 0.0, 0.55, vTurned ) ) * vFaceShade;`,
    )
  })
}

/** How a minion is drawn now: where (about the lens, and about the lamp), so far turned, its faces, its rim, how much of it has burnt. */
export type Token = { lens: THREE.Matrix4; lamp: THREE.Matrix4; turned: number; face: number; art: number; shade: number; ink: THREE.Color; burnt: number }

const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0)

/** They are never more than this. */
const MOST = 24

export class Tokens {
  readonly mesh: THREE.InstancedMesh
  /** The same again, for the lamp's shadow only. */
  readonly shadow: THREE.InstancedMesh
  private geo: THREE.BufferGeometry
  private n = 0
  /** Not drawn yet: one too small to see is, with the room's first picture, for its shaders to be made by then. */
  private isCold = true
  /** Which is which (an instance's own thing), in the order they were put. */
  private ids: number[] = []

  constructor(layers: THREE.DataArrayTexture, specular: number) {
    this.geo = geometry()
    const each = (name: string, size: number) => this.geo.setAttribute(name, new THREE.InstancedBufferAttribute(new Float32Array(MOST * size), size))
    for (const k of ['turned', 'faceLayer', 'artLayer', 'faceShade', 'burnt']) each(k, 1)
    each('ink', 3)
    const face = faceOf(layers)
    face.clearcoat = 0
    face.specularIntensity = specular
    const metal = () =>
      turning(new THREE.MeshStandardMaterial({ roughness: 0.62, metalness: 0.75 }), (s) => {
        s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n\tdiffuseColor.rgb *= vInk;')
      })
    this.mesh = new THREE.InstancedMesh(this.geo, [face, turning(backMaterial().clone()), metal(), metal()].map(burning), MOST)
    this.mesh.receiveShadow = true
    this.shadow = new THREE.InstancedMesh(this.geo, new THREE.MeshBasicMaterial(), MOST)
    this.shadow.customDepthMaterial = turning(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }))
    // (And an effect's own light's, which shines every way.)
    this.shadow.customDistanceMaterial = turning(new THREE.MeshDistanceMaterial())
    this.shadow.castShadow = true
    this.mesh.onAfterRender = () => (this.isCold = false)
    for (const m of [this.mesh, this.shadow]) {
      m.frustumCulled = false
      m.matrixAutoUpdate = false
      m.count = 0
    }
  }

  clear() {
    this.n = 0
    this.ids = []
  }

  put(id: number, t: Token) {
    if (this.n >= MOST) return
    const i = this.n++
    this.ids.push(id)
    this.mesh.setMatrixAt(i, t.lens)
    this.shadow.setMatrixAt(i, t.lamp)
    const set = (k: string, v: number) => (this.geo.getAttribute(k) as THREE.InstancedBufferAttribute).setX(i, v)
    set('turned', t.turned)
    set('faceLayer', t.face)
    set('artLayer', t.art)
    set('faceShade', t.shade)
    set('burnt', t.burnt)
    ;(this.geo.getAttribute('ink') as THREE.InstancedBufferAttribute).setXYZ(i, t.ink.r, t.ink.g, t.ink.b)
  }

  /** All put: drawn so, about the lens and about the lamp. */
  done(lens: THREE.Matrix4, lamp: THREE.Matrix4) {
    if (!this.n && this.isCold) {
      this.n = 1
      for (const m of [this.mesh, this.shadow]) m.setMatrixAt(0, NOWHERE)
    }
    for (const [m, about] of [[this.mesh, lens], [this.shadow, lamp]] as const) {
      m.count = this.n
      m.visible = this.n > 0
      m.matrix.copy(about)
      m.matrixWorldNeedsUpdate = true
      m.updateMatrixWorld()
      m.instanceMatrix.needsUpdate = true
    }
    if (this.n) for (const k of ['turned', 'faceLayer', 'artLayer', 'faceShade', 'burnt', 'ink']) this.geo.getAttribute(k).needsUpdate = true
  }

  /** Which of them a ray goes through first. */
  under(ray: THREE.Raycaster): number | null {
    if (!this.n) return null
    this.mesh.boundingSphere = null
    const hit = ray.intersectObject(this.mesh, false)[0]
    return hit?.instanceId === undefined ? null : this.ids[hit.instanceId]
  }

  dispose() {
    this.geo.dispose()
    for (const m of [...(this.mesh.material as THREE.Material[]), this.shadow.material as THREE.Material, this.shadow.customDepthMaterial!, this.shadow.customDistanceMaterial!]) m.dispose()
  }
}
