// The card room's things in 3D (three.js), at their real sizes in mm: cards, clay chips, the
// dealer's chip tray, the shoe, the discard holder, and the blackjack table itself with its padded
// armrest, the stools round it and the carpet under it. Printed surfaces come from art.ts.
//
// Axes: X across the table (the player's right), Y up from the felt, Z towards the player.

import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'

import { CHIPS, type Chip } from './blackjack'
import { ARC_R, ARC_Z, CARD_H, CARD_W, CHIP_D, CHIP_T, FELT_X, FELT_Z0, FELT_Z1, TABLE_CHORD, canvas, paintBack, paintCarpet, paintChipEdge, paintChipFace, paintFace, paintFelt } from './art'
import { seeded, type Card } from './deck'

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

/** Casino stock: a plastic-coated paper with a low sheen, which catches the lights as a card turns. */
function cardMaterial(map: THREE.Texture) {
  return new THREE.MeshPhysicalMaterial({ map, alphaTest: 0.5, roughness: 0.42, specularIntensity: 0.7, clearcoat: 0.32, clearcoatRoughness: 0.3 })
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
const ONE = new THREE.Vector3(1, 1, 1)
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

/** Leather's pebbled grain as a normal map, tiling. */
function grainNormal(seed: number, cells = 14) {
  const N = 256
  const rnd = seeded(seed)
  const pts: [number, number][] = []
  for (let j = 0; j < cells; j++) for (let i = 0; i < cells; i++) pts.push([(i + 0.15 + rnd() * 0.7) / cells, (j + 0.15 + rnd() * 0.7) / cells])
  const height = new Float32Array(N * N)
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const u = (x + 0.5) / N
      const v = (y + 0.5) / N
      const gi = Math.floor(u * cells)
      const gj = Math.floor(v * cells)
      let f1 = 9
      let f2 = 9
      for (let dj = -1; dj <= 1; dj++) {
        for (let di = -1; di <= 1; di++) {
          const ci = (gi + di + cells) % cells
          const cj = (gj + dj + cells) % cells
          const [sx, sy] = pts[cj * cells + ci]
          const d = Math.hypot(sx + Math.floor((gi + di) / cells) - u, sy + Math.floor((gj + dj) / cells) - v) * cells
          if (d < f1) {
            f2 = f1
            f1 = d
          } else if (d < f2) f2 = d
        }
      }
      height[y * N + x] = Math.min(1, (f2 - f1) * 4) * (1 - 0.3 * f1 * f1)
    }
  }
  const c = canvas(N, N, (g) => {
    const img = g.createImageData(N, N)
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const h = (dx: number, dy: number) => height[((y + dy + N) % N) * N + ((x + dx + N) % N)]
        const nx = (h(-1, 0) - h(1, 0)) * 1.6
        const ny = (h(0, -1) - h(0, 1)) * 1.6
        const l = Math.hypot(nx, ny, 1)
        const k = (y * N + x) * 4
        img.data[k] = ((nx / l) * 0.5 + 0.5) * 255
        img.data[k + 1] = ((-ny / l) * 0.5 + 0.5) * 255
        img.data[k + 2] = (1 / l) * 0.5 * 255 + 127
        img.data[k + 3] = 255
      }
    }
    g.putImageData(img, 0, 0)
  })
  const t = texture(c, false)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** Lacquered mahogany: grain running along, in a strip that repeats. */
function woodMap() {
  const rnd = seeded(9)
  const c = canvas(1024, 128, (g) => {
    g.fillStyle = '#5a2412'
    g.fillRect(0, 0, 1024, 128)
    for (let i = 0; i < 60; i++) {
      const y = rnd() * 128
      const a1 = rnd() * 5
      const k = 1 + Math.floor(rnd() * 3)
      const p = rnd() * Math.PI * 2
      g.strokeStyle = rnd() < 0.6 ? `rgba(30,8,0,${0.1 + rnd() * 0.2})` : `rgba(255,190,140,${0.05 + rnd() * 0.08})`
      g.lineWidth = 0.6 + rnd() * 3
      g.beginPath()
      for (let x = 0; x <= 1024; x += 8) g.lineTo(x, y + Math.sin((x / 1024) * Math.PI * 2 * k + p) * a1)
      g.stroke()
    }
    for (let i = 0; i < 1500; i++) {
      g.fillStyle = `rgba(20,5,0,${0.15 + rnd() * 0.25})`
      g.fillRect(rnd() * 1024, rnd() * 128, 2 + rnd() * 6, 0.7)
    }
  })
  const t = texture(c)
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  return t
}

/** The felt's picture, as fine as the GPU allows up to 2.4 px a mm. */
function feltMap(maxSize: number) {
  const k = Math.min(2.4, maxSize / (FELT_X * 2))
  const w = Math.round(FELT_X * 2 * k)
  const h = Math.round((FELT_Z1 - FELT_Z0) * k)
  return texture(canvas(w, h, (g) => paintFelt(g, w, h)))
}

/**
 * The table: printed felt, the padded black armrest round the players' arc over a mahogany
 * trim, and the dealer's straight wooden edge. Underneath, the apron, out of sight.
 */
