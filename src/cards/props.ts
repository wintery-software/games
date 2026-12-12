// The card room's things in 3D (three.js), at their real sizes in mm: cards, clay chips, the
// dealer's chip tray, the shoe, the discard holder, the table's limit sign, and the blackjack table
// itself with its padded armrest, and the carpet under it. Printed surfaces come from art.ts, and
// what years of play have left on them (scratches, worn leather, the felt's nap) from wear.ts.
//
// Axes: X across the table (the player's right), Y up from the felt, Z towards the player.

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import { MAHOGANY, MAHOGANY_STRIP, lifted, mahoganyTexture } from '@/game/surfaces'

import { CHIPS, type Chip } from './blackjack'
import { ARC_R, ARC_Z, CARD_H, CARD_W, CHIP_D, CHIP_T, FELT_X, FELT_Z0, FELT_Z1, SEATS, TABLE_CHORD, canvas, paintLimitSign, paintBack, paintCarpet, paintChipEdge, paintChipFace, paintFace, paintFelt } from './art'
import { seeded, type Card } from './deck'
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
  return new THREE.MeshPhysicalMaterial({
    map,
    alphaTest: 0.5,
    roughness: 0.42,
    specularIntensity: 0.7,
    clearcoat: 0.32,
    clearcoatRoughness: 0.3,
    normalMap: cardFinishMap(),
    normalScale: new THREE.Vector2(0.18, 0.18),
  })
}

const faces = new Map<string, THREE.MeshPhysicalMaterial>()
const keyOf = (c: Card) => `${c.rank}${c.suit}`

export function faceMaterial(card: Card) {
  const k = keyOf(card)
  let m = faces.get(k)
  if (!m) {
    m = cardMaterial(texture(canvas(...CARD_PX, (g) => paintFace(g, card, ...CARD_PX))))
    faces.set(k, m)
  }
  return m
}

let back: THREE.MeshPhysicalMaterial | undefined
export function backMaterial() {
  return (back ??= cardMaterial(texture(canvas(...CARD_PX, (g) => paintBack(g, ...CARD_PX)))))
}

let edge: THREE.MeshStandardMaterial | undefined
export function edgeMaterial() {
  return (edge ??= new THREE.MeshStandardMaterial({ color: '#e9e5da', roughness: 0.75 }))
}

// Chips.

/** A chip's rounded rim (mm). */
const CHIP_ROUND = 0.6

