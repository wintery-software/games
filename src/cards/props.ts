// The card room's things in 3D (three.js), at their real sizes in mm: cards, clay chips, the
// dealer's chip tray, the shoe, the discard holder, the table's limit sign, and the blackjack table
// itself with its padded armrest, and the carpet under it. Printed surfaces come from art.ts, and
// what years of play have left on them (scratches, worn leather, the felt's nap) from wear.ts.
//
// Axes: X across the table (the player's right), Y up from the felt, Z towards the player.

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import { MAHOGANY, MAHOGANY_STRIP, lifted, mahoganyTexture } from '@/shared/surfaces'

import { CHIPS, type Chip } from './chips'
import { ARC_R, ARC_Z, CARD_H, CARD_W, CHIP_D, CHIP_T, FELT_X, FELT_Z0, FELT_Z1, SEATS, TABLE_CHORD, canvas, courtReady, courtsLoaded, paintLimitSign, paintBack, paintCarpet, paintChipEdge, paintChipFace, paintChipPrint, paintFace, paintFelt, PREMIUM, type Premium } from './art'
import { JOKERS, RANKS, SUITS, type Card } from './deck'
import { seeded } from '@/shared/random'
import { armrestWear, cardFinish, feltNap, leatherSurface, scuffs } from './wear'

export const CARD_T = 0.32
/** How much a card lying on the felt is cupped: its long edges this much (mm) higher than its middle. */
const CARD_BOW = 0.45

/** The card's texture size (px): about 6 px a mm, plenty for a camera across the table. */
const CARD_PX: [number, number] = [384, 536]

let anisotropy = 8
export function setAnisotropy(a: number) {
  anisotropy = a
}

function texture(c: HTMLCanvasElement, srgb = true) {
  const t = new THREE.CanvasTexture(c)
  if (srgb) t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = anisotropy
  return t
}

// Cards.

/**
 * A card: a grid (for the cupping) for the face (+Y, group 0) and the back (-Y, group 1), and its
 * four thin edges (group 2). Its corners are rounded by the pictures' clear corners (alphaTest).
 * Lying flat, its middle touches y = 0.
 */
export function cardGeometry() {
  const NX = 8
  const NZ = 6
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  const bow = (x: number) => CARD_BOW * ((2 * x) / CARD_W) ** 2
  const groups: [number, number][] = []
  const face = (y0: number, up: boolean) => {
    const base = pos.length / 3
    const start = idx.length
    for (let j = 0; j <= NZ; j++) {
      for (let i = 0; i <= NX; i++) {
        const x = (i / NX - 0.5) * CARD_W
        const z = (j / NZ - 0.5) * CARD_H
        pos.push(x, y0 + bow(x), z)
        uv.push(up ? i / NX : 1 - i / NX, 1 - j / NZ)
      }
    }
    for (let j = 0; j < NZ; j++) {
      for (let i = 0; i < NX; i++) {
        const a = base + j * (NX + 1) + i
        const b = a + NX + 1
        const c = a + 1
        const d = b + 1
        if (up) idx.push(a, b, c, c, b, d)
        else idx.push(a, c, b, c, d, b)
      }
    }
    groups.push([start, idx.length - start])
  }
  face(CARD_T, true)
  face(0, false)
  // Edges: round the border of the grid, a quad from the back's edge up to the face's.
  const start = idx.length
  const ring: [number, number][] = []
  for (let i = 0; i <= NX; i++) ring.push([(i / NX - 0.5) * CARD_W, -CARD_H / 2])
  for (let j = 1; j <= NZ; j++) ring.push([CARD_W / 2, (j / NZ - 0.5) * CARD_H])
  for (let i = NX - 1; i >= 0; i--) ring.push([(i / NX - 0.5) * CARD_W, CARD_H / 2])
  for (let j = NZ - 1; j >= 0; j--) ring.push([-CARD_W / 2, (j / NZ - 0.5) * CARD_H])
  for (let k = 0; k < ring.length - 1; k++) {
    const [x0, z0] = ring[k]
    const [x1, z1] = ring[k + 1]
    const base = pos.length / 3
    pos.push(x0, bow(x0), z0, x1, bow(x1), z1, x0, CARD_T + bow(x0), z0, x1, CARD_T + bow(x1), z1)
    uv.push(0, 0, 1, 0, 0, 1, 1, 1)
    // Going round clockwise seen from above, outward is to the left of the way: (a, c, b), (b, c, d).
    idx.push(base, base + 1, base + 2, base + 1, base + 3, base + 2)
  }
  groups.push([start, idx.length - start])
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  groups.forEach(([s, n], i) => geo.addGroup(s, n, i))
  geo.computeVertexNormals()
  return geo
}

/** The cards' embossed finish (see wear.ts), one for every card: its picture over the card's 0–1. */
let finish: THREE.Texture | undefined
function cardFinishMap() {
  if (!finish) {
    const f = cardFinish()
    finish = f.map
    finish.repeat.set(CARD_W / f.mm, CARD_H / f.mm)
  }
  return finish
}

/**
 * Casino stock: a plastic-coated paper with a low sheen, which catches the lights as a card turns,
 * pressed with a fine dimpled finish (which shows in the sheen, not the print).
 */
function cardMaterial(map: THREE.Texture) {
  return new THREE.MeshPhysicalMaterial(cardStock(map))
}

function cardStock(map: THREE.Texture): THREE.MeshPhysicalMaterialParameters {
  return {
    map,
    alphaTest: 0.5,
    roughness: 0.42,
    specularIntensity: 0.7,
    clearcoat: 0.32,
    clearcoatRoughness: 0.3,
    normalMap: cardFinishMap(),
    normalScale: new THREE.Vector2(0.18, 0.18),
  }
}

const faces = new Map<string, THREE.MeshPhysicalMaterial>()
const keyOf = (c: Card) => `${c.rank}${c.suit}`

export function faceMaterial(card: Card) {
  const k = keyOf(card)
  let m = faces.get(k)
  if (!m) {
    const c = canvas(...CARD_PX, (g) => paintFace(g, card, ...CARD_PX))
    const map = texture(c)
    m = cardMaterial(map)
    faces.set(k, m)
    // A court card's picture comes a moment later: drawn again once it has.
    if (!courtReady(card))
      void courtsLoaded().then(() => {
        paintFace(c.getContext('2d')!, card, ...CARD_PX)
        map.needsUpdate = true
      })
  }
  return m
}

/**
 * The faces `cards`, painted and handed to `gl` ahead of the deal, one while the page is idle at a time,
 * so a deal paints and sends none (a hand of 17 at once held a frame up). The function returned stops it.
 */
export function warmFaces(gl: THREE.WebGLRenderer, cards: Omit<Card, 'id'>[]): () => void {
  let i = 0
  const idle = (f: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 2000 }) : setTimeout(f, 50))
  const next = () => {
    const card = cards[i++]
    if (!card) return
    const map = faceMaterial({ ...card, id: 0 }).map
    if (map) gl.initTexture(map)
    idle(next)
  }
  idle(next)
  return () => {
    i = cards.length
  }
}

let back: THREE.MeshPhysicalMaterial | undefined
export function backMaterial() {
  return (back ??= cardMaterial(texture(canvas(...CARD_PX, (g) => paintBack(g, ...CARD_PX)))))
}

// Every face in one texture: the whole deck in one draw.

/** The faces in the layers of `FaceLayers.texture`, in this order, and the back after them (BACK_LAYER). */
const LAYER_CARDS: Omit<Card, 'id'>[] = [...SUITS.flatMap((suit) => RANKS.map((rank) => ({ rank, suit }))), ...JOKERS]
const BACK_LAYER = LAYER_CARDS.length

/** A face that is no playing card's (a game's own cards): its painter, to fit a canvas of w × h px. */
export type FacePainter = (g: CanvasRenderingContext2D, w: number, h: number) => void

/**
 * Each card's face (and the back) as a layer of one array texture, for a deck drawn as one instanced mesh
 * (see FaceLayersMaterial). A layer is a face's own texture, made as faceMaterial's is (its canvas sent and
 * its mipmaps made by the graphics card), then copied into the layer a level at a time on the graphics card:
 * a card looks just as it does drawn on its own, to the pixel.
 */
export class FaceLayers {
  readonly texture: THREE.DataArrayTexture
  private readonly gl: THREE.WebGLRenderer
  private readonly painted = new Set<number>()
  /** Faces painted before their pictures had come (see the constructor). */
  private readonly early = new Set<number>()
  private disposed = false
  /** A game's own faces, in the layers after the back's (see layerOfExtra). */
  private readonly extra: FacePainter[]