export function buildTable(maxTexture: number) {
  const group = new THREE.Group()
  const felt = new THREE.Mesh(
    feltGeometry(),
    new THREE.MeshPhysicalMaterial({ map: feltMap(maxTexture), roughness: 0.92, sheen: 0.5, sheenRoughness: 0.7, sheenColor: new THREE.Color('#2f7d5a'), specularIntensity: 0.25 }),
  )
  felt.receiveShadow = true
  group.add(felt)

  // The armrest: a padded roll, turned round the arc's centre over the angles the arc spans.
  const a = Math.acos((TABLE_CHORD - ARC_Z) / ARC_R)
  const R = ARC_R
  const pad: [number, number][] = [
    [R - 6, -1], [R - 2, 8], [R + 4, 22], [R + 16, 38], [R + 36, 48], [R + 62, RAIL_TOP], [R + 90, RAIL_TOP - 3],
    [R + 112, RAIL_TOP - 14], [R + 124, RAIL_TOP - 30], [R + 128, RAIL_TOP - 46], [R + 126, -6], [R + 120, -14],
  ]
  const lathe = (pts: [number, number][], mat: THREE.Material, seg = 160) => {
    const geo = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg, -a, a * 2)
    const m = new THREE.Mesh(geo, mat)
    m.position.z = ARC_Z
    m.castShadow = true
    m.receiveShadow = true
    group.add(m)
    return m
  }
  const leatherGrain = grainNormal(17, 18)
  // The lathe's v runs along the profile, u round the arc: tile the grain about every 12 mm.
  leatherGrain.repeat.set((2 * a * (R + 70)) / 12, 160 / 12)
  const leather = new THREE.MeshPhysicalMaterial({ color: '#0b0a09', roughness: 0.48, normalMap: leatherGrain, normalScale: new THREE.Vector2(0.3, 0.3), clearcoat: 0.3, clearcoatRoughness: 0.4, specularIntensity: 0.6 })
  lathe(pad, leather)
  const wood = woodMap()
  wood.repeat.set(6, 1)
  const woodMat = new THREE.MeshPhysicalMaterial({ map: wood, roughness: 0.45, clearcoat: 1, clearcoatRoughness: 0.12 })
  lathe([[R + 120, -14], [R + 132, -16], [R + 138, -26], [R + 138, -52], [R + 132, -60], [R + 40, -62]], woodMat)

  // The dealer's side: a straight wooden edge along the chord, its corners rounded.
  {
    const s = new THREE.Shape()
    const x0 = -(R + 140)
    const x1 = R + 140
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
    const geo = new THREE.ExtrudeGeometry(s, { depth: 54, bevelEnabled: true, bevelThickness: 6, bevelSize: 6, bevelSegments: 4, curveSegments: 12 })
    geo.rotateX(-Math.PI / 2)
    geo.translate(0, -60, 0)
    const p = geo.getAttribute('position')
    const uv = geo.getAttribute('uv')
    for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / 600, p.getZ(i) / 140)
    const edge = new THREE.Mesh(geo, woodMat)
    edge.receiveShadow = true
    group.add(edge)
  }
  return group
}

/**
 * The dealer's chip tray: a smoked acrylic block with ten tubes running towards the player, each a
 * row of chips lying on their edges. Returns the tray and the chips in it (instanced, by value).
 */
export function buildTray() {
  const { w, d, h } = TRAY
  const group = new THREE.Group()
  // The cross-section, across X, extruded along Z.
  const s = new THREE.Shape()
  s.moveTo(-w / 2, 0)
  s.lineTo(w / 2, 0)
  s.lineTo(w / 2, h)
  const pitch = w / TRAY_TUBES.length
  const sink = 4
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
  const acrylic = new THREE.MeshPhysicalMaterial({ color: '#0d0d0f', roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05, specularIntensity: 1 })
  const tray = new THREE.Mesh(geo, acrylic)
  tray.receiveShadow = true
  tray.castShadow = true
  group.add(tray)

  // The chips: each tube a row on their edges, faces towards the player, of some length.
  const rnd = seeded(5)
  const per = new Map<Chip, THREE.Matrix4[]>()
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  for (let i = 0; i < TRAY_TUBES.length; i++) {
    const chip = TRAY_TUBES[i]
    const cx = -w / 2 + pitch * (i + 0.5)
    const n = Math.floor(24 + rnd() * 16)
    const list = per.get(chip) ?? []
    for (let k = 0; k < n; k++) {
      // Lying on its edge, its axis (Y) along Z, resting in the tube's floor; each a little turned, as racked by hand.
      q.setFromEuler(new THREE.Euler(Math.PI / 2, (rnd() - 0.5) * 0.02, rnd() * Math.PI * 2))
      const z = d / 2 - 6 - (k + 1) * (CHIP_T + 0.05)
      m.compose(new THREE.Vector3(cx, h + sink - (TUBE_R - CHIP_D / 2), z), q, ONE)
      list.push(m.clone())
    }
    per.set(chip, list)
  }
  const chipGeo = chipGeometry()
  for (const [chip, list] of per) {
    const inst = new THREE.InstancedMesh(chipGeo, chipMaterials(chip), list.length)
    list.forEach((mm, i) => inst.setMatrixAt(i, mm))
    inst.castShadow = true
    inst.receiveShadow = true
    group.add(inst)
  }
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
  const acrylic = new THREE.MeshPhysicalMaterial({ color: '#121214', roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.04, specularIntensity: 1 })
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
  const clear = new THREE.MeshPhysicalMaterial({ color: '#a8b4c0', roughness: 0.05, transparent: true, opacity: 0.18, clearcoat: 1, depthWrite: false, side: THREE.DoubleSide })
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

/** The carpet under it all, the floor 760 mm below the felt. */
export function buildFloor() {
  const t = texture(canvas(512, 512, (g) => paintCarpet(g, 512)))
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  // A tile every 450 mm.
  t.repeat.set(6000 / 450, 6000 / 450)
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.MeshStandardMaterial({ map: t, color: '#9a9a9a', roughness: 1 }))
  floor.rotation.x = -Math.PI / 2
  floor.position.y = -760
  floor.receiveShadow = true
  return floor
}

/** Every chip value's materials made at once (so none is made mid-game). */
export function warmChips() {
  for (const c of CHIPS) chipMaterials(c)
}
