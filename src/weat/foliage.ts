// The leaves of the trees and the bushes. A crown is boughs, one over another with air between them (model.ts), and a
// bough is covered in sprays: small cards with a few leaves cut out of each, every leaf lying its own way. A square's
// sprays are one mesh, one card drawn many times; the graphics card moves them, so the wind costs the page nothing.
//
// How light a leaf is comes from the scene's lights alone: from the way it lies to them, as it is held and as the wind
// turns it; from the light that comes through it, when they are behind it; and from what stands before them.

import * as T from 'three'

import { type Grain, grained } from './grain'
import type { LampUniforms } from './lampLight'
import type { Veil } from './veil'
import { VEIL_LEAVES } from './veil'

const TAU = Math.PI * 2

// ── What is cut out of a card ──

/** The kinds of spray, each in a place of its own on the leaves' picture. */
export const SPRAYS = { broad: 0, fine: 1, needles: 2, frond: 3 } as const
export type Spray = keyof typeof SPRAYS
const SPRAY_KEYS = Object.keys(SPRAYS) as Spray[]
/** Each is so many pixels across, and drawn again at half of that and half again, for when it is seen from far. */
const SPRAY_PX = 32
const SIZES = 4

/** One leaf on its card (−1 to 1 across and up): its foot, the way it points (rad), how long and wide it is, how it is tilted, and which of its tree's greens it has (0 to 1). */
type Leaf = { x: number; y: number; way: number; l: number; w: number; tilt: [number, number]; tone: number }

function leavesOf(kind: Spray): Leaf[] {
  let seed = 7919 * (SPRAYS[kind] + 3)
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
  const leaf = (x: number, y: number, way: number, l: number, w: number, tilt = 0.4): Leaf => ({ x, y, way, l, w, tilt: [(rnd() - 0.5) * 2 * tilt, (rnd() - 0.5) * 2 * tilt], tone: rnd() })
  if (kind === 'needles')
    return Array.from({ length: 34 }, (_, i) => {
      const t = -0.95 + (i / 34) * 1.6
      return leaf((rnd() - 0.5) * 0.1, t, Math.PI / 2 + (i % 2 ? 1 : -1) * (0.65 + rnd() * 0.35), (0.72 - Math.max(0, t) * 0.45) * (0.8 + rnd() * 0.4), 0.1, 0.4)
    })
  // (A palm's leaf goes on from card to card: the same all the way up.)
  if (kind === 'frond') return Array.from({ length: 26 }, (_, i) => leaf(0, -1.15 + (i >> 1) * 0.165, Math.PI / 2 + (i % 2 ? 1 : -1) * 0.95, 1.02, 0.15, 0.3))
  // The rest lie round a twig, the outer ones first and those nearer the middle over them.
  const [n, l, w] = kind === 'broad' ? [17, 0.66, 0.4] : [30, 0.44, 0.24]
  return Array.from({ length: n }, (_, i) => {
    const far = Math.sqrt(1 - i / n) * 0.62
    const t = i * 2.4
    return leaf(Math.cos(t) * far, Math.sin(t) * far, t + (rnd() - 0.5) * 1.3, l * (0.8 + rnd() * 0.4), w * (0.85 + rnd() * 0.3))
  })
}

/** What of a card's picture is at (x, y): which way the leaf there is tilted, and its green; null: no leaf. */
function leafAt(leaves: readonly Leaf[], x: number, y: number): [number, number, number] | null {
  for (let i = leaves.length - 1; i >= 0; i--) {
    const { x: fx, y: fy, way, l, w, tilt, tone } = leaves[i]
    const [c, s] = [Math.cos(way), Math.sin(way)]
    const along = ((x - fx) * c + (y - fy) * s) / l
    if (along < 0 || along > 1) continue
    const off = -(x - fx) * s + (y - fy) * c
    if (Math.abs(off) > w * 0.5 * Math.sin(Math.PI * along ** 0.8)) continue
    // Its two halves are folded a little along the middle, and it bends down toward its tip.
    const fold = off > 0 ? -0.32 : 0.32
    const bend = (along - 0.4) * 0.5
    return [tilt[0] - s * fold + c * bend, tilt[1] + c * fold + s * bend, tone]
  }
  return null
}