  /** `extraLoaded`: when the game's own faces' pictures have come, those already painted are painted again. */
  constructor(gl: THREE.WebGLRenderer, extra: FacePainter[] = [], extraLoaded?: Promise<unknown>) {
    const [w, h] = CARD_PX
    this.gl = gl
    this.extra = extra
    const t = new THREE.DataArrayTexture(null, w, h, BACK_LAYER + 1 + extra.length)
    // As a canvas's texture (see texture): filtered, with mipmaps, sRGB. Its levels (each half the one
    // before, rounded down, as the graphics card has them) are room for a face texture's, copied in (see
    // paint): none is sent from here, nor made.
    t.magFilter = THREE.LinearFilter
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.generateMipmaps = false
    t.mipmaps = Array.from({ length: Math.floor(Math.log2(Math.max(w, h))) + 1 }, (_, l) => ({ data: new Uint8Array(0), width: Math.max(1, w >> l), height: Math.max(1, h >> l) }))
    t.source.dataReady = false
    t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = anisotropy
    t.needsUpdate = true
    gl.initTexture(t)
    this.texture = t
    // A court card's picture comes a moment later: the faces painted before it had, painted again once it has.
    void courtsLoaded().then(() => {
      for (const i of this.early) this.paint(i)
      this.early.clear()
    })
    void extraLoaded?.then(() => {
      for (const i of [...this.painted]) if (i > BACK_LAYER) this.paint(i)
    })
  }

  /** The layer of a card's face, painted if it is not yet; the back's for a card not known. */
  layerOf(card: Card | null) {
    const i = card && card.rank ? LAYER_CARDS.findIndex((c) => c.rank === card.rank && c.suit === card.suit) : BACK_LAYER
    if (!this.painted.has(i)) this.paint(i)
    return i
  }

  /** The layer of the game's own face `i` (of those the layers were made with), painted if it is not yet. */
  layerOfExtra(i: number) {
    const layer = BACK_LAYER + 1 + i
    if (!this.painted.has(layer)) this.paint(layer)
    return layer
  }

  /** Paints the next face not yet painted; false once all are. */
  paintNext() {
    for (let i = 0; i <= BACK_LAYER + this.extra.length; i++)
      if (!this.painted.has(i)) {
        this.paint(i)
        return true
      }
    return false
  }

  private paint(i: number) {
    if (this.disposed) return
    const [w, h] = CARD_PX
    const c = canvas(w, h, (g) => (i > BACK_LAYER ? this.extra[i - BACK_LAYER - 1](g, w, h) : i === BACK_LAYER ? paintBack(g, w, h) : paintFace(g, { ...LAYER_CARDS[i], id: 0 }, w, h)))
    const face = texture(c)
    this.gl.initTexture(face)
    for (let level = 0; level < this.texture.mipmaps.length; level++) {
      const { width, height } = this.texture.mipmaps[level] as THREE.CompressedTextureMipmap
      const region = new THREE.Box2(new THREE.Vector2(), new THREE.Vector2(width, height))
      this.gl.copyTextureToTexture(face, this.texture, region, new THREE.Vector3(0, 0, i), level, level)
    }
    face.dispose()
    this.painted.add(i)
    if (i < BACK_LAYER && !courtReady({ ...LAYER_CARDS[i], id: 0 })) this.early.add(i)
  }

  dispose() {
    this.disposed = true
    this.texture.dispose()
  }
}

/**
 * The card stock of cardMaterial, its picture taken from a layer of a FaceLayers' texture: the layer and a
 * darkening (1 for none, see setPassed) per instance, in the attributes faceLayer and faceShade. Its clones
 * (a smear's see-through copies) are the same.
 */
export class FaceLayersMaterial extends THREE.MeshPhysicalMaterial {
  faceLayers: THREE.DataArrayTexture | null

  constructor(faceLayers: THREE.DataArrayTexture | null = null) {
    super(cardStock(backMaterial().map!))
    this.faceLayers = faceLayers
  }

  copy(source: FaceLayersMaterial) {
    super.copy(source)
    this.faceLayers = source.faceLayers
    return this
  }

  onBeforeCompile(shader: THREE.WebGLProgramParametersWithUniforms) {
    shader.uniforms.faceLayers = { value: this.faceLayers }
    shader.vertexShader = shader.vertexShader
      .replace('void main() {', 'attribute float faceLayer;\nattribute float faceShade;\nflat varying float vFaceLayer;\nflat varying float vFaceShade;\nvoid main() {\n\tvFaceLayer = faceLayer;\n\tvFaceShade = faceShade;')
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', 'uniform highp sampler2DArray faceLayers;\nflat varying float vFaceLayer;\nflat varying float vFaceShade;\nvoid main() {')
      .replace('#include <map_fragment>', 'diffuseColor *= texture( faceLayers, vec3( vMapUv, vFaceLayer ) );\n\tdiffuseColor.rgb *= vFaceShade;')
  }

  customProgramCacheKey() {
    return 'faceLayers'
  }
}

/** Paints the faces of `layers` not yet painted, one while the page is idle at a time. The function returned stops it. */
export function warmFaceLayers(layers: FaceLayers): () => void {
  let stopped = false
  const idle = (f: () => void) => ('requestIdleCallback' in window ? requestIdleCallback(f, { timeout: 2000 }) : setTimeout(f, 50))
  const next = () => {
    if (!stopped && layers.paintNext()) idle(next)
  }
  idle(next)
  return () => {
    stopped = true
  }
}

let edge: THREE.MeshStandardMaterial | undefined
export function edgeMaterial() {
  return (edge ??= new THREE.MeshStandardMaterial({ color: '#e9e5da', roughness: 0.75 }))
}

// Chips.

/** A chip's rounded rim (mm). */
const CHIP_ROUND = 0.6

/**
 * A chip: its edge turned on a lathe, rounded where it meets the faces (group 0), and its faces, the top
 * and the bottom (group 1: one drawing for both). It stands on y = 0.
 */
export function chipGeometry() {
  const R = CHIP_D / 2
  const r = CHIP_ROUND
  const profile: THREE.Vector2[] = []
  for (let i = 0; i <= 5; i++) {
    const a = -Math.PI / 2 + (i / 5) * (Math.PI / 2)
    profile.push(new THREE.Vector2(R - r + Math.cos(a) * r, r + Math.sin(a) * r))
  }
  for (let i = 0; i <= 5; i++) {
    const a = (i / 5) * (Math.PI / 2)
    profile.push(new THREE.Vector2(R - r + Math.cos(a) * r, CHIP_T - r + Math.sin(a) * r))
  }
  const rim = new THREE.LatheGeometry(profile, 56)
  const cap = (top: boolean) => {
    const c = new THREE.CircleGeometry(R - r, 56)
    c.rotateX(top ? -Math.PI / 2 : Math.PI / 2)
    c.translate(0, top ? CHIP_T : 0, 0)
    const p = c.getAttribute('position')
    const uv = c.getAttribute('uv')
    // The face's picture is the whole chip, rim and all.
    for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 + (top ? p.getX(i) : -p.getX(i)) / CHIP_D, 0.5 - p.getZ(i) / CHIP_D)
    return c
  }
  return inGroups([rim.toNonIndexed()], [cap(true).toNonIndexed(), cap(false).toNonIndexed()])
}

/** Shapes made one, each list of them a group of its own (what a group holds is drawn at once, in one material). */
function inGroups(...groups: THREE.BufferGeometry[][]) {
  const geo = mergeGeometries(groups.flat(), false)!
  let at = 0
  groups.forEach((list, i) => {
    const n = list.reduce((t, g) => t + g.getAttribute('position').count, 0)
    geo.addGroup(at, n, i)
    at += n
  })
  return geo
}

const chipMats = new Map<Chip, THREE.Material[]>()

/** A clay chip's materials, for chipGeometry's groups: clay a little waxy, the inlay smoother. */
function clayMaterials(chip: Chip, isBlank = false) {
  const size = 512
  const face = new THREE.MeshPhysicalMaterial({
    map: texture(canvas(size, size, (g) => paintChipFace(g, chip, size, 'color', isBlank))),
    roughnessMap: texture(canvas(size, size, (g) => paintChipFace(g, chip, size, 'rough')), false),
    // The moulding: the ring of diamonds raised, a groove round it, the inlay set a little down.
    normalMap: normalFromHeight(canvas(size, size, (g) => paintChipFace(g, chip, size, 'height')), 2.2),
    roughness: 1,
    clearcoat: 0.15,
    clearcoatRoughness: 0.45,
    specularIntensity: 0.6,
  })
  const edge = new THREE.MeshPhysicalMaterial({ map: texture(canvas(1024, 32, (g) => paintChipEdge(g, chip, 1024, 32))), roughness: 0.62, clearcoat: 0.15, clearcoatRoughness: 0.45, specularIntensity: 0.6 })
  return [edge, face]
}

