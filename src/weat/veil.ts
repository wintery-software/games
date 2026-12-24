// What stands between the camera and the player is seen through: all of the building, or the tree, not a hole in it;
// and what they stand in, a tent, is opened over them and before them. Whatever else covers them, they are outlined
// there, by the picture itself (stage.ts).
// This finds it, from the land's cells and whichever way the camera looks, and says how far each is on its way to
// being seen through; the stage draws it (stage.ts).

import * as T from 'three'

import { chunkOf, columnAt, columnOf, type Grid, HEIGHT, isSomewhere } from './grid'
import type { Crown } from './chunk'
import { OVER_ROOF_H } from './fine'
import { type Grain, grained } from './grain'
import type { LampUniforms } from './lampLight'
import { heightOf, isCar, isGrowth, isPlane, kindOf, toneOf } from './kinds'
import { isUnderRoof, type Shelter } from './shelter'
import { CHEST_H, PLAYER_H, PLAYER_R } from './walk'

/** The columns kept, round the player: so many each way (they repeat, as the sky's `cover` does). */
const SPAN = 256
const REACH = SPAN / 2 - 8
/** The most buildings and trees seen through at a time. */
export const BUILDINGS_MAX = 7
export const TREES_MAX = 4
/** The same of what one stands in: the one they come out of, and the next. */
export const SHELTERS_MAX = 2
/** A building is what is joined to what hides the player and stands so far over their feet, or over the ground where they are in a pit (units). */
const LEAST_H = 1.6
/** How far toward the camera something may stand and still hide them. */
const SIGHT = 110
const LINGER_S = 0.25
/** How fast a column comes to a building seen through already, or leaves it, for how fast that itself is. */
const PART_K = 0.5
/** So long a stairwell, or any other opening in a building, may be: whoever is in it is in the building (units). */
const WELL = 10
/** What is so near a wall is on it (units). */
const ON_WALL = 0.7
const LOOK_EVERY_S = 0.08
/** How far what stands on a roof sinks, more than it is high. */
const SINK_H = 12
/** How high a storey is at most: over it all is seen through, for a player with a roof over them. */
const STOREY_H = 3.5
/** How thick a floor is at most (units). */
const FLOOR_T = 1
/** Where on the player it is asked whether something hides them: how high, and how far to the right. */
const POINTS = [[PLAYER_H - 0.15, 0], [CHEST_H, 0], [0.6, 0], [CHEST_H, PLAYER_R], [CHEST_H, -PLAYER_R]] as const

/** Where a building is seen through from, over its foot, over the floor the player is on, and over the ceiling. */
const CUT = { foot: 0.05, floor: 0.15, ceiling: 0.02, out: 0.6 }
/** Nothing seen through comes or goes at once. A column goes as it comes before the player, from so far before them and over so much more (units). A floor or a ceiling that is another height is that by and by, in place of those before it (`veilTurn`), so many of them at a time; one so little higher or lower is the same, moved (units). */
const BEFORE = { from: 0.3, over: 0.6 }
const LEVELS = 4
const SAME_LEVEL = 0.3
/** The same over the floor, of what stands on it (a car): all of it. */
const THING_FLOOR = -0.01
/** How far a column, all of it, is before the player (0 to 1): `place` is anywhere in it; and whether it is at all. */
const beforeBy = (place: string) => `clamp((dot(floor(${place}) + .5 - veilMe.xz, normalize(veilWay.xz)) - ${BEFORE.from.toFixed(2)}) / ${BEFORE.over.toFixed(2)}, 0., 1.)`
const isBefore = (place: string) => `${beforeBy(place)} > 0.`
/** Of what someone stands in, a tent: how high over its foot all of it is opened, and so much of it is left standing before them. */
const OPENED = { from: 1.5, sill: 0.4 }
const CAP_COLOR = '#8b909a'
/** Which of the faces of what is cut are there: all; those of columns before the player; of those not before them; and between the two. */
const CAP = { all: 0, before: 1, behind: 2, between: 3 }

type Building = { columns: number[]; k: number; seenAt: number; foot: number; /** How far the player is in it (0 to 1): it is cut about them, not all of it. */ inside: number; /** Those of its columns that are its own no more, and go back to being whole. */ leaving?: Set<number>; /** Of a way under the ground: how high its lowest floor is. */ low?: number; /** The land's squares it is drawn with (`squaresOf`), once they are asked for. */ squares?: ReadonlySet<number>; /** Which of those there were before all was found again it is, until that is done. */ after?: Building }
type Was = { at: Uint8Array; part: Uint8Array; buildings: readonly (Building | null)[] }
type Tree = { crown: Crown; k: number; seenAt: number }
type Opened = { shelter: Shelter; k: number; seenAt: number }
type Place = { x: number; y: number; z: number }

/** The columns joined to (x, z), side to side, that stand `least` high or higher; and how high the ground round them is. */
export function buildingAt(topAt: (x: number, z: number) => number, x: number, z: number, least: number, middle: { x: number; z: number }) {
  const columns: number[] = []
  const round: number[] = []
  const met = new Set([columnOf(x, z)])
  const next = [columnOf(x, z)]
  while (next.length) {
    const i = next.pop()!
    const [cx, cz] = columnAt(i)
    const top = topAt(cx, cz)
    if (top < least) {
      round.push(top)
      continue
    }
    columns.push(i)
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nx, nz] = [cx + dx, cz + dz]
      const n = columnOf(nx, nz)
      if (!isSomewhere(nx, nz) || Math.abs(nx - middle.x) > REACH || Math.abs(nz - middle.z) > REACH || met.has(n)) continue
      met.add(n)
      next.push(n)
    }
  }
  round.sort((a, b) => a - b)
  return { columns, foot: round.length ? round[round.length >> 1] : 0 }
}

