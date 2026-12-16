// What lies on some columns' tops: a conveyor (a rubber belt, its raised chevrons carried along its way) and a carpet
// of long pile. Real shapes, lit as everything else is. All of one kind share their shapes and materials, and what
// moves or stands in many layers is one drawing each: the graphics card moves the chevrons, and lays the pile.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { pileTexture } from './textures'

// The conveyor, going +x, its foot at y = 0 (mm).

const BELT_LONG = 92
const BELT_WIDE = 68
/** The belt's rollers' radius: half its height. */
const BELT_R = 5.5
/** The chevrons on it, and how far from one to the next. */
const RIDGES = 4
const RIDGES_APART = (BELT_LONG - 4) / RIDGES
/** How long the belt takes to carry a chevron to the next one's place (s). */
const BELT_S = 0.8

/** How far on the belts are, in chevrons (every belt's: they run together). */
const belt = { uBelt: { value: 0 } }

/** The chevrons' material: carried along by the belt, rising out of it at its one end and going down into it at the other. */
class RidgeMaterial extends THREE.MeshPhysicalMaterial {
  override onBeforeCompile = (sh: THREE.WebGLProgramParametersWithUniforms) => {
    Object.assign(sh.uniforms, belt)
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float aRidge;\nuniform float uBelt;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
      float ridge = mod(aRidge + 0.5 + uBelt, ${RIDGES.toFixed(1)}) * ${RIDGES_APART.toFixed(3)} - ${(BELT_LONG / 2 - 2).toFixed(1)};
      transformed.x += ridge;
      // (Gone before the belt's end, where it turns down: all in one point within the belt.)
      float up = clamp((${(BELT_LONG / 2 - 12).toFixed(1)} - abs(ridge)) / 5.0, 0.0, 1.0);
      transformed.y = ${(BELT_R * 2 - 0.4).toFixed(2)} + transformed.y * up;
      if (up < 0.03) transformed = vec3(0.0, ${BELT_R.toFixed(1)}, 0.0);`,
    )
  }
}

/** A chevron lying flat, pointing +x: `w` across the way, `v` how far its point leads its arms, `t` how thick along the way, `h` high. */
function chevron(w: number, v: number, t: number, h: number) {
  const bevel = 0.6
  const s = new THREE.Shape()
  s.moveTo(-v / 2 - t / 2, -w / 2)
    .lineTo(-v / 2 + t / 2, -w / 2)
    .lineTo(v / 2 + t / 2, 0)
    .lineTo(-v / 2 + t / 2, w / 2)
    .lineTo(-v / 2 - t / 2, w / 2)
    .lineTo(v / 2 - t / 2, 0)
    .closePath()
  return new THREE.ExtrudeGeometry(s, { depth: h - bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 2 }).rotateX(-Math.PI / 2)
}

function makeConveyor() {
  // The belt round its two rollers.
  const loop = new THREE.Shape()
  loop.absarc(-BELT_LONG / 2 + BELT_R, 0, BELT_R, Math.PI / 2, (3 * Math.PI) / 2, false)
  loop.absarc(BELT_LONG / 2 - BELT_R, 0, BELT_R, -Math.PI / 2, Math.PI / 2, false)
  loop.closePath()
  const ridges = Array.from({ length: RIDGES }, (_, i) => {
    const g = chevron(60, 16, 6.5, 3)
    return g.setAttribute('aRidge', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(i), 1))
  })
  return {
    rubber: new THREE.ExtrudeGeometry(loop, { depth: BELT_WIDE, bevelEnabled: false, curveSegments: 10 }).translate(0, BELT_R, -BELT_WIDE / 2),
    rails: mergeGeometries([-38, 38].map((z) => new RoundedBoxGeometry(BELT_LONG - 6, 9, 5, 2, 1.5).translate(0, 5.5, z))),
    ridges: mergeGeometries(ridges),
    ofRubber: new THREE.MeshPhysicalMaterial({ color: '#3a3b3e', metalness: 0, roughness: 0.85 }),
    ofRails: new THREE.MeshPhysicalMaterial({ color: '#8d929a', metalness: 1, roughness: 0.5 }),
    ofRidges: new RidgeMaterial({ color: '#8a8780', metalness: 0, roughness: 0.75 }),
  }
}
let conveyor: ReturnType<typeof makeConveyor> | null = null

/** A conveyor going +x, to stand on a column's top. */
export function conveyorTop() {
  conveyor ??= makeConveyor()
  const group = new THREE.Group()
  const add = (g: THREE.BufferGeometry, m: THREE.Material) => {
    const o = new THREE.Mesh(g, m)
    o.castShadow = o.receiveShadow = true
    group.add(o)
    return o
  }
  add(conveyor.rubber, conveyor.ofRubber)
  add(conveyor.rails, conveyor.ofRails)
  // (Always on the move: were they to cast, every shadow would be worked out again each frame for 3 mm of them.)
  const ridges = add(conveyor.ridges, conveyor.ofRidges)
  ridges.castShadow = false
  ridges.frustumCulled = false
  ridges.userData.isOutsideShading = true
  return group
}

/** The belts run on to `now` (ms). */
export function runBelts(now: number) {
  belt.uBelt.value = (now / 1000 / BELT_S) % RIDGES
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