// The stones and metals, from a million up (see PREMIUM).

/** How much of a chip's radius its printed value covers: the clay chips' inlay's, on every chip. */
const PRINT = 0.6
/** A stone's flat middle (its table), round the print; its crown of facets, outside it, this high (mm). */
const TABLE_SIDES = 40
const TABLE = ((CHIP_D / 2) * PRINT) / (Math.cos(Math.PI / TABLE_SIDES) * 0.97)
const CROWN = 1.15
const GIRDLE = 96
/** The crown's rings of facets, from the table out (as a share of the way to the girdle). */
const RINGS = [0.16, 0.33, 0.5, 0.66, 0.82]

/**
 * A stone chip: the clay chip's size cut as a gem. Each face a flat table, and round it a crown of small facets
 * in rings, each ring's a little out of step and out of level at random, so no two facets lie at quite the same angle;
 * a faceted girdle between the faces. Every triangle a flat facet (its own normal), for the lights to catch.
 */
function gemGeometry() {
  const R = CHIP_D / 2
  const T = CHIP_T
  const tri: number[] = []
  const face = (top: boolean, p: THREE.Vector3, q: THREE.Vector3, w: THREE.Vector3, side = false) => {
    const f = (v: THREE.Vector3) => (top ? v : new THREE.Vector3(v.x, T - v.y, v.z))
    const A = f(p)
    let B = f(q)
    let C = f(w)
    const n = new THREE.Vector3().subVectors(B, A).cross(new THREE.Vector3().subVectors(C, A))
    const mid = new THREE.Vector3().add(A).add(B).add(C).divideScalar(3)
    // Facing out: a face's facets up (down, underneath), the girdle's away from the middle.
    const out = side ? new THREE.Vector3(mid.x, 0, mid.z) : new THREE.Vector3(0, top ? 1 : -1, 0)
    if (n.dot(out) < 0) [B, C] = [C, B]
    tri.push(A.x, A.y, A.z, B.x, B.y, B.z, C.x, C.y, C.z)
  }
  type P = { a: number; v: THREE.Vector3 }
  const at = (r: number, a: number, y: number): P => ({ a, v: new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r) })
  const yG = T - CROWN
  const ring = (n: number, r: number, y: () => number, rnd: () => number, jitter: number) => {
    const off = rnd() * Math.PI * 2
    const pts: P[] = []
    for (let i = 0; i < n; i++) pts.push(at(r * (1 + (rnd() - 0.5) * 0.06 * jitter), off + ((i + (rnd() - 0.5) * jitter) / n) * Math.PI * 2, y()))
    return pts.sort((p, q) => p.a - q.a)
  }
  // Two rings joined by triangles, walking round both by angle.
  const stitch = (top: boolean, inner: P[], outer: P[]) => {
    const turn = Math.PI * 2
    const norm = (a: number) => (((a - inner[0].a) % turn) + turn) % turn
    const A = inner.map((p) => ({ ...p, t: norm(p.a) })).sort((p, q) => p.t - q.t)
    const B = outer.map((p) => ({ ...p, t: norm(p.a) })).sort((p, q) => p.t - q.t)
    let i = 0
    let j = 0
    while (i < A.length || j < B.length) {
      const a0 = A[i % A.length]
      const a1 = A[(i + 1) % A.length]
      const b0 = B[j % B.length]
      const b1 = B[(j + 1) % B.length]
      const ta = i + 1 < A.length ? a1.t : a1.t + turn
      const tb = j + 1 < B.length ? b1.t : b1.t + turn
      if (j >= B.length || (i < A.length && ta < tb)) {
        face(top, a0.v, a1.v, b0.v)
        i++
      } else {
        face(top, a0.v, b1.v, b0.v)
        j++
      }
    }
  }
  const table = ring(TABLE_SIDES, TABLE, () => T, seeded(5), 0)
  const girdle: P[] = []
  for (let i = 0; i < GIRDLE; i++) girdle.push(at(R, (i / GIRDLE) * Math.PI * 2, yG))
  for (const top of [true, false]) {
    const rnd = seeded(top ? 101 : 202)
    for (let i = 0; i < table.length; i++) face(top, new THREE.Vector3(0, T, 0), table[i].v, table[(i + 1) % table.length].v)
    let prev = table
    for (const u of RINGS) {
      const r = TABLE + (R - TABLE) * u
      const n = Math.round(((Math.PI * 2 * r) / 1.55) * (0.85 + rnd() * 0.3))
      const base = T - CROWN * Math.pow(u, 0.85)
      const next = ring(n, r, () => Math.min(T - 0.03, base + (rnd() - 0.5) * CROWN * 0.5), rnd, 0.8)
      stitch(top, prev, next)
      prev = next
    }
    stitch(top, prev, girdle)
  }
  for (let i = 0; i < GIRDLE; i++) {
    const p0 = girdle[i].v
    const p1 = girdle[(i + 1) % GIRDLE].v
    const q0 = new THREE.Vector3(p0.x, CROWN, p0.z)
    const q1 = new THREE.Vector3(p1.x, CROWN, p1.z)
    face(true, p0, p1, q1, true)
    face(true, p0, q1, q0, true)
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((tri.length / 3) * 2), 2))
  g.computeVertexNormals()
  return g
}

/** The printed value on each face, a hair above it: a disc for the top (+Y) and one for the underside. */
function printDiscs(r: number) {
  const top = new THREE.CircleGeometry(r, 64)
  top.rotateX(-Math.PI / 2)
  top.translate(0, CHIP_T + 0.01, 0)
  const under = new THREE.CircleGeometry(r, 64)
  under.rotateX(Math.PI / 2)
  under.translate(0, -0.01, 0)
  return [top.toNonIndexed(), under.toNonIndexed()]
}

const chipGeos = new Map<string, THREE.BufferGeometry>()

/**
 * A chip of this value's shape, in groups for chipMaterials: clay (its edge, then its faces), a metal (the clay
 * chip's edge and faces, then its two prints) or a stone (cut, then its two prints).
 */
export function chipGeometryFor(chip: Chip) {
  const kind = PREMIUM[chip]?.kind ?? 'clay'
  let g = chipGeos.get(kind)
  if (!g) {
    if (kind === 'clay') g = chipGeometry()
    else if (kind === 'metal') {
      // The clay chip's own groups kept (edge, faces), the prints after them.
      const body = chipGeometry()
      const prints = printDiscs((CHIP_D / 2) * PRINT)
      g = mergeGeometries([body, ...prints], false)!
      const at = body.getAttribute('position').count
      for (const q of body.groups) g.addGroup(q.start, q.count, q.materialIndex)
      g.addGroup(at, g.getAttribute('position').count - at, 2)
    } else g = inGroups([gemGeometry()], printDiscs(TABLE * Math.cos(Math.PI / TABLE_SIDES) * 0.97))
    chipGeos.set(kind, g)
  }
  return g
}

let flakeMap: THREE.Texture | null = null
let turnedMaps: { normal: THREE.DataTexture; rough: THREE.DataTexture } | null = null

/**
 * A metal chip's faces (two maps, in the faces' own picture of the chip): turned on a lathe round the print, in
 * concentric ridges, each tilting the polish in and out from the middle, so the ring mirrors the lights above in
 * rings rather than all of it at once; the middle under the print frosted, as a proof coin's relief is, so the print
 * reads on it; and a few flakes in it all (see flakes). The normals (normal) and the roughness (rough, in its green
 * as three reads it) each made smaller step by step for the picture of a chip farther off: where the ridges are too
 * fine to see, the normals averaged, and the roughness made as much greater as the ridges' slopes scatter the light
 * (the averaged normal's shortening, after Toksvig), so a far chip's ring is satin, not a mirror again.
 */