/** How far over a building what is drawn with another square may reach, a tree's boughs or an awning (m). */
const REACH_OVER = 8
/** The land's squares that what stands in, or reaches over, these columns is drawn with. */
export function squaresOf(columns: readonly number[]) {
  const all = new Set<number>()
  for (const c of columns) {
    const [x, z] = columnAt(c)
    for (const dx of [-REACH_OVER, REACH_OVER]) for (const dz of [-REACH_OVER, REACH_OVER]) if (isSomewhere(x + dx, z + dz)) all.add(chunkOf(x + dx, z + dz))
  }
  return all
}

/** How far under the ground a way made with the land has to be, to be seen into; and how far of it is, from the player (units). */
const SUNK_H = 1.2
const WAY_REACH = 36
/** How far they go, and how far the camera turns, before it is found again. */
const WAY_AGAIN = 5
const WAY_TURN = Math.cos(0.12)

/**
 * The columns of a way under the ground (a passage, with its stairs and ramps) round one who stands in it at `foot`, and
 * those toward the camera (`d`) that hide its floor: as far as one can walk with the ground, `ground` high, still well over
 * it. `open`: those of it with no roof; `low`: how high its lowest floor is.
 */
export function wayAt(grid: Pick<Grid, 'get'>, me: { x: number; z: number }, foot: number, ground: number, d: { x: number; y: number; z: number }) {
  const heightAt = (x: number, y: number, z: number) => {
    const cell = grid.get(x, y, z)
    return isGrowth(kindOf(cell)) ? 0 : heightOf(cell)
  }
  /** The floor in a column no more than a step from `y`, with room to stand on it. */
  const floorAt = (x: number, z: number, y: number) => {
    for (let f = Math.floor(y) + 1; f >= Math.floor(y) - 1; f--) {
      const h = heightAt(x, f - 1, z)
      if (!h || heightAt(x, f, z) || heightAt(x, f + 1, z)) continue
      return Math.abs(f - 1 + h - y) <= 1 ? f - 1 + h : null
    }
    return null
  }
  const [x0, z0] = [Math.floor(me.x), Math.floor(me.z)]
  const met = new Map([[columnOf(x0, z0), foot]])
  const columns = new Set<number>()
  const flat = Math.hypot(d.x, d.z) || 1
  for (const [i, y] of met) {
    const [x, z] = columnAt(i)
    const far = ((ground + 1 - y) * flat) / Math.max(0.2, d.y)
    for (let s = 0; s <= far; s += 0.7) {
      const [cx, cz] = [Math.floor(x + 0.5 + (d.x / flat) * s), Math.floor(z + 0.5 + (d.z / flat) * s)]
      if (isSomewhere(cx, cz)) columns.add(columnOf(cx, cz))
    }
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [nx, nz] = [x + dx, z + dz]
      const n = columnOf(nx, nz)
      if (!isSomewhere(nx, nz) || met.has(n) || Math.hypot(nx - x0, nz - z0) > WAY_REACH) continue
      const floor = floorAt(nx, nz, y)
      if (floor !== null && floor <= ground - 0.75) met.set(n, floor)
    }
  }
  const isOpen = ([i, y]: [number, number]) => {
    const [x, z] = columnAt(i)
    return ![0, 1, 2, 3, 4].some((up) => heightAt(x, Math.floor(ground) - up, z) && Math.floor(ground) - up > y)
  }
  const open = [...met].filter(isOpen).map(([i]) => i)
  return { columns: [...columns], open, low: Math.min(...met.values()) }
}

function capsOf(at: number[], normal: number[], cap: number[]) {
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(at, 3))
  g.setAttribute('normal', new T.Float32BufferAttribute(normal, 3))
  g.setAttribute('cap', new T.Float32BufferAttribute(cap, 1))
  return g
}

/** How high a floor is, or a ceiling, as it changes: the last of `all` now, more and more (`k`, 0 to 1), and those it was before still, less and less. */
class Levels {
  private all: { at: number; k: number }[] = [{ at: 0, k: 1 }]
  /** A step toward `to`, so much of what is left of the way (1: all of it). */
  go(to: number, share: number) {
    let last = this.all[this.all.length - 1]
    if (share < 1 && last.at !== to && Math.abs(last.at - to) >= SAME_LEVEL) {
      // (One it was before is it again from as far as it is that still.)
      const back = this.all.find((l) => l.at === to)
      this.all = this.all.filter((l) => l !== back)
      if (!back && this.all.length === LEVELS) this.all.splice(this.all.reduce((least, l, i, all) => (l.k < all[least].k ? i : least), 0), 1)
      this.all.push((last = back ?? { at: to, k: 0 }))
    } else last.at = to
    for (const l of this.all) if (l !== last) l.k = l.k * (1 - share) < 0.02 ? 0 : l.k * (1 - share)
    this.all = this.all.filter((l) => l === last || l.k)
    last.k = 1 - this.all.reduce((sum, l) => (l === last ? sum : sum + l.k), 0)
  }
  get lowest() {
    return Math.min(...this.all.map((l) => l.at))
  }
  tell(at: T.Vector4, k: T.Vector4) {
    // (The last first: it is the one nearest to them, `veilTurn`.)
    const all = this.all.toReversed()
    for (let i = 0; i < LEVELS; i++) at.setComponent(i, all[i]?.at ?? 0), k.setComponent(i, all[i]?.k ?? 0)
  }
}

