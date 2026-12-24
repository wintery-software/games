// The light of the lamps that stand still, those along the streets and those under a roof: all of them shine, wherever the
// player is, and none through a wall, a floor or the ground. What each gives to every cell about it is worked out once,
// from the cells themselves, as it comes near; the sum of it all is kept in one box of cells that goes with the picture,
// and a material asks that for the light at each of its pixels: however many lamps there are, the picture costs the same.

import * as T from 'three'

import type { Lamp } from './chunk'
import { CHUNK, chunkOf, type Grid, HEIGHT, inChunk, isSomewhere } from './grid'
import { isMaterial, kindOf, shapeOf } from './kinds'
import { hasModel } from './model'
import { POWERED } from './power'

/** So many cells each way are kept, round what is looked at (they repeat, as the sky's `cover` does). */
const SPAN = 128
const TILES = SPAN / CHUNK
/** How far a lamp's light reaches (m), and how fast it falls off, as three's own lamps' does. */
export const REACH = 14
const DECAY = 1.6
/** A lamp nearer than this to what is looked at is worked out, and let go of once farther than that: what it lights must not come round to the other side of the box. */
const NEAR_R = SPAN / 2 - REACH
const LEAVE_R = NEAR_R + 6
/** How far what is looked at moves before it is asked again which are near (m). */
const ASK_EVERY = 2
/** Nothing is nearer to a lamp than this (m). */
const LEAST_FAR = 0.6

const N = REACH * 2 + 1
const at = (dx: number, dy: number, dz: number) => ((dx + REACH) * N + dz + REACH) * N + dy + REACH
/**
 * The cells about a lamp, those nearer to it first: where each is from it; how much of its light gets there with nothing
 * between, and from which way; and the cells its light comes through just before, with how much of it through each.
 */
const ABOUT = (() => {
  const all: { dx: number; dy: number; dz: number; far: number; ring: number }[] = []
  for (let dx = -REACH; dx <= REACH; dx++) for (let dy = -REACH; dy <= REACH; dy++) for (let dz = -REACH; dz <= REACH; dz++) {
    const far = Math.hypot(dx, dy, dz)
    if (far && far < REACH) all.push({ dx, dy, dz, far, ring: Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) })
  }
  all.sort((a, b) => a.ring - b.ring)
  const cells = Int8Array.from(all.flatMap(({ dx, dy, dz }) => [dx, dy, dz]))
  const places = Uint16Array.from(all, ({ dx, dy, dz }) => at(dx, dy, dz))
  const light = Float32Array.from(all.flatMap(({ dx, dy, dz, far }) => {
    const k = Math.max(far, LEAST_FAR) ** -DECAY * (1 - (far / REACH) ** 4) ** 2
    return [(-dx / far) * k, (-dy / far) * k, (-dz / far) * k, k]
  }))
  const from = new Uint16Array(all.length * 4)
  const share = new Float32Array(all.length * 4)
  /** The next cells toward the lamp, side to side. */
  const next = new Uint16Array(all.length * 3)
  all.forEach(({ dx, dy, dz, ring }, i) => {
    const d = [dx, dy, dz]
    const long = d.findIndex((v) => Math.abs(v) === ring)
    const [a, b] = [0, 1, 2].filter((k) => k !== long)
    const back = d.map((v) => (v * (ring - 1)) / ring)
    for (let k = 0; k < 4; k++) {
      const cell = [0, 0, 0]
      cell[long] = Math.round(back[long])
      cell[a] = Math.floor(back[a]) + (k & 1)
      cell[b] = Math.floor(back[b]) + (k >> 1)
      const w = (1 - Math.abs(cell[a] - back[a])) * (1 - Math.abs(cell[b] - back[b]))
      share[i * 4 + k] = w
      from[i * 4 + k] = w > 0 ? at(cell[0], cell[1], cell[2]) : at(0, 0, 0)
    }
    for (let k = 0; k < 3; k++) next[i * 3 + k] = at(...(d.map((v, j) => (j === k ? v - Math.sign(v) : v)) as [number, number, number]))
  })
  return { count: all.length, cells, places, light, from, share, next }
})()