function turned() {
  if (turnedMaps) return turnedMaps
  const n = 1024
  const R = CHIP_D / 2
  /** Ridges this far apart (mm), and the most each tilts the face (radians). */
  const PITCH = 1.1
  const TILT = 0.38
  /** The ring's polish and the middle's frost (roughness). */
  const POLISH = 0.06
  const FROST = 0.55
  const rnd = seeded(11)
  // Level 0: each texel's normal (x, y, z) and its own GGX alpha (roughness squared).
  let nrm = new Float32Array(n * n * 3)
  let alpha = new Float32Array(n * n)
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) {
      // The face's picture spans the chip (u to +x, v to -z: see chipGeometry): mm from its middle.
      const x = ((i + 0.5) / n - 0.5) * CHIP_D
      const y = ((j + 0.5) / n - 0.5) * CHIP_D
      const r = Math.hypot(x, y)
      const t = r > R || r < R * PRINT ? 0 : TILT * Math.sin(((r - R * PRINT) / PITCH) * Math.PI * 2)
      const k = r > 0 ? Math.sin(t) / r : 0
      const o = j * n + i
      nrm.set([x * k, y * k, Math.cos(t)], o * 3)
      alpha[o] = (r < R * PRINT ? FROST : POLISH) ** 2
    }
  for (let k = 0; k < n * n * 0.004; k++) {
    const tilt = 0.25 + rnd() * 0.45
    const az = rnd() * Math.PI * 2
    nrm.set([Math.sin(tilt) * Math.cos(az), Math.sin(tilt) * Math.sin(az), Math.cos(tilt)], (Math.floor(rnd() * n) * n + Math.floor(rnd() * n)) * 3)
  }
  const normals: { data: Uint8Array; width: number; height: number }[] = []
  const roughs: { data: Uint8Array; width: number; height: number }[] = []
  for (let m = n; ; m >>= 1) {
    const nd = new Uint8Array(m * m * 4)
    const rd = new Uint8Array(m * m * 4)
    for (let o = 0; o < m * m; o++) {
      const [x, y, z] = [nrm[o * 3], nrm[o * 3 + 1], nrm[o * 3 + 2]]
      const len = Math.min(1, Math.hypot(x, y, z)) || 1
      nd.set([Math.round((x / len) * 127.5 + 127.5), Math.round((y / len) * 127.5 + 127.5), Math.round((z / len) * 127.5 + 127.5), 255], o * 4)
      // The normals' spread, from how much shorter their average is: added to the alpha's own.
      const a = Math.min(1, Math.sqrt(alpha[o] ** 2 + (2 * (1 - len)) / len))
      rd.set([255, Math.round(Math.sqrt(a) * 255), 255, 255], o * 4)
    }
    normals.push({ data: nd, width: m, height: m })
    roughs.push({ data: rd, width: m, height: m })
    if (m === 1) break
    // The next level: each 2 × 2 averaged (the normals not made unit again: their shortening is the spread).
    const h = m >> 1
    const nn = new Float32Array(h * h * 3)
    const na = new Float32Array(h * h)
    for (let j = 0; j < h; j++)
      for (let i = 0; i < h; i++) {
        const q = j * h + i
        for (const o of [2 * j * m + 2 * i, 2 * j * m + 2 * i + 1, (2 * j + 1) * m + 2 * i, (2 * j + 1) * m + 2 * i + 1]) {
          for (let c = 0; c < 3; c++) nn[q * 3 + c] += nrm[o * 3 + c] / 4
          na[q] += Math.sqrt(alpha[o]) / 4
        }
        na[q] **= 2
      }
    nrm = nn
    alpha = na
  }
  const map = (levels: typeof normals) => {
    const t = new THREE.DataTexture(levels[0].data, n, n)
    t.mipmaps = levels as unknown as THREE.DataTexture['mipmaps']
    t.minFilter = THREE.LinearMipmapLinearFilter
    t.magFilter = THREE.LinearFilter
    t.generateMipmaps = false
    t.anisotropy = anisotropy
    t.needsUpdate = true
    return t
  }
  return (turnedMaps = { normal: map(normals), rough: map(roughs) })
}

/**
 * A metal's polish: a few tiny flakes in it, each tilted its own way (a normal map), for the lights to catch here
 * and there. Sparse and small, so the metal still reads as a mirror.
 */
function flakes() {
  if (flakeMap) return flakeMap
  const n = 1024
  const data = new Uint8Array(n * n * 4)
  const rnd = seeded(9)
  for (let i = 0; i < n * n; i++) data.set([128, 128, 255, 255], i * 4)
  for (let k = 0; k < n * n * 0.005; k++) {
    const x = Math.floor(rnd() * n)
    const y = Math.floor(rnd() * n)
    const tilt = 0.25 + rnd() * 0.45
    const az = rnd() * Math.PI * 2
    const v = [Math.sin(tilt) * Math.cos(az), Math.sin(tilt) * Math.sin(az), Math.cos(tilt)].map((c) => Math.round((c * 0.5 + 0.5) * 255))
    const s = rnd() < 0.15 ? 2 : 1
    for (let dy = 0; dy < s; dy++) for (let dx = 0; dx < s; dx++) data.set([v[0], v[1], v[2], 255], (((y + dy) % n) * n + ((x + dx) % n)) * 4)
  }
  const t = new THREE.DataTexture(data, n, n)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(1.5, 1.5)
  t.magFilter = THREE.NearestFilter
  t.minFilter = THREE.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.anisotropy = anisotropy
  t.needsUpdate = true
  return (flakeMap = t)
}

function premiumMaterials(chip: Chip, p: Premium): THREE.Material[] {
  const print = new THREE.MeshPhysicalMaterial({
    map: texture(canvas(512, 512, (g) => paintChipPrint(g, chip, 512))),
    transparent: true,
    depthWrite: false,
    roughness: 0.35,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  })
  if (p.kind === 'metal') {
    const edge = new THREE.MeshPhysicalMaterial({ color: p.color, metalness: 1, roughness: p.rough, normalMap: flakes() })
    const face = new THREE.MeshPhysicalMaterial({ color: p.color, metalness: 1, roughness: 1, roughnessMap: turned().rough, normalMap: turned().normal })
    return [edge, face, print]
  }
  // A stone: its colour deep in it, its cut polished to a mirror, each facet throwing back the room's lights in the
  // stone's own colour (as light that went into it and came back out does), not white over it.
  const gem = new THREE.MeshPhysicalMaterial({
    color: p.color,
    metalness: 0,
    roughness: 0.03,
    ior: p.ior,
    specularColor: p.glint,
    specularIntensity: 1,
  })
  return [gem, print]
}

/** A chip's materials, for chipGeometryFor's groups. */
export function chipMaterials(chip: Chip) {
  let m = chipMats.get(chip)
  if (!m) {
    const p = PREMIUM[chip]
    m = p ? premiumMaterials(chip, p) : clayMaterials(chip)
    chipMats.set(chip, m)
  }
  return m
}

const blankMats = new Map<Chip, THREE.Material[]>()

/** As chipMaterials, with nothing printed on the chip (see paintChipFace): told from the others by its colour alone. */
export function blankChipMaterials(chip: Chip) {
  let m = blankMats.get(chip)
  if (!m) {
    const p = PREMIUM[chip]
    m = p ? premiumMaterials(chip, p) : clayMaterials(chip, true)
    // (A stone's or a metal's print is its last material.)
    if (p) m[m.length - 1].visible = false
    blankMats.set(chip, m)
  }
  return m
}

/**
 * What the lamp's shadow map draws instanced things with: not the material three has for everything, which it makes
 * again at each turn from instanced to not, every picture.
 */
const instancedDepth = new THREE.MeshDepthMaterial()

/** Chips of one value, room for `n` of them, none yet; `isBlank`: with nothing printed on them. */
export function chipMeshFor(chip: Chip, n: number, isBlank = false) {
  const m = new THREE.InstancedMesh(chipGeometryFor(chip), isBlank ? blankChipMaterials(chip) : chipMaterials(chip), n)
  m.count = 0
  m.castShadow = m.receiveShadow = true
  m.customDepthMaterial = instancedDepth
  // (They are all over the table, and move: never left out as off the picture.)
  m.frustumCulled = false
  return m
}

/**
 * The still meshes of `group` of one material made one, so that the scene, the shadow map and the occlusion each draw
 * them at once. They must never move or hide on their own.
 */
function fused(group: THREE.Group, material: THREE.Material) {
  const parts = group.children.filter((o): o is THREE.Mesh => (o as THREE.Mesh).isMesh && (o as THREE.Mesh).material === material)
  const [first] = parts
  const geo = mergeGeometries(
    parts.map((m) => {
      m.updateMatrix()
      const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
      return g.applyMatrix4(m.matrix)
    }),
    false,
  )!
  for (const m of parts) {
    m.removeFromParent()
    m.geometry.dispose()
  }
  const all = new THREE.Mesh(geo, material)
  all.castShadow = first.castShadow
  all.receiveShadow = first.receiveShadow
  group.add(all)
}