export class Veil {
  /** Which building stands in each column: 0, none; or its place in `built`. */
  private at = new Uint8Array(SPAN * SPAN)
  /** How far each column is seen through, of how far its building is (0 to 255): one that comes to a building seen through already, or leaves it, does not do so at once. */
  private part = new Uint8Array(SPAN * SPAN)
  private isParting = false
  /** The two, column by column, as the shaders have them. */
  private told = new Uint8Array(SPAN * SPAN * 2)
  /** Which columns are of a way under the ground, and open to the sky. */
  private open = new Uint8Array(SPAN * SPAN)
  private buildings: (Building | null)[] = Array(BUILDINGS_MAX + 1).fill(null)
  private trees: (Tree | null)[] = Array(TREES_MAX).fill(null)
  private opened: (Opened | null)[] = Array(SHELTERS_MAX).fill(null)
  readonly uniforms = {
    veilAt: { value: new T.DataTexture(this.told, SPAN, SPAN, T.RGFormat) },
    veilOpen: { value: new T.DataTexture(this.open, SPAN, SPAN, T.RedFormat) },
    /** Each building: how far it is seen through, how high its foot is (of a way under the ground: the ground over it), how far the player is in it, and whether it is a way under the ground. */
    veilBuilt: { value: Array.from({ length: BUILDINGS_MAX + 1 }, () => new T.Vector4()) },
    /** Each tree: where, and how high its foot is; and how far it is seen through. */
    veilTrees: { value: Array.from({ length: TREES_MAX }, () => new T.Vector3()) },
    veilTreesK: { value: Array<number>(TREES_MAX).fill(0) },
    /** What the player stands in: the same. */
    veilOpened: { value: Array.from({ length: SHELTERS_MAX }, () => new T.Vector3()) },
    veilOpenedK: { value: Array<number>(SHELTERS_MAX).fill(0) },
    /** The player's middle. */
    veilMe: { value: new T.Vector3() },
    /** How high the floor they are on is, and the ceiling over it: the one now, and those it comes in place of (`Levels`), with how far each is it still. And how far there is a ceiling (0 to 1): under the open sky, in a way under the ground, all that is behind them is there. */
    veilFloor: { value: new T.Vector4() },
    veilFloorK: { value: new T.Vector4(1) },
    veilCeiling: { value: new T.Vector4() },
    veilCeilingK: { value: new T.Vector4(1) },
    veilRoof: { value: 0 },
    /** How much of what is seen through is left (0 to 1). */
    veilLeft: { value: 0 },
    /** Whether anything is seen through now (1), or nothing. */
    isVeilOn: { value: 0 },
  }
  /** The faces of what is cut: the walls' tops, and the sides of what stands against them. The land has none there, as they are not seen while it is whole. */
  readonly caps: T.Mesh<T.BufferGeometry, T.MeshLambertMaterial>
  private capped = ''
  private floor = new Levels()
  private ceiling = new Levels()
  private time = 0
  private lookedAt = -1
  private foot = 0
  private isStale = true
  /** Where the way under the ground that is seen into was found from; null while there is none. */
  private way: { x: number; z: number; d: T.Vector3 } | null = null
  /** How many times the land has changed. */
  private landAt = 0