/** The leaves' picture: in red and green how each is tilted, in blue its green, in alpha whether there is one. */
function makeSprays() {
  const all = SPRAY_KEYS.map(leavesOf)
  const mipmaps = Array.from({ length: SIZES }, (_, level) => {
    const px = SPRAY_PX >> level
    const width = px * all.length
    const data = new Uint8Array(width * px * 4)
    const n = 2 << level
    all.forEach((leaves, k) => {
      for (let j = 0; j < px; j++)
        for (let i = 0; i < px; i++) {
          // Each pixel is a leaf's, or none's: the first of the leaves met in it, if there are enough of them.
          let [met, first] = [0, null as [number, number, number] | null]
          for (let a = 0; a < n * n; a++) {
            const one = leafAt(leaves, ((i + ((a % n) + 0.5) / n) / px) * 2 - 1, ((j + (Math.floor(a / n) + 0.5) / n) / px) * 2 - 1)
            if (one) met++, (first ??= one)
          }
          if (!first || met < n * n * 0.42) continue
          data.set([128 + 127 * Math.max(-1, Math.min(1, first[0])), 128 + 127 * Math.max(-1, Math.min(1, first[1])), first[2] * 255, 255], (j * width + k * px + i) * 4)
        }
    })
    return { data, width, height: px }
  })
  const t = new T.DataTexture(mipmaps[0].data, mipmaps[0].width, SPRAY_PX)
  t.mipmaps = mipmaps
  t.generateMipmaps = false
  t.magFilter = T.NearestFilter
  t.minFilter = T.NearestMipmapNearestFilter
  t.needsUpdate = true
  return t
}

// ── A square's sprays ──

/** The tree a spray is on: where it stands, how tall it is, and when its turn comes to sway (0 to 1). */
export type Root = { x: number; y: number; z: number; tall: number; turn: number }
export type SprayAt = { kind: Spray; color: readonly [number, number, number]; x: number; y: number; z: number; /** Across (units). */ size: number; /** The way it faces, and how far it is turned about that (0 to 1). */ out: readonly [number, number, number]; roll: number; /** How freely it moves (0 to 1), and when its bough's turn comes. */ loose: number; bough: number }

const across = new T.Vector3()
/** How far a card that faces `out` is turned about that for its picture's top to point `up` (0 to 1): as `grow` below turns it. */
const fract = (v: number) => v - Math.floor(v)
export function rollOf(out: T.Vector3, up: T.Vector3) {
  across.set(0, Math.abs(out.y) < STEEP ? 1 : 0, 0)
  if (!across.y) across.x = 1
  across.cross(out).normalize()
  const s = -up.dot(across)
  const c = up.dot(across.crossVectors(out, across))
  return (Math.atan2(s, c) / TAU + 1) % 1
}
/** A card that faces further up than this is turned from another side. */
const STEEP = 0.95

/** Gathers the sprays of a square. */
export class Foliage {
  private spot: number[] = []
  private root: number[] = []
  private out: number[] = []
  private tint: number[] = []
  private sway: number[] = []

