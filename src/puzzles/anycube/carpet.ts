// The carpet on a column's top: a low base, and its pile, many sheets one over another, each a little higher, showing the
// strands that reach so high. Real shapes, lit as everything else is; all carpets share them. The pile gives way: how far
// over it lies is worked out at a few spots of each carpet, and the graphics card lays every strand by the spots about it.

import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { pileTexture } from './textures'

/** The pile (mm). */
const PILE = { sheets: 16, high: 16, lean: 0.075, waves: 5, spread: 6 }
/** The carpet (mm). */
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

/** The spots the pile is worked out at: so many each way, over so much of the top (mm). */
const SPOTS = 10
const SPOTS_OVER = 96
const spotAt = (i: number) => ((i + 0.5) / SPOTS - 0.5) * SPOTS_OVER
/** How fast the pile swings back up (rad/s), and how much of it is lost meanwhile. */
const SWING = 14
const LOST = 0.2
/** How much less of that a strand lying flat has. */
const STUCK = 0.85
/** The furthest over a strand lies (1: flat down), and how far a drag over it takes its tip along (of its length, a mm). */
const FLATTEST = 0.96
const DRAG = 0.05
/** How far out from what is on it strands are still down with those under it (mm). */
const BESIDE = 4
/** The time it is worked out by (s). */
const STEP = 1 / 240

type Laid = { uPile: { value: THREE.Texture }; uLaid: { value: THREE.Texture } }

/** The strands laid over as `uLaid` has them (how far their tips lie over, x and z, 1: flat down). */
const LAID = /* glsl */ `
        uniform sampler2D uLaid;
        vec2 laidAt(vec2 p) {
          vec2 l = texture2D(uLaid, p / ${SPOTS_OVER.toFixed(1)} + 0.5).rg;
          return l * min(1.0, 0.98 / max(length(l), 1e-4));
        }`

/** Only what of each sheet is strand, cut out, and laid over (for the sheets drawn, and for their shadows). */
function cutPile(sh: THREE.WebGLProgramParametersWithUniforms, u: Laid) {
  Object.assign(sh.uniforms, u)
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', `#include <common>\nattribute float aPile;\nvarying vec3 vPile;${LAID}`)
    // (What is seen of a strand halfway over is its side that was away from where it goes.)
    .replace('#include <beginnormal_vertex>', 'vec2 over = laidAt(position.xz);\nvec3 objectNormal = normalize(vec3(-1.2 * over.x * sqrt(1.0 - dot(over, over)), 1.0, -1.2 * over.y * sqrt(1.0 - dot(over, over))));')
    .replace(
      '#include <begin_vertex>',
      /* glsl */ `#include <begin_vertex>
        vPile = vec3(uv, aPile);
        // (A strand bends: its foot stands, its tip goes over, and it is no longer for it.)
        vec2 lies = laidAt(position.xz);
        transformed.y = ${CARPET.base.toFixed(1)} + aPile * ${PILE.high.toFixed(1)} * max(0.12, sqrt(1.0 - dot(lies, lies)));
        transformed.xz += lies * ${PILE.high.toFixed(1)} * aPile * sqrt(aPile);`,
    )
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vPile;\nuniform sampler2D uPile;')
    .replace('#include <alphatest_fragment>', 'if (texture2D(uPile, vPile.xy).a < vPile.z * 0.94) discard;')
}
class PileMaterial extends THREE.MeshPhysicalMaterial {
  constructor(
    private u: Laid,
    color: string,
  ) {
    super({ color, transparent: true, roughness: 1, metalness: 0, sheen: 0.5, sheenRoughness: 0.7, sheenColor: color, normalMap: u.uPile.value, shadowSide: THREE.DoubleSide })
    this.userData.isLate = true
    this.onBeforeCompile = (sh) => cutPile(sh, u)
  }
  override customProgramCacheKey = () => 'anycube-pile'
  /** (The stage fades a copy of it where it stands before the black hole: the copy lies as it lies.) */
  override clone() {
    return new PileMaterial(this.u, COLOR).copy(this) as this
  }
}
class PileShadow extends THREE.MeshDepthMaterial {
  constructor(u: Laid) {
    super({ depthPacking: THREE.RGBADepthPacking })
    this.onBeforeCompile = (sh) => cutPile(sh, u)
  }
  override customProgramCacheKey = () => 'anycube-pile-shadow'
}

/**
 * When a carpet is drawn with the one who plays on it or right by it: after what shows where they are hidden
 * (outline.ts), which its pile about their foot is not to bring out. That is drawn among the see-through things, so
 * a carpet always is too (`isLate`), solid as it is. So near they are (mm, from the carpet's middle).
 */
const LATE = -2
const BY = 150
// (Warm grey, the player's pick.)
const COLOR = '#8a8279'
let shared: { base: THREE.BufferGeometry; pile: THREE.BufferGeometry; ofBase: THREE.Material } | null = null

/** A carpet of long pile, to lie on a column's top. */
export class Carpet {
  readonly group = new THREE.Group()
  private strands: THREE.Mesh<THREE.BufferGeometry, PileMaterial>
  private shadow: PileShadow
  /** How far over each spot's strands lie (x and z, of their length), and how fast they go. */
  private lies = new Float32Array(SPOTS * SPOTS * 2)
  private goes = new Float32Array(SPOTS * SPOTS * 2)
  private laid: THREE.DataTexture
  /** Where what is on it was (mm from its middle, its foot over the top). */
  private was = new THREE.Vector3(0, Infinity, 0)
  private isStill = true