  /** `toCamera`: the way to the camera, kept up to date by whose it is. */
  constructor(private toCamera: T.Vector3, grain: Grain = { value: new T.Vector2() }, lamps: LampUniforms | null = null) {
    this.uniforms.veilAt.value.wrapS = this.uniforms.veilAt.value.wrapT = T.RepeatWrapping
    this.uniforms.veilOpen.value.wrapS = this.uniforms.veilOpen.value.wrapT = T.RepeatWrapping
    this.caps = new T.Mesh(capsOf([0, 0, 0], [0, 1, 0], [CAP.all]), new T.MeshLambertMaterial({ color: CAP_COLOR }))
    this.caps.frustumCulled = false
    this.caps.receiveShadow = true
    this.caps.material.onBeforeCompile = (s) => {
      grained(s, grain, lamps)
      Object.assign(s.uniforms, { veilMe: this.uniforms.veilMe, veilWay: { value: toCamera } })
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float cap; varying float vCap; varying vec3 vPlace, vOut;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvCap = cap; vPlace = transformed; vOut = normal;')
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 veilMe, veilWay; varying float vCap; varying vec3 vPlace, vOut;').replace(
        '#include <color_fragment>',
        `if (vCap > .5) {
          vec2 n = vOut.xz * .02;
          if ((${isBefore('vPlace.xz + n')}) == (vCap > 1.5 && vCap < 2.5) || vCap > 2.5 && ${isBefore('vPlace.xz - n')}) discard;
        }`,
      )
    }
  }

  /** Whether anything is seen through now. */
  get isOn() {
    return [this.buildings, this.trees, this.opened].some((all) => all.some((v) => v && v.k > 0))
  }
  /** How far what stands on the roofs has sunk (ROOF_SINKS), told in one word: another once any of it is lower or higher. */
  get sunk() {
    return this.buildings.map((b, i) => (b && b.low === undefined ? `${i} ${b.columns[0]} ${b.k}` : '')).join()
  }
  /** Whether anything of a square of the land may be seen through now: the others need not be drawn for it. */
  isIn(square: number) {
    return this.buildings.some((b) => b && b.k > 0 && (b.squares ??= squaresOf(b.columns)).has(square)) || this.trees.some((t) => t && t.k > 0 && chunkOf(Math.floor(t.crown.at.x), Math.floor(t.crown.at.z)) === square) || this.opened.some((o) => o && o.k > 0 && chunkOf(Math.floor(o.shelter.x), Math.floor(o.shelter.z)) === square)
  }
  /** How much is left (0 to 1) of what is on a building's wall or roof at a place: it goes with the building as that is seen through. */
  leftAt(x: number, y: number, z: number) {
    let k = 0
    for (const [dx, dz] of [[0, 0], [ON_WALL, 0], [-ON_WALL, 0], [0, ON_WALL], [0, -ON_WALL]]) {
      const b = this.buildings[this.at[slotOf(Math.floor(x + dx), Math.floor(z + dz))]]
      if (b && y > b.foot + LEAST_H) k = Math.max(k, (b.k * this.part[slotOf(Math.floor(x + dx), Math.floor(z + dz))]) / 255)
    }
    return 1 - k
  }
  /** The land has changed: what stands on it is found again. */
  touch() {
    this.landAt++
    this.isStale = true
  }

  /** `me`: the player's feet, null while there is no one to see; `topAt`: how high the land stands in a column, without its trees; `ground`: how high the ground is where they are, whatever is dug there. */
  move(dt: number, speed: number, me: (Place & { isGrounded: boolean }) | null, right: T.Vector3, grid: Grid, topAt: (x: number, z: number) => number, crowns: () => Iterable<Crown>, shelters: () => Iterable<Shelter>, ground = 0) {
    this.time += dt
    if (me) {
      this.uniforms.veilMe.value.set(me.x, me.y + PLAYER_H / 2, me.z)
      if (me.isGrounded || Math.abs(me.y - this.foot) > 2) {
        if (Math.abs(me.y - this.foot) > 0.9) this.isStale = true
        this.foot = me.y
      }
      this.roof(dt, speed, this.ceilingOver(me, grid, this.isSunk(me, grid, ground)))
      if (this.time - this.lookedAt > LOOK_EVERY_S) {
        this.lookedAt = this.time
        this.look(me, this.toCamera, right, grid, topAt, crowns(), shelters(), ground)
      }
    }
    const ease = 1 - Math.exp(-dt * speed)
    const step = (v: Building | Tree | Opened) => {
      const to = me && this.time - v.seenAt < LINGER_S ? 1 : 0
      v.k += (to - v.k) * ease
      if (Math.abs(to - v.k) < 0.01) v.k = to
      return v.k
    }
    this.buildings.forEach((b, i) => {
      if (!b) return
      if (!step(b)) this.drop(i)
      const isInside = b.low !== undefined || (!!me && this.isAbout(i, me))
      b.inside += ((isInside ? 1 : 0) - b.inside) * ease
      if (Math.abs((isInside ? 1 : 0) - b.inside) < 0.01) b.inside = isInside ? 1 : 0
      this.uniforms.veilBuilt.value[i].set(b.k, b.foot, b.inside, b.low === undefined ? 0 : 1)
    })
    this.partAll(dt * speed)
    this.cap(grid, topAt)
    this.trees.forEach((t, i) => {
      if (!t) return
      if (!step(t)) this.trees[i] = null
      this.uniforms.veilTreesK.value[i] = t.k
      const { at, up } = t.crown
      this.uniforms.veilTrees.value[i].set(at.x, at.z, at.y - up * 1.5)
    })
    this.opened.forEach((o, i) => {
      if (!o) return
      if (!step(o)) this.opened[i] = null
      this.uniforms.veilOpenedK.value[i] = o.k
      this.uniforms.veilOpened.value[i].set(o.shelter.x, o.shelter.z, o.shelter.y)
    })
    this.uniforms.isVeilOn.value = this.isOn ? 1 : 0
  }

  /** Makes the faces of what is cut, when that, or how high it is cut, has changed. */
  private cap(grid: Grid, topAt: (x: number, z: number) => number) {
    // (From one to the next: no higher than what is all there.)
    const [floor, ceiling, over] = [this.floor.lowest, this.ceiling.lowest, this.uniforms.veilRoof.value]
    const now = this.buildings.map((b, i) => b && `${i} ${b.columns[0]} ${b.columns.length} ${b.foot} ${b.inside && b.inside < 1} ${b.inside ? `${floor} ${over > 0 && ceiling}` : ''}`).join() + this.landAt
    if (now === this.capped) return
    this.capped = now
    const at: number[] = []
    const normal: number[] = []
    const cap: number[] = []
    const face = (corners: number[], nx: number, ny: number, nz: number, which: number) => {
      for (const i of [0, 1, 2, 2, 1, 3]) at.push(...corners.slice(i * 3, i * 3 + 3)), normal.push(nx, ny, nz), cap.push(which)
    }
    const isSolid = (x: number, y: number, z: number) => heightOf(grid.get(x, Math.floor(y), z)) > y - Math.floor(y)
    /** The side of the column next to (x, z), toward it, from one height to another: where both are solid. */
    const side = (x: number, z: number, dx: number, dz: number, from: number, to: number, which: number) => {
      for (let y = Math.floor(from); y < to; y++) {
        const low = Math.max(from, y)
        const high = Math.min(to, y + heightOf(grid.get(x + dx, y, z + dz)))
        if (high <= low || !isSolid(x, low, z)) continue
        const [px, pz] = [x + (dx > 0 ? 1 : 0), z + (dz > 0 ? 1 : 0)]
        // (From the left to the right of whoever sees it.)
        const [ax, az, bx, bz] = dx ? [px, z + (dx > 0 ? 0 : 1), px, z + (dx > 0 ? 1 : 0)] : [x + (dz > 0 ? 1 : 0), pz, x + (dz > 0 ? 0 : 1), pz]
        face([ax, high, az, ax, low, az, bx, high, bz, bx, low, bz], -dx, 0, -dz, which)
      }
    }
    this.buildings.forEach((b, i) => {
      if (!b) return
      const cuts = [...(b.inside < 1 ? [[b.foot + CUT.foot, CAP.all]] : []), ...(b.inside ? [[floor + CUT.floor, CAP.before]] : []), ...(b.inside && over > 0 ? [[ceiling + CUT.ceiling, CAP.behind]] : [])]
      for (const c of b.columns) {
        const [x, z] = columnAt(c)
        // (Under all of a way: where the land has no face, between a wall and the cells behind it, it is of what is cut.)
        if (b.low !== undefined) face([x, b.low - 0.5, z, x, b.low - 0.5, z + 1, x + 1, b.low - 0.5, z, x + 1, b.low - 0.5, z + 1], 0, 1, 0, CAP.all)
        for (const [y, which] of cuts) {
          if (which === CAP.before) {
            // (Most have only air from the floor to the ceiling.)
            let isOpen = true
            const top = b.low === undefined ? ceiling : Math.max(topAt(x, z), over > 0 ? ceiling : 0)
            for (let h = Math.floor(y); isOpen && h < top; h++) isOpen = !isSolid(x, Math.max(h, y), z)
            if (isOpen) continue
          }
          // (A floor is not a wall, wherever in it the cut goes, as it does from the stairs: there is room under it.)
          if (isSolid(x, y, z) && isSolid(x, y - FLOOR_T, z)) face([x, y, z, x, y, z + 1, x + 1, y, z, x + 1, y, z + 1], 0, 1, 0, which)
          for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]])
            if (this.at[slotOf(x + dx, z + dz)] !== i) side(x, z, dx, dz, y, topAt(x + dx, z + dz), which)
            else if (which === CAP.before) side(x, z, dx, dz, y, over > 0 ? ceiling : HEIGHT, CAP.between)
        }
      }
    })
    // (With nothing to see it is still drawn, a point.)
    if (!at.length) face(Array<number>(12).fill(0), 0, 1, 0, CAP.all)
    this.caps.geometry.dispose()
    this.caps.geometry = capsOf(at, normal, cap)
  }

  /** Whether they are in a way under the ground that was made with the land, and not in a hole someone dug. */
  private isSunk(me: Place, grid: Grid, ground: number) {
    return ground - this.foot > SUNK_H && toneOf(grid.get(Math.floor(me.x), Math.ceil(this.foot) - 1, Math.floor(me.z))) > 0
  }
  /** The ceiling over them is so high now; null: there is none, and what is over it comes back. The next one is where it is at once, if nothing is cut by the last any more. */
  private roof(dt: number, speed: number, ceiling: number | null) {
    const { veilFloor, veilFloorK, veilCeiling, veilCeilingK, veilRoof } = this.uniforms
    const share = this.isOn ? 1 - Math.exp(-dt * speed) : 1
    this.floor.go(this.foot, share)
    if (ceiling !== null) this.ceiling.go(ceiling, veilRoof.value ? share : 1)
    this.floor.tell(veilFloor.value, veilFloorK.value)
    this.ceiling.tell(veilCeiling.value, veilCeilingK.value)
    const to = ceiling === null ? 0 : 1
    veilRoof.value += (to - veilRoof.value) * share
    if (Math.abs(to - veilRoof.value) < 0.01) veilRoof.value = to
  }
  /** (In a way under the ground, where it is open to the sky, there is none: what is behind them is all there.) */
  private ceilingOver(me: Place, grid: Grid, isSunk: boolean) {
    const most = this.foot + STOREY_H
    for (let y = Math.floor(this.foot + PLAYER_H); y < Math.min(HEIGHT, most); y++) {
      const cell = grid.get(Math.floor(me.x), y, Math.floor(me.z))
      if (heightOf(cell) && !isGrowth(kindOf(cell))) return y
    }
    return isSunk ? null : most
  }

  private look(me: Place, d: T.Vector3, right: T.Vector3, grid: Grid, topAt: (x: number, z: number) => number, crowns: Iterable<Crown>, shelters: Iterable<Shelter>, ground: number) {
    // (From the bottom of a pit all the ground stands over them: it is no building, nor are the buildings on it one with it.)
    const least = Math.max(this.foot, ground) + LEAST_H
    const isSunk = this.isSunk(me, grid, ground)
    if (this.way && (!isSunk || Math.hypot(me.x - this.way.x, me.z - this.way.z) > WAY_AGAIN || this.way.d.dot(d) < WAY_TURN)) this.isStale = true
    const was: Was | null = this.isStale ? { at: this.at.slice(), part: this.part.slice(), buildings: [...this.buildings] } : null
    if (was) this.at.fill(0), this.buildings.fill(null)
    if (was) this.way = null
    this.isStale = false
    // (In such a way they see into it all along, whether or not something is before them just there: it would shut and open again at each gap.)
    if (isSunk) this.seeWay(me, d, ground, grid, was)
    const points = POINTS.map(([y, side]) => ({ x: me.x + right.x * side, y: me.y + y, z: me.z + right.z * side }))
    points.forEach((p, i) => {
      // (Their knees and shoulders may be behind something, and they are seen.)
      const isMain = i < 2
      grid.hit(p.x + d.x * 0.45, p.y + d.y * 0.45, p.z + d.z * 0.45, d.x, d.y, d.z, SIGHT, undefined, ({ x, y, z }) => {
        const kind = kindOf(grid.get(x, y, z))
        if (isGrowth(kind) && !isCar(kind) && !isPlane(kind)) return false
        if (isCar(kind) || isPlane(kind) || kind === 'dirt' || kind === 'sand' || topAt(x, z) < least) return false
        this.see(x, z, least, me, grid, topAt, was)
        return false
      })
      // (What a finely drawn wall goes up over its roof is not in the cells: met by looking so much lower.)
      if (isMain)
        grid.hit(p.x + d.x * 0.45, p.y + d.y * 0.45 - OVER_ROOF_H, p.z + d.z * 0.45, d.x, d.y, d.z, SIGHT, undefined, ({ x, y, z }) => {
          if (!toneOf(grid.get(x, y, z)) || grid.get(x, y + 1, z) || topAt(x, z) < least) return false
          this.see(x, z, least, me, grid, topAt, was)
          return false
        })
    })
    for (const crown of crowns)
      if (points.slice(0, 2).some((p) => isUnder(crown, p, d))) {
        const same = this.trees.find((t) => t?.crown.at.equals(crown.at))
        if (same) same.seenAt = this.time
        else {
          const i = this.trees.indexOf(null)
          if (i >= 0) this.trees[i] = { crown, k: 0, seenAt: this.time }
        }
      }
    for (const shelter of shelters)
      if (isUnderRoof(shelter, me)) {
        const same = this.opened.find((o) => o?.shelter.x === shelter.x && o.shelter.z === shelter.z)
        if (same) same.seenAt = this.time
        else {
          const i = this.opened.indexOf(null)
          if (i >= 0) this.opened[i] = { shelter, k: 0, seenAt: this.time }
        }
      }
    // (Those not before the player any more go on closing.)
    was?.buildings.forEach((b) => {
      if (!b?.k) return
      const isFree = (c: number) => !this.at[slotOf(...columnAt(c))]
      const next = this.buildings.findIndex((n) => n?.after === b)
      if (next > 0) {
        const n = this.buildings[next]!
        const left = b.columns.filter(isFree)
        n.leaving = new Set(left)
        for (const c of left) this.part[slotOf(...columnAt(c))] *= Math.min(1, b.k / (n.k || 1))
        n.columns.push(...left)
        n.after = undefined
        return this.fill(next, left)
      }
      const i = this.buildings.indexOf(null, 1)
      const columns = b.columns.filter(isFree)
      if (i < 0 || !columns.length) return
      this.buildings[i] = { ...b, columns, squares: undefined, after: undefined }
      this.fill(i, columns)
    })
  }
  /** How high the floor at the foot of a building is: the lowest there is room to stand on, in most of it. */
  private floorOf({ columns, foot }: { columns: number[]; foot: number }, grid: Grid) {
    const floors: number[] = []
    for (let i = 0; i < columns.length; i += Math.ceil(columns.length / 60)) {
      const [x, z] = columnAt(columns[i])
      for (let y = Math.max(1, Math.floor(foot) - 1); y < foot + 6; y++) {
        const h = heightOf(grid.get(x, y - 1, z))
        if (!h || heightOf(grid.get(x, y, z)) || heightOf(grid.get(x, y + 1, z))) continue
        floors.push(y - 1 + h)
        break
      }
    }
    floors.sort((a, b) => a - b)
    return floors.length ? Math.max(foot, floors[floors.length >> 1]) : foot
  }
  private see(x: number, z: number, least: number, me: Place, grid: Grid, topAt: (x: number, z: number) => number, was: Was | null) {
    const here = this.buildings[this.at[slotOf(x, z)]]
    if (here) return void (here.seenAt = this.time)
    const i = this.buildings.indexOf(null, 1)
    if (i < 0) return
    const found = buildingAt(topAt, x, z, least, me)
    const { columns } = found
    // (What of it is lower than their feet hides nothing of them: it stays.)
    const after = this.afterOf(columns, was)
    this.buildings[i] = { columns, foot: this.floorOf({ columns, foot: Math.max(found.foot, this.foot) }, grid), k: 0, inside: 0, seenAt: this.time, after }
    this.begin(i, was)
    this.buildings[i]!.inside = after?.inside ?? (this.isAbout(i, me) ? 1 : 0)
  }
  /** Whether the player is in a building: in a column of it, or with it on every side, as on the stairs up through a floor of it. */
  private isAbout(i: number, me: Place) {
    const [x, z] = [Math.floor(me.x), Math.floor(me.z)]
    const isIts = (dx: number, dz: number) => this.at[slotOf(x + dx, z + dz)] === i
    return isIts(0, 0) || [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => { for (let n = 1; n <= WELL; n++) if (isIts(dx * n, dz * n)) return true; return false })
  }
  /** Sees into the way under the ground they are in: from its floor up before them, and from its ceiling up behind. */
  private seeWay(me: Place, d: T.Vector3, ground: number, grid: Grid, was: Was | null) {
    const slot = slotOf(Math.floor(me.x), Math.floor(me.z))
    const here = this.buildings[this.at[slot]]
    if (here) return void (here.seenAt = this.time)
    const i = this.buildings.indexOf(null, 1)
    if (i < 0) return
    this.way = { x: me.x, z: me.z, d: d.clone() }
    const { columns, open, low } = wayAt(grid, me, this.foot, ground, d)
    this.open.fill(0)
    for (const c of open) this.open[slotOf(...columnAt(c))] = 255
    this.uniforms.veilOpen.value.needsUpdate = true
    const after = this.afterOf(columns, was)
    this.buildings[i] = { columns, foot: ground, k: 0, inside: 1, seenAt: this.time, low, after }
    this.begin(i, was)
  }
  /** Which of those there were, all found again now, these columns were of. */
  private afterOf(columns: readonly number[], was: Was | null) {
    for (const c of was ? columns : []) {
      const b = was!.buildings[was!.at[slotOf(...columnAt(c))]]
      if (b && !this.buildings.some((n) => n?.after === b)) return b
    }
  }
  /** A building is new: each of its columns is seen through as far as it was, of whichever it was, and goes on from there. */
  private begin(i: number, was: Was | null) {
    const b = this.buildings[i]!
    const { at, part, buildings }: Was = was ?? { at: this.at, part: this.part, buildings: this.buildings }
    const slots = b.columns.map((c) => slotOf(...columnAt(c)))
    const gone = slots.map((slot) => ((buildings[at[slot]]?.k ?? 0) * part[slot]) / 255)
    b.k = gone.reduce((most, k) => Math.max(most, k), 0)
    slots.forEach((slot, n) => (this.part[slot] = b.k ? Math.round((gone[n] / b.k) * 255) : 255))
    this.fill(i, b.columns)
  }
  private fill(i: number, columns: readonly number[]) {
    for (const c of columns) this.at[slotOf(...columnAt(c))] = i
    this.isParting = true
  }
  private drop(i: number) {
    for (const c of this.buildings[i]!.columns) if (this.at[slotOf(...columnAt(c))] === i) this.at[slotOf(...columnAt(c))] = 0
    this.buildings[i] = null
    this.isParting = true
  }
  /** The columns new to what is seen through, or no more of it, a step (0 to 1) on their way. */
  private partAll(step: number) {
    if (!this.isParting) return
    this.isParting = false
    const by = Math.max(1, Math.round(step * PART_K * 255))
    this.buildings.forEach((b, i) => {
      if (!b) return
      let isLeft = false
      for (const c of b.columns) {
        const slot = slotOf(...columnAt(c))
        if (this.at[slot] !== i) continue
        const to = b.leaving?.has(c) ? 0 : 255
        const now = this.part[slot]
        if (now !== to) this.part[slot] = to ? Math.min(255, now + by) : Math.max(0, now - by)
        if (this.part[slot] !== to) this.isParting = true
        else if (!to) (this.at[slot] = 0), (isLeft = true)
      }
      if (!isLeft) return
      b.columns = b.columns.filter((c) => !b.leaving!.has(c) || this.at[slotOf(...columnAt(c))] === i)
      b.squares = undefined
    })
    for (let s = 0; s < this.at.length; s++) (this.told[s * 2] = this.at[s]), (this.told[s * 2 + 1] = this.part[s])
    this.uniforms.veilAt.value.needsUpdate = true
  }
}