  get count() {
    return this.spot.length / 4
  }
  add(on: Root, s: SprayAt) {
    const [a, b, c] = s.out
    const l = Math.hypot(a, b, c) || 1
    this.spot.push(s.x, s.y, s.z, s.size)
    this.root.push(on.x, on.z, on.y, on.tall)
    this.out.push((a / l) * 127, (b / l) * 127, (c / l) * 127, s.roll * 127)
    this.tint.push(s.color[0] * 255, s.color[1] * 255, s.color[2] * 255, SPRAYS[s.kind])
    this.sway.push(on.turn * 255, s.bough * 255, fract(s.x * 7.3 + s.z * 3.1 + s.y * 5.7) * 255, s.loose * 255)
  }
  /** All of them; null where there are none. */
  geometry() {
    const n = this.count
    if (!n) return null
    const g = new T.InstancedBufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0], 3))
    g.setAttribute('normal', new T.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('spot', new T.InstancedBufferAttribute(new Float32Array(this.spot), 4))
    g.setAttribute('root', new T.InstancedBufferAttribute(new Float32Array(this.root), 4))
    g.setAttribute('facing', new T.InstancedBufferAttribute(Int8Array.from(this.out, Math.round), 4, true))
    g.setAttribute('tint', new T.InstancedBufferAttribute(Uint8Array.from(this.tint, (v) => Math.min(255, Math.round(v))), 4))
    g.setAttribute('sway', new T.InstancedBufferAttribute(Uint8Array.from(this.sway, Math.round), 4, true))
    g.instanceCount = n
    const box = new T.Box3()
    const v = new T.Vector3()
    for (let i = 0; i < n * 4; i += 4) box.expandByPoint(v.fromArray(this.spot, i))
    g.boundingSphere = box.getBoundingSphere(new T.Sphere())
    g.boundingSphere.radius += SWAY_MOST
    return g
  }
}

// ── The wind in them ──

/** No spray is moved farther than this from where it grew (units), its own half with it. */
const SWAY_MOST = 2.5
/** The wind that moves them by as much as is written below (m/s). */
const WIND_FULL = 8
/** Gusts, as waves that go over the land with the wind: each so many radians a unit, along x and z. */
const GUSTS = [[0.11, 0.05], [-0.06, 0.13], [0.21, -0.17]] as const
/** How fast a tree sways, a bough, and a leaf (rad/s): two to each, that are never long together. */
const BEATS = [1.35, 2.1, 2.6, 3.7, 5.1, 7.4] as const

export class Wind {
  readonly uniforms = {
    /** The way it blows, and how hard (1: WIND_FULL). */
    windWay: { value: new T.Vector3(1, 0, 0) },
    windGusts: { value: new T.Vector3() },
    windBeats: { value: Array<number>(BEATS.length).fill(0) },
    /** How far everything is moved, and leaves turned, of what is usual. */
    windSway: { value: 1 },
    windFlutter: { value: 1 },
    /** The picture's right and up in the world, and its small pixels to a unit. */
    picture: { value: [new T.Vector3(1, 0, 0), new T.Vector3(0, 1, 0)] },
    pictureUnit: { value: 22 },
  }
  /** `wind`: m/s along x and z, that changes smoothly. (Each wave goes on from where it was, however the wind turns: nothing jumps.) */
  move(dt: number, wind: T.Vector2, sway: number, flutter: number) {
    const u = this.uniforms
    const v = wind.length()
    const way = u.windWay.value
    if (v > 0.05) way.set(wind.x / v, wind.y / v, 0)
    way.z = (v / WIND_FULL) ** 0.8
    const on = (was: number, by: number) => (((was + by) % TAU) + TAU) % TAU
    u.windGusts.value.fromArray(GUSTS.map(([x, z], i) => on(u.windGusts.value.getComponent(i), (x * wind.x + z * wind.y) * dt)))
    // (A harder wind shakes them faster, too.)
    BEATS.forEach((b, i) => (u.windBeats.value[i] = on(u.windBeats.value[i], b * (0.75 + 0.35 * Math.min(2, v / WIND_FULL)) * dt)))
    u.windSway.value = sway
    u.windFlutter.value = flutter
  }
}

