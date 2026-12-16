// What lies on some columns' tops: a conveyor (a rubber belt, its raised chevrons carried along its way) and a carpet
// of long pile. Real shapes, lit as everything else is. All of one kind share their shapes and materials, and what
// moves or stands in many layers is one drawing each: the graphics card moves the chevrons, and lays the pile.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { pileTexture } from './textures'

// The conveyor, going +x, the column's top at y = 0 (mm): a band round a drum at either end, its chevrons carried
// over the top, round the end drum, back underneath and up again at the other end.

/** How far lower than the others a column with a conveyor on it ends, so that the belt stands clear of it, its underside seen. */
export const CONVEYOR_SUNK = 12
/** The band: how far its outside is from a drum's middle, how thick it is, how wide, and from one drum's middle to the other's. */
const BAND_R = 9
const BAND_THICK = 1.6
const BAND_WIDE = 66
const DRUMS_APART = 68
/** Once round the band's outside. */
const LOOP = 2 * DRUMS_APART + 2 * Math.PI * BAND_R
/** The chevrons on it: how many, how high, and how far from one to the next. */
const RIDGES = 9
const RIDGE_HIGH = 2.6
const RIDGES_APART = LOOP / RIDGES
/** How long the belt takes to carry a chevron to the next one's place (s). */
const BELT_S = 0.8
/** The drums' middles' height. */
const AXLE_Y = BAND_R + RIDGE_HIGH + 0.6 - CONVEYOR_SUNK

/** How far on the belts are, mm (every belt's: they run together). */
const belt = { uBelt: { value: 0 } }