// The table.

/** Height of the padded armrest above the felt (mm), and how far out it reaches from the felt's arc. */
export const RAIL_TOP = 52
export const RAIL_OUT = 132
/** The chip tray: its middle, size and height (mm). */
export const TRAY = { x: 0, z: TABLE_CHORD + 74, w: 520, d: 140, h: 26 }
/** The tray's ten tubes, left to right, and what is in each. */
export const TRAY_TUBES: Chip[] = [1000, 500, 100, 100, 25, 25, 5, 5, 1, 1]
const TUBE_R = CHIP_D / 2 + 1.2
/** The shoe: where its mouth is, and which way it faces (radians about Y, 0 = towards the player). */
export const SHOE = { x: 590, z: -300, turn: 1.91 }
export const DISCARD = { x: -585, z: -295, turn: 0.35 }

function feltGeometry() {
  const shape = new THREE.Shape()
  const a = Math.acos((TABLE_CHORD - ARC_Z) / ARC_R)
  const N = 96
  for (let i = 0; i <= N; i++) {
    const t = -a + (2 * a * i) / N
    const x = Math.sin(t) * ARC_R
    const z = ARC_Z + Math.cos(t) * ARC_R
    if (i) shape.lineTo(x, -z)
    else shape.moveTo(x, -z)
  }
  shape.closePath()
  const geo = new THREE.ShapeGeometry(shape, 1)
  geo.rotateX(-Math.PI / 2)
  const p = geo.getAttribute('position')
  const uv = geo.getAttribute('uv')
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + FELT_X) / (FELT_X * 2), 1 - (p.getZ(i) - FELT_Z0) / (FELT_Z1 - FELT_Z0))
  return geo
}

/** A normal map from a height picture (white high), `k` as steep. */
function normalFromHeight(src: HTMLCanvasElement, k: number) {
  const N = src.width
  const M = src.height
  const h = src.getContext('2d')!.getImageData(0, 0, N, M).data
  const at = (x: number, y: number) => h[(Math.min(M - 1, Math.max(0, y)) * N + Math.min(N - 1, Math.max(0, x))) * 4] / 255
  return texture(
    canvas(N, M, (g) => {
      const img = g.createImageData(N, M)
      for (let y = 0; y < M; y++) {
        for (let x = 0; x < N; x++) {
          const nx = (at(x - 1, y) - at(x + 1, y)) * k
          const ny = (at(x, y - 1) - at(x, y + 1)) * k
          const l = Math.hypot(nx, ny, 1)
          const i = (y * N + x) * 4
          img.data[i] = ((nx / l) * 0.5 + 0.5) * 255
          img.data[i + 1] = ((-ny / l) * 0.5 + 0.5) * 255
          img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255
          img.data[i + 3] = 255
        }
      }
      g.putImageData(img, 0, 0)
    }),
    false,
  )
}

/** The felt's picture, as fine as the GPU allows up to 2.4 px a mm. */
function feltMap(maxSize: number) {
  const k = Math.min(2.4, maxSize / (FELT_X * 2))
  const w = Math.round(FELT_X * 2 * k)
  const h = Math.round((FELT_Z1 - FELT_Z0) * k)
  return texture(canvas(w, h, (g) => paintFelt(g, w, h)))
}

/**
 * A lathed rail's UVs in the wood's own measure (MAHOGANY_STRIP): round its arc (`phi` radians, measured
 * at radius `r`) and down its profile `pts` (as given to the lathe, outside in).
 */
function woodUV(geo: THREE.BufferGeometry, pts: [number, number][], phi: number, r: number) {
  // (The lathe takes the profile reversed: see buildTable's lathe. Its v is the point's index along it.)
  const prof = pts.slice().reverse()
  const along = [0]
  for (let j = 1; j < prof.length; j++) along.push(along[j - 1] + Math.hypot(prof[j][0] - prof[j - 1][0], prof[j][1] - prof[j - 1][1]))
  const uv = geo.getAttribute('uv')
  for (let i = 0; i < uv.count; i++) {
    const j = Math.round(uv.getY(i) * (prof.length - 1))
    uv.setXY(i, (uv.getX(i) * phi * r) / MAHOGANY_STRIP.length, along[j] / MAHOGANY_STRIP.width)
  }
  uv.needsUpdate = true
}

/**
 * The table: printed felt, the padded black armrest round the players' arc over a mahogany
 * trim, and the dealer's straight wooden edge. Underneath, the apron, out of sight.
 */
export function buildTable(maxTexture: number) {
  const group = new THREE.Group()
  const nap = feltNap(23)
  nap.map.repeat.set((FELT_X * 2) / nap.mm, (FELT_Z1 - FELT_Z0) / nap.mm)
  const felt = new THREE.Mesh(
    feltGeometry(),
    new THREE.MeshPhysicalMaterial({
      map: feltMap(maxTexture),
      normalMap: nap.map,
      normalScale: new THREE.Vector2(0.45, 0.45),
      roughness: 0.94,
      sheen: 0.6,
      sheenRoughness: 0.65,
      sheenColor: new THREE.Color('#2f7d5a'),
      specularIntensity: 0.2,
    }),
  )
  felt.receiveShadow = true
  group.add(felt)

  // The armrest: a padded roll, turned round the arc's centre over the angles the arc spans. Its
  // profile (r out from the felt's edge, y up): tucked into the felt at the inside, rising in a full
  // roll (two panels and a top, welted where they meet) and falling to the wood at the outside.
  const a = Math.acos((TABLE_CHORD - ARC_Z) / ARC_R)
  const R = ARC_R
  const roll: [number, number][] = []
  roll.push([-6, -2], [-3, 4])
  // The roll: a superellipse, fuller than a circle, from its inner side over the top to its outer.
  const cx = 62
  const cy = 12
  const rx = 64
  const ry = RAIL_TOP - cy
  for (let k = 0; k <= 48; k++) {
    const t = Math.PI - (k / 48) * Math.PI
    const c = Math.cos(t)
    const s = Math.sin(t)
    roll.push([cx + rx * Math.sign(c) * Math.abs(c) ** 0.8, cy + ry * Math.abs(s) ** 0.8])
  }
  roll.push([cx + rx + 2, 0], [cx + rx, -10], [cx + rx - 6, -14])
  // Evenly along its length, so the leather's picture (v down the profile) is not stretched anywhere.
  const lens = [0]
  for (let k = 1; k < roll.length; k++) lens.push(lens[k - 1] + Math.hypot(roll[k][0] - roll[k - 1][0], roll[k][1] - roll[k - 1][1]))
  const total = lens[lens.length - 1]
  const pad: [number, number][] = []
  for (let k = 0, seg = 0; k <= 120; k++) {
    const want = (k / 120) * total
    while (seg < roll.length - 2 && lens[seg + 1] < want) seg++
    const f = (want - lens[seg]) / (lens[seg + 1] - lens[seg] || 1)
    pad.push([R + roll[seg][0] + (roll[seg + 1][0] - roll[seg][0]) * f, roll[seg][1] + (roll[seg + 1][1] - roll[seg][1]) * f])
  }
  // Where along the profile the welts are: a third of the way round the roll from each side.
  const at = (t: number) => {
    const p = [cx + rx * Math.sign(Math.cos(t)) * Math.abs(Math.cos(t)) ** 0.8, cy + ry * Math.abs(Math.sin(t)) ** 0.8]
    let best = 0
    pad.forEach(([r, y], k) => {
      if (Math.hypot(r - R - p[0], y - p[1]) < Math.hypot(pad[best][0] - R - p[0], pad[best][1] - p[1])) best = k
    })
    // From the outer edge, as the lathe has it.
    return 1 - best / 120
  }
  // (A lathe faces out to the right of the way its profile runs: from the outside in, so these face
  // up and out. The picture's v runs the same way, from the outer edge.)
  const lathe = (pts: [number, number][], mat: THREE.Material, seg = 240) => {
    const geo = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)).reverse(), seg, -a, a * 2)
    const m = new THREE.Mesh(geo, mat)
    m.position.z = ARC_Z
    m.castShadow = true
    m.receiveShadow = true
    group.add(m)
    return m
  }
  const tile = 40
  const surface = leatherSurface(17, total, tile, [at((Math.PI * 2) / 3), at(Math.PI / 3)])
  surface.repeat.set(Math.round((2 * a * (R + cx)) / tile), 1)
  const worn = armrestWear(31, -a, a, SEATS, at(Math.PI / 2), 0.5)
  const leather = new THREE.MeshPhysicalMaterial({
    color: '#1b1815',
    map: worn.color,
    roughness: 1,
    roughnessMap: worn.rough,
    normalMap: surface,
    normalScale: new THREE.Vector2(0.6, 0.6),
    clearcoat: 0.25,
    clearcoatRoughness: 0.45,
    specularIntensity: 0.6,
  })
  lathe(pad, leather)
  // The pool table's lacquered mahogany (src/shared/surfaces.ts), its UVs in the wood's own measure;
  // the lacquer scuffed where dealers' and players' hands go.
  const lacquer = scuffs(41, 0.1, 220)
  lacquer.repeat.set(MAHOGANY_STRIP.length / 220, MAHOGANY_STRIP.width / 220)
  const woodMat = new THREE.MeshPhysicalMaterial({
    color: lifted(MAHOGANY),
    map: mahoganyTexture(2),
    roughness: 0.55,
    specularIntensity: 0.4,
    clearcoat: 1,
    clearcoatRoughness: 1,
    clearcoatRoughnessMap: lacquer,
  })
  const rim = cx + rx - 6
  const trim: [number, number][] = [[R + rim, -14], [R + rim + 10, -15], [R + rim + 17, -22], [R + rim + 19, -34], [R + rim + 17, -50], [R + rim + 10, -58], [R + rim, -61], [R + 40, -62]]
  woodUV(lathe(trim, woodMat).geometry, trim, a * 2, R + rim + 10)

  // The dealer's side: a straight wooden edge along the chord, its corners rounded.
  {
    const s = new THREE.Shape()
    const x0 = -(R + rim + 19)
    const x1 = R + rim + 19
    const z0 = TABLE_CHORD - 110
    const z1 = TABLE_CHORD + 4
    const r = 40
    s.moveTo(x0 + r, -z0)
    s.lineTo(x1 - r, -z0)
    s.quadraticCurveTo(x1, -z0, x1, -z0 - r)
    s.lineTo(x1, -z1)
    s.lineTo(x0, -z1)
    s.lineTo(x0, -z0 - r)
    s.quadraticCurveTo(x0, -z0, x0 + r, -z0)
    // Its top a little proud of the felt, every edge rounded over.
    const geo = new THREE.ExtrudeGeometry(s, { depth: 46, bevelEnabled: true, bevelThickness: 12, bevelSize: 10, bevelSegments: 8, curveSegments: 16 })
    geo.rotateX(-Math.PI / 2)
    geo.translate(0, -50, 0)
    const p = geo.getAttribute('position')
    const uv = geo.getAttribute('uv')
    // The grain along it; across the top, and down the sides.
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / MAHOGANY_STRIP.length, (p.getZ(i) + p.getY(i)) / MAHOGANY_STRIP.width)
    const edge = new THREE.Mesh(geo, woodMat)
    edge.receiveShadow = true
    edge.castShadow = true
    group.add(edge)
  }
  fused(group, woodMat)
  return group
}