/** How much of the light through a cell goes on (0 to 1): none through what is built of whole blocks, all through a window's glass, a post, a tree or a car. */
export function opennessOf(cell: number) {
  if (!cell) return 1
  if (!hasModel(cell)) return shapeOf(cell) === 'slab' ? 0.5 : 0
  return isMaterial(kindOf(cell)) && (shapeOf(cell) === 'wall' || shapeOf(cell) === 'roof') && kindOf(cell) !== 'glass' ? 0 : 1
}

type Source = { x: number; y: number; z: number; isIndoors: boolean; /** How much of its light gets to each of the cells about it; null: not worked out, and none of it is in the sum. */ gets: Float32Array | null; /** The land about it has changed since. */ isStale: boolean }

const texture = (data: Uint16Array | Uint8Array, format: T.PixelFormat, type: T.TextureDataType) => {
  const t = new T.Data3DTexture(data as Uint16Array<ArrayBuffer>, SPAN, SPAN, HEIGHT)
  Object.assign(t, { format, type, minFilter: T.LinearFilter, magFilter: T.LinearFilter, wrapS: T.RepeatWrapping, wrapT: T.RepeatWrapping, unpackAlignment: 1, needsUpdate: true })
  return t
}

export class LampLight {
  private sources = new Map<string, Source>()
  /** The sum: of each cell the way the light in it comes from, as long as it is bright; how much there is; and how much of that is the street lamps'. */
  private sum = new Float32Array(SPAN * SPAN * HEIGHT * 4)
  private street = new Float32Array(SPAN * SPAN * HEIGHT)
  private half = new Uint16Array(this.sum.length)
  private share = new Uint8Array(this.street.length)
  /** What of the sum the graphics card has yet to be told: of each square column of cells, from which height to which. */
  private untold = new Map<number, [low: number, high: number]>()
  /** (What a part of a picture is copied from: never on the graphics card itself.) */
  private told = [texture(this.half, T.RGBAFormat, T.HalfFloatType), texture(this.share, T.RedFormat, T.UnsignedByteType)]
  private asked = { x: Infinity, z: Infinity }
  /** Every lamp near is in the sum, and the sum is on the graphics card. */
  isDone = true
  readonly uniforms = {
    lampLight: { value: texture(this.half, T.RGBAFormat, T.HalfFloatType) },
    lampStreet: { value: texture(this.share, T.RedFormat, T.UnsignedByteType) },
    /** How bright the lamps are now, of the two kinds; 0: they are out. */
    lampK: { value: 0 },
    lampColors: { value: [new T.Color(), new T.Color()] },
    /** What of the town has current (power.ts): they go by it. */
    power: { value: new T.Vector4() },
  }

  constructor(street: string, indoors: string) {
    this.uniforms.lampColors.value = [new T.Color(indoors), new T.Color(street)]
  }

  /** The lamps in a square of the land, as it is drawn now, in place of those there were; `isChanged`: something in it is not as it was. */
  set(c: number, lamps: readonly Lamp[], isChanged = false) {
    const now = new Map(lamps.map(({ at: { x, y, z }, isIndoors }) => [`${c} ${Math.floor(x)} ${Math.floor(y)} ${Math.floor(z)} ${isIndoors}`, { x: Math.floor(x), y: Math.floor(y), z: Math.floor(z), isIndoors }]))
    for (const [k, s] of this.sources) if (k.startsWith(`${c} `) && !now.has(k)) this.add(s, -1), this.sources.delete(k)
    for (const [k, s] of now) if (!this.sources.has(k)) this.sources.set(k, { ...s, gets: null, isStale: false })
    if (isChanged) for (const s of this.sources.values()) if (this.isBy(s, c)) s.isStale = true
    this.asked.x = Infinity
  }
  private isBy({ x, z }: Source, c: number) {
    for (const dx of [-REACH, 0, REACH]) for (const dz of [-REACH, 0, REACH]) if (isSomewhere(x + dx, z + dz) && chunkOf(x + dx, z + dz) === c) return true
    return false
  }