/** The chevrons' material: each point of them (x along the band, y out of it) laid on the band where it has come to, bending round the drums with it. */
class RidgeMaterial extends THREE.MeshPhysicalMaterial {
  override onBeforeCompile = (sh: THREE.WebGLProgramParametersWithUniforms) => {
    Object.assign(sh.uniforms, belt)
    sh.vertexShader = sh.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uBelt;
        // Where on the band: which way is out of it (an angle, 0 up, on round the way it goes), and the middle of what it bends round.
        vec2 onBand(float x) {
          float s = mod(x + uBelt, ${LOOP.toFixed(4)});
          float round = ${(Math.PI * BAND_R).toFixed(4)};
          float flat_ = ${DRUMS_APART.toFixed(1)};
          if (s < flat_) return vec2(0.0, s - flat_ * 0.5);
          if (s < flat_ + round) return vec2((s - flat_) / ${BAND_R.toFixed(1)}, flat_ * 0.5);
          if (s < 2.0 * flat_ + round) return vec2(PI, flat_ * 1.5 + round - s);
          return vec2(PI + (s - 2.0 * flat_ - round) / ${BAND_R.toFixed(1)}, -flat_ * 0.5);
        }`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        `vec2 band = onBand(position.x);
        float out_ = cos(band.x);
        float on_ = sin(band.x);
        vec3 objectNormal = vec3(normal.x * out_ + normal.y * on_, normal.y * out_ - normal.x * on_, normal.z);`,
      )
      .replace('#include <begin_vertex>', `vec3 transformed = vec3(band.y + on_ * (${BAND_R.toFixed(1)} + position.y), ${AXLE_Y.toFixed(2)} + out_ * (${BAND_R.toFixed(1)} + position.y), position.z);`)
  }
}

/** The steel: the frame, still, and the drums, turning with the band (`aDrum`: which one's, -1 or 1; 0 the frame's). */
class DrumMaterial extends THREE.MeshPhysicalMaterial {
  override onBeforeCompile = (sh: THREE.WebGLProgramParametersWithUniforms) => {
    Object.assign(sh.uniforms, belt)
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aDrum;\nuniform float uBelt;\nvec2 turned(vec2 p, float a) { return vec2(p.x * cos(a) + p.y * sin(a), p.y * cos(a) - p.x * sin(a)); }')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>\nfloat turn = abs(aDrum) * uBelt / ${BAND_R.toFixed(1)};\nobjectNormal.xy = turned(objectNormal.xy, turn);`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\nvec2 axle = vec2(aDrum * ${(DRUMS_APART / 2).toFixed(1)}, ${AXLE_Y.toFixed(2)});\ntransformed.xy = axle + turned(transformed.xy - axle, turn);`)
  }
}

/** A chevron on the band, pointing the way it goes, its middle at `at` along it: in many pieces along its arms, to bend. */
function chevron(at: number) {
  const g = new THREE.BoxGeometry(6.5, RIDGE_HIGH, 60, 3, 1, 16)
  const p = g.attributes.position
  // (Narrower at its top; its point 16 mm ahead of its arms' ends; its foot in the band.)
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (p.getY(i) > 0 ? 0.72 : 1) + 8 - (Math.abs(p.getZ(i)) / 30) * 16 + at, p.getY(i) > 0 ? RIDGE_HIGH : -0.3, p.getZ(i))
  g.computeVertexNormals()
  return g
}

function makeConveyor() {
  const R = BAND_R
  const half = DRUMS_APART / 2
  /** A band's outline, `r` from the drums' middles. */
  const round = <T extends THREE.Path>(path: T, r: number) => {
    path.absarc(-half, 0, r, Math.PI / 2, (3 * Math.PI) / 2, false)
    path.absarc(half, 0, r, -Math.PI / 2, Math.PI / 2, false)
    path.closePath()
    return path
  }
  const band = round(new THREE.Shape(), R)
  band.holes.push(round(new THREE.Path(), R - BAND_THICK))
  const steel: THREE.BufferGeometry[] = []
  const of = (g: THREE.BufferGeometry, drum: number) => steel.push((g.index ? g.toNonIndexed() : g).setAttribute('aDrum', new THREE.BufferAttribute(new Float32Array((g.index ?? g.attributes.position).count).fill(drum), 1)))
  for (const d of [-1, 1]) {
    of(new THREE.CylinderGeometry(R - BAND_THICK, R - BAND_THICK, BAND_WIDE + 3, 28).rotateX(Math.PI / 2).translate(d * half, AXLE_Y, 0), d)
    // (Its bolts, that it be seen to turn.)
    for (const side of [-1, 1])
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2
        of(new THREE.CylinderGeometry(1.1, 1.1, 1.2, 6).rotateX(Math.PI / 2).translate(d * half + Math.cos(a) * 5, AXLE_Y + Math.sin(a) * 5, side * (BAND_WIDE / 2 + 2)), d)
      }
  }
  // The frame: a bar along either side, from axle to axle, on two feet.
  for (const side of [-1, 1]) {
    const z = side * (BAND_WIDE / 2 + 4.6)
    of(new RoundedBoxGeometry(DRUMS_APART + 7, 5, 3, 2, 1.2).translate(0, AXLE_Y, z), 0)
    for (const d of [-1, 1]) of(new RoundedBoxGeometry(6, AXLE_Y + CONVEYOR_SUNK + 1, 3, 2, 1).translate(d * 20, (AXLE_Y - CONVEYOR_SUNK - 1) / 2, z), 0)
  }
  return {
    band: new THREE.ExtrudeGeometry(band, { depth: BAND_WIDE, bevelEnabled: false, curveSegments: 16 }).translate(0, AXLE_Y, -BAND_WIDE / 2),
    steel: mergeGeometries(steel),
    ridges: mergeGeometries(Array.from({ length: RIDGES }, (_, i) => chevron(i * RIDGES_APART))),
    ofBand: new THREE.MeshPhysicalMaterial({ color: '#3a3b3e', metalness: 0, roughness: 0.85 }),
    ofSteel: new DrumMaterial({ color: '#8d929a', metalness: 1, roughness: 0.5 }),
    ofRidges: new RidgeMaterial({ color: '#8a8780', metalness: 0, roughness: 0.75 }),
  }
}
let conveyor: ReturnType<typeof makeConveyor> | null = null

/** A conveyor going +x, to stand on a column's top (the column made `CONVEYOR_SUNK` shorter). */
export function conveyorTop() {
  conveyor ??= makeConveyor()
  const group = new THREE.Group()
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
    const o = new THREE.Mesh(g, m)
    o.castShadow = o.receiveShadow = true
    group.add(o)
    return o
  }
  add(conveyor.band, conveyor.ofBand)
  // (Round, and turning on themselves: the drums' shadow and shade the same.)
  add(conveyor.steel, conveyor.ofSteel).userData.isOutsideShading = true
  // (Always on the move: were they to cast, every shadow would be worked out again each frame for 3 mm of them.)
  const ridges = add(conveyor.ridges, conveyor.ofRidges)
  ridges.castShadow = false
  ridges.frustumCulled = false
  ridges.userData.isOutsideShading = true
  return group
}

/** The belts run on to `now` (ms). */
export function runBelts(now: number) {
  belt.uBelt.value = ((now / 1000 / BELT_S) * RIDGES_APART) % LOOP
}

// The carpet: a low base, and its pile, many sheets one over another, each a little higher, showing the strands that
// reach so high (mm).

const PILE = { sheets: 16, high: 16, lean: 0.075, waves: 5, spread: 6 }
const CARPET = { wide: 74, long: 86, base: 3, round: 10 }
/** How much of a carpet the pile's picture covers (mm). */
const PILE_SPAN = 86

/** The pile's sheets as one shape, the highest first (what it hides is not drawn again under it); each corner its sheet's height in the pile (0–1). */
function pileShape() {
  return mergeGeometries(
    Array.from({ length: PILE.sheets }, (_, i) => {
      const at = 1 - i / PILE.sheets
      const out = PILE.spread * (0.4 + at * 1.2 - at * at * 1.8)
      const w = CARPET.wide + out
      const d = CARPET.long + out
      const r = CARPET.round
      const g = new THREE.PlaneGeometry(w, d, 20, 20)
      const p = g.attributes.position
      const uv = g.attributes.uv
      // (The strands leaning over the higher up, in waves, as pile lies this way and that.)
      const lean = PILE.lean * at * at
      for (let j = 0; j < p.count; j++) {
        let x = p.getX(j)
        let y = p.getY(j)
        const ax = Math.abs(x) - (w / 2 - r)
        const ay = Math.abs(y) - (d / 2 - r)
        if (ax > 0 && ay > 0) {
          const k = Math.max(ax, ay) / Math.hypot(ax, ay)
          x = Math.sign(x) * (w / 2 - r + ax * k)
          y = Math.sign(y) * (d / 2 - r + ay * k)
        }
        p.setXY(j, x, y)
        const u = x / PILE_SPAN + 0.5
        const v = y / PILE_SPAN + 0.5
        uv.setXY(j, u + lean * (0.5 + Math.sin(v * PILE.waves * 2.1 + 1) * 0.6 + Math.sin(u * PILE.waves * 3.3) * 0.5), v + lean * (0.3 + Math.sin(u * PILE.waves * 1.9 + 2) * 0.7 + Math.sin(v * PILE.waves * 2.9 + 4) * 0.5))
      }
      g.setAttribute('aPile', new THREE.BufferAttribute(new Float32Array(p.count).fill(at), 1))
      return g.rotateX(-Math.PI / 2).translate(0, CARPET.base + at * PILE.high, 0)
    }),
  )
}

const pile = { uPile: { value: null as THREE.Texture | null } }

/** Only what of each sheet is strand, cut out (for the sheets drawn, and for their shadows). */
function cutPile(sh: THREE.WebGLProgramParametersWithUniforms) {
  Object.assign(sh.uniforms, pile)
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nattribute float aPile;\nvarying vec3 vPile;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPile = vec3(uv, aPile);')
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPile;\nuniform sampler2D uPile;')
    .replace('#include <alphatest_fragment>', 'if (texture2D(uPile, vPile.xy).a < vPile.z * 0.94) discard;')
}
class PileMaterial extends THREE.MeshPhysicalMaterial {
  override onBeforeCompile = cutPile
}
class PileShadow extends THREE.MeshDepthMaterial {
  override onBeforeCompile = cutPile
}

function makeCarpet() {
  // (Warm grey, the player's pick.)
  const color = '#8a8279'
  pile.uPile.value = pileTexture()
  return {
    base: new RoundedBoxGeometry(CARPET.wide, CARPET.base, CARPET.long, 2, 1.4).translate(0, CARPET.base / 2, 0),
    pile: pileShape(),
    ofBase: new THREE.MeshPhysicalMaterial({ color, roughness: 1 }),
    ofPile: new PileMaterial({ color, roughness: 1, metalness: 0, sheen: 0.5, sheenRoughness: 0.7, sheenColor: color, normalMap: pileTexture(), shadowSide: THREE.DoubleSide }),
    shadow: new PileShadow({ depthPacking: THREE.RGBADepthPacking }),
  }
}
let carpet: ReturnType<typeof makeCarpet> | null = null

/** A carpet of long pile, to lie on a column's top. */
export function carpetTop() {
  carpet ??= makeCarpet()
  const group = new THREE.Group()
  const base = new THREE.Mesh(carpet.base, carpet.ofBase)
  const strands = new THREE.Mesh(carpet.pile, carpet.ofPile)
  strands.customDepthMaterial = carpet.shadow
  for (const o of [base, strands]) o.castShadow = o.receiveShadow = true
  return group.add(base, strands)
}