/** How deep a tube is cut into the tray's top (mm), and the air between chips racked in it. */
const TUBE_SINK = 4
const TUBE_GAP = 0.12
/** Chips one tube holds, end to end. */
export const TUBE_HOLDS = Math.floor((TRAY.d - 12) / (CHIP_T + TUBE_GAP))

/**
 * Where chip k of tube i lies (world mm), counted from the back of the tube (the dealer's side):
 * the middle of its back face, the chip on its edge in the tube's floor, its face towards the player.
 */
export function tubeSlot(i: number, k: number) {
  const pitch = TRAY.w / TRAY_TUBES.length
  return {
    x: TRAY.x - TRAY.w / 2 + pitch * (i + 0.5),
    y: TRAY.h + TUBE_SINK - (TUBE_R - CHIP_D / 2),
    z: TRAY.z - TRAY.d / 2 + 6 + k * (CHIP_T + TUBE_GAP),
  }
}

/** The dealer's chip tray: a smoked acrylic block with ten tubes running towards the player (the chips in it are the room's). */
export function buildTray() {
  const { w, d, h } = TRAY
  const group = new THREE.Group()
  // The cross-section, across X, extruded along Z.
  const s = new THREE.Shape()
  s.moveTo(-w / 2, 0)
  s.lineTo(w / 2, 0)
  s.lineTo(w / 2, h)
  const pitch = w / TRAY_TUBES.length
  const sink = TUBE_SINK
  for (let i = TRAY_TUBES.length - 1; i >= 0; i--) {
    const cx = -w / 2 + pitch * (i + 0.5)
    const dy = sink
    const dx = Math.sqrt(TUBE_R * TUBE_R - dy * dy)
    s.lineTo(cx + dx, h)
    const a0 = Math.atan2(-dy, dx)
    const a1 = Math.atan2(-dy, -dx) + Math.PI * 2
    // Down round the tube's floor, from its right lip to its left.
    for (let k = 1; k <= 16; k++) {
      const t = a0 - (k / 16) * (a0 + Math.PI * 2 - a1)
      s.lineTo(cx + Math.cos(t) * TUBE_R, h + sink + Math.sin(t) * TUBE_R)
    }
  }
  s.lineTo(-w / 2, h)
  s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 2, bevelSize: 1.5, bevelSegments: 2, curveSegments: 8 })
  geo.translate(0, 0, -d / 2)
  // (The extrusion's picture coordinates are mm.)
  const worn = scuffs(52, 0.08)
  worn.repeat.set(1 / 160, 1 / 160)
  const acrylic = new THREE.MeshPhysicalMaterial({ color: '#0d0d0f', roughness: 1, roughnessMap: worn, clearcoat: 1, clearcoatRoughness: 0.6, clearcoatRoughnessMap: worn, specularIntensity: 1 })
  const tray = new THREE.Mesh(geo, acrylic)
  tray.receiveShadow = true
  tray.castShadow = true
  group.add(tray)

  group.position.set(TRAY.x, 0, TRAY.z)
  return group
}

/** The shoe's lean: the cards in it, and its front plate, slope back this far from flat (radians). */
const SHOE_LEAN = 0.62
/** The shoe's size (mm): its length from the mouth back, its width, its height, and its acrylic's thickness. */
const SHOE_L = 360
const SHOE_W = 120
const SHOE_H = 106
const SHOE_T = 7
/** The floor's top: the cards stand on it. */
const SHOE_FLOOR = 9.5
/** The front card's foot, on the floor (mm from the mouth). */
const SHOE_FOOT = 30
/** The front plate's lower edge: the card is drawn out under it, through the mouth. */
const SHOE_SLOT = 17
/** The cards in a full shoe, and how many lie behind the cut card (a quarter: see blackjack/game.ts). */
export const SHOE_CARDS = 312
const SHOE_CUT = 78
/** The brass plate on the floor's lip (mm): its thickness, and its front and back edges from the mouth. */
const LIP_T = 1.6
const LIP: [number, number] = [1, 23]
/** The front plate's inner face, on the front card: how far along its slope its lower edge is from the floor, and that edge's place (mm from the mouth). */
const PLATE_T0 = (SHOE_SLOT - SHOE_FLOOR - 0.6 * Math.cos(SHOE_LEAN)) / Math.sin(SHOE_LEAN)
const PLATE_Z = SHOE_FOOT - 0.6 * Math.sin(SHOE_LEAN) + PLATE_T0 * Math.cos(SHOE_LEAN)
/**
 * Where a card is drawn out of the shoe, in the shoe's own space (y up, z back from the mouth): the cards'
 * lean, the front card's foot, the floor, the brass lip the card slides over (its top, front and back),
 * and the front plate's lower edge, which the card passes under.
 */
export const SHOE_DRAW = {
  lean: SHOE_LEAN,
  foot: SHOE_FOOT,
  floor: SHOE_FLOOR,
  lip: { top: SHOE_FLOOR + LIP_T, front: LIP[0], back: LIP[1] },
  edge: { y: SHOE_SLOT, z: PLATE_Z },
}

/**
 * Smoked acrylic, as a shoe is made of: clear, darkened through its thickness, its surface glossy with
 * the fine scratches of use.
 */