  /** Works out what of it is still to be, for so long at most (ms), the nearest first: the lamps come near, and the graphics card's copy. */
  step(look: { x: number; z: number }, grid: Grid, gl: T.WebGLRenderer, ms: number) {
    if (Math.hypot(look.x - this.asked.x, look.z - this.asked.z) < ASK_EVERY && this.isDone) return
    this.asked = { x: look.x, z: look.z }
    this.isDone = false
    const until = performance.now() + ms
    const wanting: { s: Source; far: number }[] = []
    for (const s of this.sources.values()) {
      const far = Math.max(Math.abs(s.x - look.x), Math.abs(s.z - look.z))
      if (far > LEAVE_R) this.add(s, -1)
      else if (far >= NEAR_R || (s.gets && !s.isStale)) continue
      else if (this.isKnown(s, grid)) wanting.push({ s, far })
      // (The land about it is not all here yet: it is asked again at once.)
      else this.asked.x = Infinity
    }
    wanting.sort((a, b) => a.far - b.far)
    for (const { s } of wanting) {
      if (performance.now() > until) return
      const gets = getsOf(s, grid)
      this.add(s, -1)
      s.gets = gets
      s.isStale = false
      this.add(s, 1)
    }
    for (const [tile, [low, high]] of this.untold) {
      if (performance.now() > until) return
      this.untold.delete(tile)
      this.tell(gl, tile, low, high)
    }
    this.isDone = true
  }
  private isKnown({ x, z }: Source, grid: Grid) {
    return [-REACH, 0, REACH].every((dx) => [-REACH, 0, REACH].every((dz) => !isSomewhere(x + dx, z + dz) || grid.isKnown(x + dx, z + dz)))
  }
  /** Puts a lamp's light into the sum (1), or takes it out again (-1). */
  private add(s: Source, sign: 1 | -1) {
    const { gets } = s
    if (!gets) return
    const { count, cells, light } = ABOUT
    const { sum, street } = this
    for (let i = 0; i < count; i++) {
      const k = gets[i] * sign
      if (!k) continue
      const n = ((s.y + cells[i * 3 + 1]) * SPAN + ((s.z + cells[i * 3 + 2]) & (SPAN - 1))) * SPAN + ((s.x + cells[i * 3]) & (SPAN - 1))
      for (let j = 0; j < 4; j++) sum[n * 4 + j] += light[i * 4 + j] * k
      if (!s.isIndoors) street[n] += light[i * 4 + 3] * k
    }
    const [low, high] = [Math.max(0, s.y - REACH), Math.min(HEIGHT - 1, s.y + REACH)]
    const tiles = (v: number) => new Set([-REACH, 0, REACH].map((d) => ((v + d) & (SPAN - 1)) >> 4))
    for (const tx of tiles(s.x)) for (const tz of tiles(s.z)) {
      const was = this.untold.get(tx * TILES + tz)
      this.untold.set(tx * TILES + tz, was ? [Math.min(was[0], low), Math.max(was[1], high)] : [low, high])
    }
    if (sign < 0) s.gets = null
    this.isDone = false
  }
  private tell(gl: T.WebGLRenderer, tile: number, low: number, high: number) {
    const [x0, z0] = [Math.floor(tile / TILES) * CHUNK, (tile % TILES) * CHUNK]
    const { sum, street, half, share } = this
    for (let y = low; y <= high; y++) for (let z = z0; z < z0 + CHUNK; z++) for (let x = x0; x < x0 + CHUNK; x++) {
      const n = (y * SPAN + z) * SPAN + x
      const all = sum[n * 4 + 3]
      // (What is left of rounding, once the last lamp is out of it, is no light.)
      if (all < 1e-4) {
        half.fill(0, n * 4, n * 4 + 4)
        share[n] = 0
        continue
      }
      for (let j = 0; j < 4; j++) half[n * 4 + j] = T.DataUtils.toHalfFloat(sum[n * 4 + j])
      share[n] = Math.min(255, Math.max(0, Math.round((street[n] / all) * 255)))
    }
    const box = new T.Box3(new T.Vector3(x0, z0, low), new T.Vector3(x0 + CHUNK, z0 + CHUNK, high + 1))
    gl.copyTextureToTexture(this.told[0], this.uniforms.lampLight.value, box, box.min)
    gl.copyTextureToTexture(this.told[1], this.uniforms.lampStreet.value, box, box.min)
  }
  /** What there is in a cell now: the way it comes from, and how much. */
  at(x: number, y: number, z: number) {
    const n = (y * SPAN + (z & (SPAN - 1))) * SPAN + (x & (SPAN - 1))
    return { from: new T.Vector3().fromArray(this.sum, n * 4), all: this.sum[n * 4 + 3] }
  }
  dispose() {
    this.uniforms.lampLight.value.dispose()
    this.uniforms.lampStreet.value.dispose()
  }
}