const slotOf = (x: number, z: number) => (z & (SPAN - 1)) * SPAN + (x & (SPAN - 1))

/** Whether a tree's crown is met on the way from a point to the camera. */
export function isUnder({ at, r, up }: Crown, p: Place, d: Place) {
  const [dx, dz] = [at.x - p.x, at.z - p.z]
  if (Math.abs(dx) > SIGHT || Math.abs(dz) > SIGHT) return false
  // (As if the crown were a ball: heights by as much as it is taller than wide.)
  const k = r / up
  const [ax, ay, az] = [d.x, d.y * k, d.z]
  const dy = (at.y - p.y) * k
  const along = (dx * ax + dy * ay + dz * az) / (ax * ax + ay * ay + az * az)
  return along > 0 && Math.hypot(dx - along * ax, dy - along * ay, dz - along * az) < r
}

/** How far in from the face of a way's wall its own cells are sure to be. */
const WALL_IN = 0.6
/** How far what stands out from a wall reaches from its cells. */
const OUT = 1.45

/** How much of what is over a player's ceiling is left, of what is left of the rest: they are in the middle of it. */
const OVERHEAD_K = 0.45
/**
 * A floor or a ceiling that is another height is so from the player outward, a column at a time, and never all of it by
 * halves: over the one in sight there is another, seen through, and one picture keeps only the nearest of the two, so
 * that a floor but a little gone would be gone. `veilTurn`: when it is a column's turn (0 to 1), so far off by half the
 * way (units), and as much of the land in each moment as in the last.
 */