/**
 * A chip: its edge turned on a lathe, rounded where it meets the faces (group 0), the top face
 * (group 1) and the bottom (group 2). It stands on y = 0.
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
  const geo = mergeGeometries([rim.toNonIndexed(), cap(true).toNonIndexed(), cap(false).toNonIndexed()], true)!
  return geo
}

const chipMats = new Map<Chip, THREE.Material[]>()

/** A chip's materials, for chipGeometry's groups: clay a little waxy, the inlay smoother. */
export function chipMaterials(chip: Chip) {
  let m = chipMats.get(chip)
  if (!m) {
    const size = 512
    const face = new THREE.MeshPhysicalMaterial({
      map: texture(canvas(size, size, (g) => paintChipFace(g, chip, size))),
      roughnessMap: texture(canvas(size, size, (g) => paintChipFace(g, chip, size, 'rough')), false),
      // The moulding: the ring of diamonds raised, a groove round it, the inlay set a little down.
      normalMap: normalFromHeight(canvas(size, size, (g) => paintChipFace(g, chip, size, 'height')), 2.2),
      roughness: 1,
      clearcoat: 0.15,
      clearcoatRoughness: 0.45,
      specularIntensity: 0.6,
    })
    const edge = new THREE.MeshPhysicalMaterial({ map: texture(canvas(1024, 32, (g) => paintChipEdge(g, chip, 1024, 32))), roughness: 0.62, clearcoat: 0.15, clearcoatRoughness: 0.45, specularIntensity: 0.6 })
    m = [edge, face, face]
    chipMats.set(chip, m)
  }
  return m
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
  // The pool table's lacquered mahogany (src/game/surfaces.ts), its UVs in the wood's own measure;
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

/**
 * The shoe: a smoked acrylic box, its front a ramp the cards slide down, the next card's back
 * showing on it. Its local -Z is its front, its mouth at the origin.
 */
export function buildShoe() {
  const group = new THREE.Group()
  // The side profile in (along, up): from the mouth (0) back to 360 mm.
  const s = new THREE.Shape()
  const pts: [number, number][] = [[0, 0], [0, 14], [34, 34], [110, 92], [360, 104], [360, 0]]
  pts.forEach(([l, y], i) => (i ? s.lineTo(l, y) : s.moveTo(l, y)))
  s.closePath()
  const geo = new THREE.ExtrudeGeometry(s, { depth: 118, bevelEnabled: true, bevelThickness: 3, bevelSize: 3, bevelSegments: 3, curveSegments: 4 })
  // Along is +Z (back), up Y, across X.
  geo.rotateY(-Math.PI / 2)
  geo.translate(59, 0, 0)
  const worn = scuffs(53, 0.06)
  worn.repeat.set(1 / 160, 1 / 160)
  const acrylic = new THREE.MeshPhysicalMaterial({ color: '#121214', roughness: 1, roughnessMap: worn, clearcoat: 1, clearcoatRoughness: 0.6, clearcoatRoughnessMap: worn, specularIntensity: 1 })
  const body = new THREE.Mesh(geo, acrylic)
  body.castShadow = true
  body.receiveShadow = true
  group.add(body)
  // The cards inside, seen through the ramp's slot: the top one's back, on the slope.
  const slope = Math.atan2(92 - 34, 110 - 34)
  const card = new THREE.Mesh(cardGeometry(), [faceMaterial({ rank: 1, suit: 's', id: -1 }), backMaterial(), edgeMaterial()])
  card.rotation.order = 'YXZ'
  card.rotation.set(-slope, 0, Math.PI)
  card.position.set(0, (34 + 92) / 2 + 1.5, (34 + 110) / 2)
  card.scale.set(0.98, 1, 0.98)
  group.add(card)
  // A brass finger-notch plate at the mouth.
  const plate = new THREE.Mesh(new THREE.BoxGeometry(112, 3, 22), new THREE.MeshPhysicalMaterial({ color: '#b8913f', metalness: 1, roughness: 0.32 }))
  plate.position.set(0, 13, 6)
  plate.rotation.x = -0.55
  group.add(plate)
  group.position.set(SHOE.x, 0, SHOE.z)
  group.rotation.y = SHOE.turn
  return group
}

/** Card edges seen from the side of a stack: fine lines of paper. */
function stackSideMap() {
  const rnd = seeded(12)
  const t = texture(
    canvas(16, 256, (g) => {
      for (let y = 0; y < 256; y++) {
        const v = 205 + rnd() * 40
        g.fillStyle = `rgb(${v},${v - 3},${v - 10})`
        g.fillRect(0, y, 16, 1)
      }
    }),
  )
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/**
 * The discard holder: a clear acrylic cup the used cards go into, face down. Returns it, and the
 * stack of cards in it, whose height `setDiscards` sets.
 */
export function buildDiscard() {
  const group = new THREE.Group()
  const worn = scuffs(54, 0.05, 90)
  const clear = new THREE.MeshPhysicalMaterial({ color: '#a8b4c0', roughness: 1, roughnessMap: worn, transparent: true, opacity: 0.18, clearcoat: 1, clearcoatRoughness: 0.6, clearcoatRoughnessMap: worn, depthWrite: false, side: THREE.DoubleSide })
  const W = CARD_W + 10
  const D = CARD_H + 10
  const H = 110
  const wall = (w: number, d: number, x: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, H, d), clear)
    m.position.set(x, H / 2, z)
    group.add(m)
  }
  wall(W, 4, 0, -D / 2)
  wall(4, D, -W / 2, 0)
  wall(4, D, W / 2, 0)
  wall(W, 4, 0, D / 2)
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
    stack.position.y = h / 2 + 2
    sides.repeat.set(1, h / 20)
  }
  setDiscards(0)
  // Where the next discard lands, in the room.
  const top = (n: number) => new THREE.Vector3(DISCARD.x, n * CARD_T + 2, DISCARD.z)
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