/** `place`: where a corner of a spray is now, and `lies`, `lieAcross`, `lieUp`: the way its card lies; `still`, where the corner would be with no wind. */
const SPRAY_PARS = /* glsl */ `
attribute vec4 spot, root, facing, tint, sway;
uniform vec3 windWay, windGusts; uniform float windBeats[${BEATS.length}], windSway, windFlutter, pictureUnit; uniform vec3 picture[2];
varying vec2 vSpray;
vec3 lies, lieAcross, lieUp, still, place;
void grow(vec2 corner) {
  const float TURN = 6.2831853;
  vec3 beat = vec3(sin(windBeats[0] + sway.x * TURN) * .6 + sin(windBeats[1] + sway.x * TURN * 3.) * .4, sin(windBeats[2] + sway.y * TURN) , sin(windBeats[3] + sway.y * TURN * 3.));
  // How hard it blows here: the gusts go by.
  float gust = .55 + .15 * (${GUSTS.map(([x, z], i) => `sin(dot(spot.xz, vec2(${x}, ${z})) - windGusts.${'xyz'[i]})`).join(' + ')});
  float force = windWay.z * gust * windSway;
  vec3 along = vec3(windWay.x, 0., windWay.y), aside = vec3(-windWay.y, 0., windWay.x);
  float high = clamp((spot.y - root.z) / root.w, 0., 1.1);
  // The tree leans with it, and swings back; its boughs go up and down and to the sides, the freer their ends the more; its leaves turn.
  vec3 by = (along * (.8 + .75 * beat.x) + aside * .3 * beat.y) * force * high * high * min(root.w, 16.) * .035;
  by += (along * (.5 + .6 * beat.y) + aside * .5 * beat.z + vec3(0., .55 * beat.z - .2, 0.)) * force * sway.w * .3;
  // By whole pixels of the picture: a spray keeps its look as it goes, and does not shimmer.
  for (int i = 0; i < 2; i++) {
    float at = dot(by, picture[i]) * pictureUnit;
    by += picture[i] * (floor(at + .5) - at) / pictureUnit;
  }
  vec2 turned = vec2(sin(windBeats[4] + (sway.z + sway.y) * TURN), sin(windBeats[5] + (sway.z * 3. + sway.x) * TURN)) * min(.6, .5 * windWay.z * gust * windFlutter);
  vec3 out0 = normalize(facing.xyz);
  vec3 a = normalize(cross(abs(out0.y) < ${STEEP} ? vec3(0., 1., 0.) : vec3(1., 0., 0.), out0)), b = cross(out0, a);
  float c = cos(facing.w * TURN), s = sin(facing.w * TURN);
  vec3 a1 = a * c + b * s, b1 = b * c - a * s;
  still = spot.xyz + (a1 * corner.x + b1 * corner.y) * spot.w;
  lies = normalize(out0 + a1 * turned.x + b1 * turned.y);
  lieAcross = normalize(a1 - lies * dot(a1, lies));
  lieUp = cross(lies, lieAcross);
  place = spot.xyz + by + (lieAcross * corner.x + lieUp * corner.y) * spot.w;
  vSpray = vec2((tint.w + corner.x * .999 + .5) / ${SPRAY_KEYS.length.toFixed(1)}, corner.y + .5);
}`

export class LeafMaterials {
  readonly wind = new Wind()
  private sprays = makeSprays()
  /** How much of the light on a leaf's back comes through it. */
  private through = { value: 0 }
  private toSun = { value: new T.Vector3(0, 1, 0) }
  readonly material: T.MeshLambertMaterial
  readonly depth: T.MeshDepthMaterial