const TURN_HALF = 12
const LEVEL_PARS = /* glsl */ `
float veilTurn(vec2 place) { vec2 to = floor(place) + .5 - veilMe.xz; float far = dot(to, to); return far / (far + ${(TURN_HALF ** 2).toFixed(1)}); }
float veilLevel(vec4 at, vec4 k, float turn) { return turn < k.x ? at.x : turn < k.x + k.y ? at.y : turn < k.x + k.y + k.z ? at.z : k.w > 0. ? at.w : k.z > 0. ? at.z : k.y > 0. ? at.y : at.x; }`
/** How far what is at a place (`y`: how high) of a building `b` is seen through, that is `gone` so far: all of it over its foot; or, for a player in it, what is before them from their floor up, and all over their ceiling. */
const cutAt = (place: string, y: string, floor: number, ceiling: number) => `float turn = veilTurn(${place});
    float about = max(${y} > veilLevel(veilFloor, veilFloorK, turn) + ${floor.toFixed(2)} ? ${beforeBy(place)} : 0., turn < veilRoof && ${y} > veilLevel(veilCeiling, veilCeilingK, turn) + ${ceiling.toFixed(2)} ? 1. : 0.);
    veiled = gone * mix(${y} > b.y + ${CUT.foot} ? 1. : 0., about, b.z) * (1. - veilLeft * mix(1., ${OVERHEAD_K}, b.z));`