  constructor() {
    shared ??= {
      base: new RoundedBoxGeometry(CARPET.wide, CARPET.base, CARPET.long, 2, 1.4).translate(0, CARPET.base / 2, 0),
      pile: pileShape(),
      ofBase: new THREE.MeshPhysicalMaterial({ color: COLOR, transparent: true, roughness: 1 }),
    }
    shared.ofBase.userData.isLate = true
    this.laid = new THREE.DataTexture(new Uint16Array(SPOTS * SPOTS * 2), SPOTS, SPOTS, THREE.RGFormat, THREE.HalfFloatType)
    this.laid.magFilter = this.laid.minFilter = THREE.LinearFilter
    this.laid.needsUpdate = true
    const u = { uPile: { value: pileTexture() }, uLaid: { value: this.laid } }
    this.strands = new THREE.Mesh(shared.pile, new PileMaterial(u, COLOR))
    this.strands.customDepthMaterial = this.shadow = new PileShadow(u)
    const base = new THREE.Mesh(shared.base, shared.ofBase)
    for (const o of [base, this.strands]) o.castShadow = o.receiveShadow = true
    this.group.add(base, this.strands)
  }

  /** On by `dt` s, what is on it or by it now at `at` (its middle from the carpet's, mm; y: its foot over the column's top; none: out of the way), `half` its half width. */
  step(dt: number, at: THREE.Vector3 | null, half: number) {
    const { was, lies, goes } = this
    const near = half + SPOTS_OVER / 2
    const high = CARPET.base + PILE.high
    const isLate = !!at && Math.abs(at.y) < high && Math.abs(at.x) < BY && Math.abs(at.z) < BY
    for (const o of this.group.children) o.renderOrder = isLate ? LATE : 0
    const isBy = !!at && at.y < high && Math.min(Math.abs(at.x), Math.abs(was.x)) < near && Math.min(Math.abs(at.z), Math.abs(was.z)) < near
    // (Nothing to work out: none of it on its way, and nothing moved over it.)
    if (this.isStill && (!isBy || was.equals(at))) {
      if (at) was.copy(at)
      return
    }
    this.isStill = true
    // (Come from nowhere: no drag.)
    if (at && (!Number.isFinite(was.y) || was.distanceTo(at) > 4 * SPOTS_OVER)) was.copy(at)
    const steps = Math.max(1, Math.ceil(dt / STEP))
    const s = dt / steps
    for (let n = 1; n <= steps; n++) {
      const k = n / steps
      const x = at ? was.x + (at.x - was.x) * k : 0
      const z = at ? was.z + (at.z - was.z) * k : 0
      const foot = at ? was.y + (at.y - was.y) * k : Infinity
      const dx = at ? ((at.x - was.x) / steps) * DRAG : 0
      const dz = at ? ((at.z - was.z) / steps) * DRAG : 0
      // How far over they must lie to go under it.
      const stands = Math.max(0, foot - CARPET.base) / PILE.high
      const least = stands < 1 ? Math.min(FLATTEST, Math.sqrt(1 - stands * stands)) : 0
      for (let j = 0, i = 0; j < SPOTS; j++)
        for (let h = 0; h < SPOTS; h++, i += 2) {
          const fromX = spotAt(h) - x
          const fromZ = spotAt(j) - z
          let a = lies[i]
          let b = lies[i + 1]
          if (least > 0 && Math.abs(fromX) < half + BESIDE && Math.abs(fromZ) < half + BESIDE) {
            // Under it, or at its very side: taken along by it, and kept down.
            const a0 = a
            const b0 = b
            a += dx
            b += dz
            let l = Math.hypot(a, b)
            if (l < 1e-3) {
              // (Come straight down on: outwards.)
              a = fromX || 1e-3
              b = fromZ
              l = Math.hypot(a, b)
            }
            const to = Math.min(FLATTEST, Math.max(least, l)) / l
            a *= to
            b *= to
            // (Let go, it goes from where it lies, not flung.)
            goes[i] = THREE.MathUtils.clamp((a - a0) / s, -4, 4)
            goes[i + 1] = THREE.MathUtils.clamp((b - b0) / s, -4, 4)
          } else {
            // (The flatter it lies, the less it comes up at first: pressed into the rest.)
            const up = SWING * SWING * (1 - STUCK * Math.min(1, a * a + b * b))
            goes[i] += (-up * a - 2 * LOST * SWING * goes[i]) * s
            goes[i + 1] += (-up * b - 2 * LOST * SWING * goes[i + 1]) * s
            a += goes[i] * s
            b += goes[i + 1] * s
            if (Math.abs(a) + Math.abs(b) > 0.004 || Math.abs(goes[i]) + Math.abs(goes[i + 1]) > 0.05) this.isStill = false
          }
          lies[i] = a
          lies[i + 1] = b
        }
    }
    if (at) was.copy(at)
    else was.y = Infinity
    if (this.isStill && !isBy) this.still()
    else this.lay()
  }

  /** Standing as it was made, nothing having been on it. */
  still() {
    this.lies.fill(0)
    this.goes.fill(0)
    this.was.y = Infinity
    this.isStill = true
    this.lay()
  }

  private lay() {
    const to = this.laid.image.data as Uint16Array
    for (let i = 0; i < to.length; i++) to[i] = THREE.DataUtils.toHalfFloat(this.lies[i])
    this.laid.needsUpdate = true
    // (That its shadow and shade be worked out again: see shared/post.ts.)
    this.strands.userData.version = (this.strands.userData.version ?? 0) + 1
  }

  /** Its own, not what all carpets share. */
  dispose() {
    this.laid.dispose()
    this.strands.material.dispose()
    this.shadow.dispose()
  }
}