function smokedAcrylic(seed: number) {
  const worn = scuffs(seed, 0.05, 140)
  return new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    transmission: 1,
    thickness: SHOE_T,
    ior: 1.49,
    attenuationColor: '#202024',
    attenuationDistance: 5,
    roughness: 1,
    roughnessMap: worn,
    specularIntensity: 1,
  })
}

/** Clear acrylic, as a discard holder is made of. */
function clearAcrylic(seed: number) {
  const worn = scuffs(seed, 0.04, 120)
  return new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    transmission: 1,
    thickness: 6,
    ior: 1.49,
    attenuationColor: '#d8e6e8',
    attenuationDistance: 120,
    roughness: 1,
    roughnessMap: worn,
    specularIntensity: 1,
  })
}

/** A plate cut from `shape` (mm, x across and y up), `depth` thick, its edges rounded as acrylic's are polished. */
function plate(shape: THREE.Shape, depth: number, round = 1.6) {
  const geo = new THREE.ExtrudeGeometry(shape, { depth: depth - 2 * round, bevelEnabled: true, bevelThickness: round, bevelSize: round, bevelSegments: 3, curveSegments: 12 })
  geo.translate(0, 0, round)
  return geo
}

/** A rectangle's outline, corners rounded by r. */
function roundRect<T extends THREE.Path>(s: T, x0: number, y0: number, x1: number, y1: number, r: number) {
  s.moveTo(x0 + r, y0)
  s.lineTo(x1 - r, y0)
  s.quadraticCurveTo(x1, y0, x1, y0 + r)
  s.lineTo(x1, y1 - r)
  s.quadraticCurveTo(x1, y1, x1 - r, y1)
  s.lineTo(x0 + r, y1)
  s.quadraticCurveTo(x0, y1, x0, y1 - r)
  s.lineTo(x0, y0 + r)
  s.quadraticCurveTo(x0, y0, x0 + r, y0)
  return s
}

/** Card edges seen from the side of a stack: fine lines of paper, across the picture (`across`) or down it. */
function stackSideMap(across = true) {
  const rnd = seeded(12)
  const t = texture(
    canvas(across ? 16 : 256, across ? 256 : 16, (g) => {
      for (let i = 0; i < 256; i++) {
        const v = 205 + rnd() * 40
        g.fillStyle = `rgb(${v},${v - 3},${v - 10})`
        if (across) g.fillRect(0, i, 16, 1)
        else g.fillRect(i, 0, 1, 16)
      }
    }),
  )
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/**
 * Cards standing in the shoe, `d` mm of them along the floor: a box sheared so that each card leans back at
 * SHOE_LEAN, its foot on the floor. Its faces: the long edges (±x), the ends (±y), the front card's back (-z)
 * and the last card (+z).
 */
function leaningStack(w: number, len: number, d: number) {
  const geo = new THREE.BoxGeometry(1, 1, 1)
  const p = geo.getAttribute('position')
  const c = Math.cos(SHOE_LEAN)
  const n = Math.sin(SHOE_LEAN)
  for (let i = 0; i < p.count; i++) {
    const s = (p.getY(i) + 0.5) * len
    const h = (p.getZ(i) + 0.5) * d
    p.setXYZ(i, p.getX(i) * w, s * n, s * c + h)
  }
  geo.computeVertexNormals()
  return geo
}

/**
 * The shoe, after a casino's six-deck dealing shoe: a box of smoked acrylic, its front plate sloping back
 * at the cards' lean, with a window onto the next card's back and a thumb notch over the mouth, where the
 * dealer draws the card out under it. The cards stand in it leaning back, a yellow cut card among them, a
 * weighted follower with a chrome knob behind them pressing them to the front. Its local -Z is its front,
 * its mouth at the origin. Returns it, and `setLeft`, for the cards left in it.
 */
export function buildShoe() {
  const group = new THREE.Group()
  const acrylic = smokedAcrylic(53)
  const c = Math.cos(SHOE_LEAN)
  const n = Math.sin(SHOE_LEAN)
  const inner = SHOE_W / 2 - SHOE_T
  const add = (geo: THREE.BufferGeometry, m: THREE.Material) => {
    const mesh = new THREE.Mesh(geo, m)
    mesh.castShadow = true
    mesh.receiveShadow = true
    group.add(mesh)
    return mesh
  }

  // The front plate: its inner face on the front card, from just above the mouth up to the top.
  const zIn = PLATE_Z
  const len = (SHOE_H - SHOE_SLOT - SHOE_T * c) / n
  const front = new THREE.Shape()
  const notch = 17
  front.moveTo(-inner, 0)
  front.lineTo(-notch, 0)
  front.absarc(0, 0, notch, Math.PI, 0, true)
  front.lineTo(inner, 0)
  front.lineTo(inner, len)
  front.lineTo(-inner, len)
  front.closePath()
  front.holes.push(roundRect(new THREE.Path(), -27, 26, 27, 78, 9))
  const frontGeo = plate(front, SHOE_T)
  frontGeo.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, n, c), new THREE.Vector3(0, c, -n)).setPosition(0, SHOE_SLOT, zIn))
  add(frontGeo, acrylic)

  // The sides: the front plate's slope at the front, the top level behind it.
  const zOut = zIn - SHOE_T * n
  const yOut = SHOE_SLOT + SHOE_T * c
  const zTop = zOut + ((SHOE_H - yOut) / n) * c
  const side = new THREE.Shape()
  side.moveTo(0, 0)
  side.lineTo(SHOE_L, 0)
  side.lineTo(SHOE_L, SHOE_H)
  side.lineTo(zTop, SHOE_H)
  side.lineTo(zOut, yOut)
  side.lineTo(4, SHOE_FLOOR + 2)
  side.lineTo(0, SHOE_FLOOR)
  side.closePath()
  for (const x of [-inner, SHOE_W / 2]) {
    const g = plate(side, SHOE_T, 2.2)
    // The shape's (along, up) to the shoe's (z, y); its thickness across, towards -x.
    g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(x, 0, 0))
    add(g, acrylic)
  }

  // The floor, its front a lip the drawn card slides off; a bridge across the top behind the front plate;
  // the back. Behind the bridge the shoe is open, where it is filled, and the follower's knob stands up.
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, r = 1.2) => {
    const s = roundRect(new THREE.Shape(), -w / 2, -h / 2, w / 2, h / 2, Math.min(r * 2, h / 2 - 0.1))
    const g = plate(s, d, r)
    g.translate(x, y, z - d / 2)
    return add(g, acrylic)
  }
  box(2 * inner + 2, SHOE_FLOOR, SHOE_L, 0, SHOE_FLOOR / 2, SHOE_L / 2)
  const topEnd = zTop + 30
  box(2 * inner + 2, SHOE_T, topEnd - zTop + 6, 0, SHOE_H - SHOE_T / 2, (zTop - 6 + topEnd) / 2)
  box(2 * inner + 2, SHOE_H - SHOE_FLOOR - 30, SHOE_T, 0, SHOE_FLOOR + (SHOE_H - SHOE_FLOOR - 30) / 2, SHOE_L - SHOE_T / 2)

  // A brass plate on the lip, worn by the cards drawn over it.
  const brass = new THREE.MeshPhysicalMaterial({ color: '#b8913f', metalness: 1, roughness: 0.3, roughnessMap: scuffs(56, 0.28, 120) })
  const lip = roundRect(new THREE.Shape(), -inner + 4, -(LIP[1] - LIP[0]) / 2, inner - 4, (LIP[1] - LIP[0]) / 2, 4)
  const lipGeo = plate(lip, LIP_T, 0.5)
  lipGeo.rotateX(-Math.PI / 2)
  lipGeo.translate(0, SHOE_FLOOR, (LIP[0] + LIP[1]) / 2)
  add(lipGeo, brass)

  // The cards, the cut card among them, and the follower behind.
  const sidesA = stackSideMap(false)
  const sidesB = stackSideMap(true)
  const edgeA = new THREE.MeshStandardMaterial({ map: sidesA, roughness: 0.8 })
  const edgeB = new THREE.MeshStandardMaterial({ map: sidesB, roughness: 0.8 })
  const cards = new THREE.Mesh(new THREE.BufferGeometry(), [edgeA, edgeA, edgeB, edgeB, edgeA, backMaterial()])
  cards.castShadow = true
  cards.receiveShadow = true
  cards.position.set(0, SHOE_FLOOR, SHOE_FOOT)
  group.add(cards)
  const yellow = new THREE.MeshPhysicalMaterial({ color: '#e7c11c', roughness: 0.35, clearcoat: 0.6 })
  const cut = new THREE.Mesh(leaningStack(CARD_W + 2, CARD_H + 7, 0.6), yellow)
  cut.castShadow = true
  group.add(cut)

  const black = new THREE.MeshPhysicalMaterial({ color: '#0c0c0e', roughness: 0.38, clearcoat: 0.5, clearcoatRoughness: 0.3 })
  const chrome = new THREE.MeshPhysicalMaterial({ color: '#d9dde2', metalness: 1, roughness: 0.12 })
  const follower = new THREE.Group()
  const rise = 72
  const run = rise / Math.tan(SHOE_LEAN)
  const wedge = new THREE.Shape()
  wedge.moveTo(0, 0)
  wedge.lineTo(run + 28, 0)
  wedge.lineTo(run + 28, rise)
  wedge.lineTo(run, rise)
  wedge.closePath()
  const wedgeGeo = plate(wedge, 2 * inner - 6, 2.5)
  wedgeGeo.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0)).setPosition(inner - 3, 0, 0))
  const body = new THREE.Mesh(wedgeGeo, black)
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(7, 9, 34, 32), chrome)
  stem.position.set(0, rise + 17, run + 12)
  const knob = new THREE.Mesh(new THREE.SphereGeometry(14, 32, 16), chrome)
  knob.scale.y = 0.75
  knob.position.set(0, rise + 38, run + 12)
  for (const m of [body, stem, knob]) {
    m.castShadow = true
    m.receiveShadow = true
    follower.add(m)
  }
  fused(follower, chrome)
  follower.position.y = SHOE_FLOOR
  group.add(follower)
  fused(group, acrylic)

  let shown = -1
  const setLeft = (left: number) => {
    const k = Math.max(0, Math.min(SHOE_CARDS, Math.round(left)))
    if (k === shown) return
    shown = k
    const d = Math.max(0.01, (k * CARD_T) / n)
    cards.geometry.dispose()
    cards.geometry = leaningStack(CARD_W, CARD_H, d)
    cards.visible = k > 0
    sidesA.repeat.set(d / 20, 1)
    sidesB.repeat.set(1, d / 20)
    cut.visible = k > SHOE_CUT
    cut.position.set(0, SHOE_FLOOR, SHOE_FOOT + ((k - SHOE_CUT) * CARD_T) / n)
    follower.position.z = SHOE_FOOT + d + 0.5
  }
  setLeft(SHOE_CARDS)

  group.position.set(SHOE.x, 0, SHOE.z)
  group.rotation.y = SHOE.turn
  return { group, setLeft }
}