/**
 * In a material of the land's: `veiled`, how far what is met here is seen through. It is drawn apart from the rest
 * (`isVeil`), over which the finished picture lays it (stage.ts).
 */
export const VEIL_PARS = /* glsl */ `
uniform sampler2D veilAt, veilOpen; uniform vec4 veilBuilt[${BUILDINGS_MAX + 1}]; uniform vec4 veilFloor, veilFloorK, veilCeiling, veilCeilingK; uniform float veilRoof; uniform vec3 veilMe, veilWay; uniform vec3 veilTrees[${TREES_MAX}]; uniform float veilTreesK[${TREES_MAX}], isVeil, isVeilOn, veilLeft;
uniform vec3 veilOpened[${SHELTERS_MAX}]; uniform float veilOpenedK[${SHELTERS_MAX}];
${LEVEL_PARS}
float veiled = 0.;`
/** For the shadow of the land: what stands on a roof sinks into the building as that is seen through, and its shadow with it. (Straight down, so that a corner of it past the roof's edge draws nothing out over the ground.) */
export const ROOF_SINKS_PARS = `attribute vec3 soil; uniform sampler2D veilAt; uniform vec4 veilBuilt[${BUILDINGS_MAX + 1}];`
export const ROOF_SINKS = /* glsl */ `
if (soil.z > .5) {
  vec4 b = veilBuilt[int(texture2D(veilAt, (modelMatrix * vec4(transformed, 1.)).xz / ${SPAN.toFixed(1)}).r * 255. + .5)];
  if (b.w < .5) transformed.y -= b.x * ${SINK_H.toFixed(1)};
}`
/** `hasTrees`: trees' trunks and limbs are in it, and what else stands as one, each point with the cell that is in (`vStem`): of a tree, all is seen through or nothing; and of what stands by a building, or in it, all goes with that or nothing. */
export const veilIn = (hasTrees: boolean) => /* glsl */ `
// (Nothing seen through: nothing to ask.)
if (isVeilOn > .5) {
  vec3 n = normalize((vec4(vNormal, 0.) * viewMatrix).xyz);
  vec2 of = ${hasTrees ? 'vStem.x > -32000. ? vStem + .5 : ' : ''}vPlace.xz - n.xz * .02;
  int i = int(texture2D(veilAt, of / ${SPAN.toFixed(1)}).r * 255. + .5);
  ${hasTrees ? '' : 'bool isOnRoof = i > 0 && vSoil.z > .5;'}
  ${hasTrees ? '' : `// (What a wall has standing out from its cells, a balcony or an awning, is of the building it is on.)
  for (int j = 0; j < 8 && i == 0; j++) {
    vec2 by = of + ${OUT} * vec2(cos(float(j) * .7854), sin(float(j) * .7854));
    int near = int(texture2D(veilAt, by / ${SPAN.toFixed(1)}).r * 255. + .5);
    if (near > 0 && vPlace.y > veilBuilt[near].y + ${CUT.out}) i = near, of = by;
  }`}
  ${hasTrees ? '' : `// (The walls of a way under the ground stand up to half a cell before their cells, over its floor: they are of the ground behind them.)
  if (i > 0 && veilBuilt[i].w > .5) {
    if (vPlace.y > veilBuilt[i].y - .4 && texture2D(veilOpen, of / ${SPAN.toFixed(1)}).r > .5) {
      // (So are the edge of the ground there, and the rail along it.)
      for (int j = 0; j < 4; j++) {
        vec2 by = of + ${WALL_IN} * vec2(j < 2 ? float(j * 2 - 1) : 0., j < 2 ? 0. : float(j * 2 - 5));
        if (int(texture2D(veilAt, by / ${SPAN.toFixed(1)}).r * 255. + .5) == 0) i = 0;
      }
    } else if (abs(n.y) < .1) {
      of = vPlace.xz - n.xz * ${WALL_IN};
      i = int(texture2D(veilAt, of / ${SPAN.toFixed(1)}).r * 255. + .5);
    }
  }`}
  if (i > 0) {
    vec4 b = veilBuilt[i];
    float gone = b.x * texture2D(veilAt, of / ${SPAN.toFixed(1)}).g;
    ${cutAt('of', 'vPlace.y', hasTrees ? THING_FLOOR : CUT.floor, CUT.ceiling)}
    ${hasTrees ? '' : `// (What stands on its roof goes altogether, a grain at a time: it tells nothing of the building, and dark on a light roof it would hide more than all the rest.)
    if (isOnRoof && veiled > 0. && fract(52.9829 * fract(dot(floor(gl_FragCoord.xy), vec2(.06711, .00584)))) < gone) discard;`}
  }
  ${hasTrees ? `for (int j = 0; j < ${TREES_MAX}; j++) if (veilTreesK[j] > 0. && vPlace.y > veilTrees[j].z + .05 && distance(vStem + .5, veilTrees[j].xy) < .1) veiled = max(veiled, veilTreesK[j] * (1. - veilLeft));
  for (int j = 0; j < ${SHELTERS_MAX}; j++) if (veilOpenedK[j] > 0. && distance(vStem + .5, veilOpened[j].xy) < .1) {
    float high = vPlace.y - veilOpened[j].z;
    if (high > ${OPENED.from.toFixed(2)} || high > ${OPENED.sill.toFixed(2)} && dot(vPlace.xz - veilMe.xz, veilWay.xz) > 0.) veiled = max(veiled, veilOpenedK[j] * (1. - veilLeft * ${OVERHEAD_K}));
  }` : ''}
  if ((veiled > 0.) != (isVeil > .5)) discard;
}`
/** The same for the leaves (foliage.ts), each asked once: by the tree it is on, all of it. Those not in what is drawn now are put out of the picture. */
export const VEIL_LEAVES = {
  pars: /* glsl */ `
uniform sampler2D veilAt; uniform vec4 veilBuilt[${BUILDINGS_MAX + 1}]; uniform vec4 veilFloor, veilFloorK, veilCeiling, veilCeilingK; uniform float veilRoof; uniform vec3 veilMe, veilWay; uniform vec3 veilTrees[${TREES_MAX}]; uniform float veilTreesK[${TREES_MAX}], isVeil, veilLeft;
${LEVEL_PARS}
varying float vVeiled;`,
  main: /* glsl */ `
{
  float veiled = 0.;
  int i = int(texture2D(veilAt, root.xy / ${SPAN.toFixed(1)}).r * 255. + .5);
  if (i > 0) {
    vec4 b = veilBuilt[i];
    float gone = b.x * texture2D(veilAt, root.xy / ${SPAN.toFixed(1)}).g;
    ${cutAt('root.xy', 'root.z', CUT.floor, -0.5)}
  }
  for (int j = 0; j < ${TREES_MAX}; j++) if (veilTreesK[j] > 0. && distance(root.xy, veilTrees[j].xy) < .1) veiled = max(veiled, veilTreesK[j] * (1. - veilLeft));
  vVeiled = veiled;
  if ((veiled > 0.) != (isVeil > .5)) gl_Position = vec4(2., 2., 2., 1.);
}`,
}