const open = new Float32Array(N ** 3)
const lit = new Float32Array(N ** 3)
/** How much of a lamp's light gets to each of the cells about it (0 to 1): from cell to cell away from it, through those that let it. What is solid gets it, and lets none on. */
function getsOf({ x, y, z }: Pick<Source, 'x' | 'y' | 'z'>, grid: Grid) {
  for (let dx = -REACH; dx <= REACH; dx++) for (let dz = -REACH; dz <= REACH; dz++) {
    const cells = isSomewhere(x + dx, z + dz) ? grid.chunk(chunkOf(x + dx, z + dz)) : null
    const column = inChunk(x + dx, 0, z + dz)
    for (let dy = -REACH; dy <= REACH; dy++) open[at(dx, dy, dz)] = cells && y + dy >= 0 && y + dy < HEIGHT ? opennessOf(cells[column + y + dy]) : 1
  }
  open[at(0, 0, 0)] = 1
  lit.fill(0)
  lit[at(0, 0, 0)] = 1
  const { count, cells, places, from, share, next } = ABOUT
  const gets = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    const p = places[i]
    let k = 0
    for (let j = i * 4; j < i * 4 + 4; j++) k += share[j] * lit[from[j]] * open[from[j]]
    // (Along a wall the light would be lost in the wall itself: its face has what comes to the air before it.)
    if (!open[p]) for (let j = i * 3; j < i * 3 + 3; j++) if (next[j] !== p) k = Math.max(k, lit[next[j]] * open[next[j]])
    lit[p] = k
    if (y + cells[i * 3 + 1] >= 0 && y + cells[i * 3 + 1] < HEIGHT) gets[i] = k
  }
  return gets
}

/** What a material asks them by. */
export type LampUniforms = LampLight['uniforms']

export const LAMP_PARS = /* glsl */ `
uniform sampler3D lampLight, lampStreet; uniform float lampK; uniform vec3 lampColors[2];${POWERED}
/** What the lamps give a face: all of what comes from before it, as far as the sum tells that apart. (Half a cell out from it, it is in the air it faces, and not in what it is the face of.) */
vec3 lampsOn(vec3 viewPlace, vec3 viewNormal) {
  if (lampK <= 0.) return vec3(0.);
  vec3 n = normalize((vec4(viewNormal, 0.) * viewMatrix).xyz);
  vec3 p = ((vec4(viewPlace, 1.) - viewMatrix[3]) * viewMatrix).xyz + n * .5;
  float k = lampK * powered(p.xz);
  vec3 q = p.xzy / vec3(${SPAN.toFixed(1)}, ${SPAN.toFixed(1)}, ${HEIGHT.toFixed(1)});
  vec4 sum = textureLod(lampLight, q, 0.);
  float before = dot(sum.xyz, n);
  before = .5 * (before + sqrt(before * before + max(0., sum.w * sum.w - dot(sum.xyz, sum.xyz)) / 3.));
  return mix(lampColors[0], lampColors[1], textureLod(lampStreet, q, 0.).r) * before * k;
}`