/** The discard holder's base, under the cards (mm). */
export const DISCARD_FLOOR = 12
/** Its walls' height over the base, and their top over the felt: a card going in is carried over them (mm). */
const DISCARD_H = 150
export const DISCARD_RIM = DISCARD_FLOOR + DISCARD_H

/**
 * The discard holder, after a casino's: a tall box of clear acrylic on a thick base, the used cards lying
 * in it face down, a slot down its front for the dealer's fingers. Returns it, and the stack of cards in
 * it, whose height `setDiscards` sets.
 */
export function buildDiscard() {
  const group = new THREE.Group()
  const clear = clearAcrylic(54)
  const T = 6
  const W = CARD_W + 8
  const D = CARD_H + 8
  const H = DISCARD_H
  const add = (geo: THREE.BufferGeometry) => {
    const m = new THREE.Mesh(geo, clear)
    m.receiveShadow = true
    group.add(m)
  }
  // The base, a little wider than the walls.
  const base = plate(roundRect(new THREE.Shape(), -(W / 2 + T + 6), -(D / 2 + T + 6), W / 2 + T + 6, D / 2 + T + 6, 8), DISCARD_FLOOR, 2.5)
  base.rotateX(-Math.PI / 2)
  add(base)
  // The walls: the back (towards the players) and sides whole, the front (the dealer's side) with its slot.
  const wall = (shape: THREE.Shape, w: number, at: (g: THREE.BufferGeometry) => void) => {
    const g = plate(shape, T, 1.4)
    at(g)
    add(g)
    return w
  }
  const rect = (w: number) => roundRect(new THREE.Shape(), -w / 2, 0, w / 2, H, 2)
  wall(rect(W + 2 * T), W, (g) => g.translate(0, DISCARD_FLOOR, D / 2))
  for (const sx of [-1, 1]) {
    wall(rect(D), D, (g) => {
      g.rotateY(Math.PI / 2)
      g.translate(sx > 0 ? W / 2 : -W / 2 - T, DISCARD_FLOOR, 0)
    })
  }
  const slot = 16
  const front = new THREE.Shape()
  front.moveTo(-W / 2 - T, 0)
  front.lineTo(W / 2 + T, 0)
  front.lineTo(W / 2 + T, H)
  front.lineTo(slot, H)
  front.lineTo(slot, 38)
  front.absarc(0, 38, slot, 0, Math.PI, true)
  front.lineTo(-slot, H)
  front.lineTo(-W / 2 - T, H)
  front.closePath()
  wall(front, W, (g) => g.translate(0, DISCARD_FLOOR, -D / 2 - T))
  fused(group, clear)

  const sides = stackSideMap()
  const stackMat = new THREE.MeshStandardMaterial({ map: sides, roughness: 0.8 })
  const stack = new THREE.Mesh(new THREE.BoxGeometry(CARD_W, 1, CARD_H), [stackMat, stackMat, backMaterial(), stackMat, stackMat, stackMat])
  stack.castShadow = true
  stack.receiveShadow = true
  group.add(stack)
  group.position.set(DISCARD.x, 0, DISCARD.z)
  group.rotation.y = DISCARD.turn
  const setDiscards = (n: number) => {
    const h = Math.max(0.01, n * CARD_T)
    stack.visible = n > 0
    stack.scale.y = h
    stack.position.y = DISCARD_FLOOR + h / 2 + 0.3
    sides.repeat.set(1, h / 20)
  }
  setDiscards(0)
  // Where the next discard lands, in the room.
  const top = (n: number) => new THREE.Vector3(DISCARD.x, DISCARD_FLOOR + n * CARD_T + 0.3, DISCARD.z)
  return { group, setDiscards, top }
}

/** Where the table's limit sign stands, on the dealer's side, left of the tray, facing the players. */
export const SIGN = { x: -370, z: TABLE_CHORD + 62, turn: 0.12 }

/** The table's limits, printed on a card in a clear acrylic stand. */
export function buildLimitSign() {
  const group = new THREE.Group()
  const W = 100
  const H = 76
  const lean = 0.26
  const print = new THREE.CanvasTexture(canvas(500, 380, (g) => paintLimitSign(g, 500, 380)))
  print.colorSpace = THREE.SRGBColorSpace
  print.anisotropy = anisotropy
  const card = new THREE.Mesh(new THREE.PlaneGeometry(W - 8, H - 8), new THREE.MeshPhysicalMaterial({ map: print, roughness: 0.55, clearcoat: 0.6, clearcoatRoughness: 0.2 }))
  const worn = scuffs(55, 0.05, 80)
  const clear = new THREE.MeshPhysicalMaterial({ color: '#c4ccd4', roughness: 1, roughnessMap: worn, transparent: true, opacity: 0.22, clearcoat: 1, clearcoatRoughness: 0.5, clearcoatRoughnessMap: worn, depthWrite: false })
  // The stand: a sheet bent into an L, leaning back, the card inside its front.
  const front = new THREE.Mesh(new THREE.BoxGeometry(W, H, 3), clear)
  const foot = new THREE.Mesh(new THREE.BoxGeometry(W, 3, 46), clear)
  const face = new THREE.Group()
  front.position.y = H / 2
  card.position.set(0, H / 2, -1.7)
  card.rotation.y = 0
  face.add(front, card)
  face.rotation.x = -lean
  face.position.z = -20
  foot.position.set(0, 1.5, 0)
  card.castShadow = true
  group.add(face, foot)
  group.position.set(SIGN.x, 0, SIGN.z)
  group.rotation.y = SIGN.turn
  return group
}

/** The carpet under it all, the floor 760 mm below the felt. */
export function buildFloor() {
  const t = texture(canvas(512, 512, (g) => paintCarpet(g, 512)))
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  // A tile every 450 mm.
  t.repeat.set(6000 / 450, 6000 / 450)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ map: t, color: '#5c5c5c', roughness: 1 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -760
  floor.receiveShadow = true
  return floor
}

/** Every chip value's materials made at once (so none is made mid-game). */
export function warmChips() {
  for (const c of CHIPS) chipMaterials(c)
}