  /** (Its alpha tells the finished picture that a leaf is there: stage.ts draws fewer lines among them.) `shared`: the weather's snow (sky.ts), and what the player is hidden by (veil.ts); `isVeil`: whether that is what is drawn now. */
  constructor(shared: Record<string, T.IUniform>, veil: Veil, isVeil: T.IUniform<number>, snow: { pars: string; lies: string }, grain: Grain, lamps: LampUniforms) {
    const uniforms = { ...this.wind.uniforms, sprays: { value: this.sprays }, leafThrough: this.through, leafToSun: this.toSun }
    this.material = new T.MeshLambertMaterial({ side: T.DoubleSide })
    this.material.onBeforeCompile = (s) => {
      grained(s, grain, lamps)
      Object.assign(s.uniforms, uniforms, shared, veil.uniforms, { isVeil })
      s.vertexShader = s.vertexShader
        .replace('#include <common>', `#include <common>\n${SPRAY_PARS}\n${VEIL_LEAVES.pars}\nuniform vec3 leafToSun; varying vec3 vPlace, vAcross, vUp, vTint;`)
        .replace('#include <beginnormal_vertex>', 'grow(position.xy); vec3 objectNormal = lies;')
        .replace('#include <begin_vertex>', 'vec3 transformed = place; vPlace = still; vTint = tint.rgb / 255.; vAcross = normalMatrix * lieAcross; vUp = normalMatrix * lieUp;')
        // (A leaf lit from behind is lit too, through itself: its shade is asked for on the side of the sun.)
        .replace('#include <shadowmap_vertex>', `transformedNormal *= dot(lies, leafToSun) < 0. ? -1. : 1.;\n#include <shadowmap_vertex>\n${VEIL_LEAVES.main}`)
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform sampler2D sprays; uniform float leafThrough; varying vec2 vSpray; varying vec3 vAcross, vUp, vTint; varying float vVeiled;\n${snow.pars}\n${VEIL_LEAVES.fragmentPars}`)
        .replace('#include <color_fragment>', `vec4 leaf = texture2D(sprays, vSpray);\nif (leaf.a < .5) discard;\n${VEIL_LEAVES.fragment}\ndiffuseColor.rgb *= vTint * (.8 + .4 * leaf.b);\n${snow.lies}`)
        .replace('#include <normal_fragment_begin>', `float faceDirection = gl_FrontFacing ? 1. : -1.;\nvec2 tilt = (leaf.rg * 255. - 128.) / 127.;\nvec3 normal = normalize(normalize(vNormal) + normalize(vAcross) * tilt.x + normalize(vUp) * tilt.y) * faceDirection;\nvec3 nonPerturbedNormal = normal;`)
        .replace('#include <lights_lambert_pars_fragment>', T.ShaderChunk.lights_lambert_pars_fragment.replace('float dotNL = saturate( dot( geometryNormal, directLight.direction ) );', 'float dotNL = dot( geometryNormal, directLight.direction );').replace('vec3 irradiance = dotNL * directLight.color;', `vec3 irradiance = (saturate(dotNL) + saturate(-dotNL) * leafThrough * ${THROUGH}) * directLight.color;`))
        .replace('#include <opaque_fragment>', '#include <opaque_fragment>\ngl_FragColor.a = isVeil > .5 ? veiled : .5;')
    }
    this.depth = new T.MeshDepthMaterial()
    this.depth.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, uniforms)
      s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${SPRAY_PARS}`).replace('#include <begin_vertex>', 'grow(position.xy); vec3 transformed = place;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D sprays; varying vec2 vSpray;').replace('#include <map_fragment>', 'if (texture2D(sprays, vSpray).a < .5) discard;')
    }
  }
  /** A square's leaves. */
  mesh(g: T.BufferGeometry) {
    const m = new T.Mesh(g, this.material)
    m.customDepthMaterial = this.depth
    m.castShadow = m.receiveShadow = true
    return m
  }
  /** `toSun`: the way to what casts the shadows now; `picture`: its right, its up, and its small pixels to a unit. */
  move(dt: number, wind: T.Vector2, toSun: T.Vector3, picture: { right: T.Vector3; up: T.Vector3; unit: number }, k: { sway: number; flutter: number; through: number }) {
    const { uniforms } = this.wind
    uniforms.picture.value[0].copy(picture.right)
    uniforms.picture.value[1].copy(picture.up)
    uniforms.pictureUnit.value = picture.unit
    this.wind.move(dt, wind, k.sway, k.flutter)
    this.through.value = k.through
    this.toSun.value.copy(toSun).normalize()
  }
  end() {
    this.sprays.dispose()
    this.material.dispose()
    this.depth.dispose()
  }
}
/** What a leaf lets through of each colour, of what it gives back: yellower, as the red and the blue are kept. */
const THROUGH = 'vec3(1.25, 1.15, .45)'
