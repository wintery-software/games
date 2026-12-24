// The player's map (components/WeatMap.tsx), and the dev panel's: the whole area seen from straight above, a pixel to a
// cell, as it is now, or as it was last known to be: what players have built and dug is on it, once the page has heard
// of it. Under it lies a picture of each part of the land as it was made (scripts/weat-pictures.mjs); over that only the
// squares that have changed are drawn, each again as it changes. (All of them are, till the picture has come.)

import { FENCE_LINES } from './allianceBase'
import { LINES } from './fences'
import { CHUNK, chunkOf, cornerOf, HEIGHT, inChunk, LAND_PARTS, PART_SIZE, PART_SQUARES, partAt, SQUARES, squaresRound } from './grid'
import { isCar, isMaterial, isPlane, isTree, kindOf, treeOf } from './kinds'
import { turned } from './geo'
import type { Line } from './land'
import { TONES } from './model'
import { farTone } from './tiles'
import { FIRST_WAY } from './turning'

type Tone = readonly number[]
const LEAF: Tone = [75, 125, 55]
const CAR: Tone = [214, 219, 222]
const PLANE: Tone = [240, 242, 243]
const OTHER: Tone = [111, 123, 134]
const RAIL: Tone = [92, 80, 72]
const FENCE: Tone = [58, 64, 70]
/** What stands so much over what is beside it (cells) has an edge there, so dark. */
const EDGE_H = 2
const EDGE = 0.62
/** The widest crown there is (cells): no tree farther off reaches into a square. */
const TREE_R = 8

const rgb = (h: string): Tone => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

function toneOf(cell: number): Tone {
  const kind = kindOf(cell)
  if (isCar(kind)) return CAR
  if (isPlane(kind)) return PLANE
  return farTone(cell) ?? (isMaterial(kind) ? rgb(TONES[kind][0]) : OTHER)
}

/** The cells of a square that a fence goes through, by its lines, for they are in none of its cells (z · CHUNK + x). */
let fences: Map<number, Set<number>> | null = null
function fencesIn(c: number) {
  if (!fences) {
    fences = new Map()
    for (const [, line] of [...LINES, ...FENCE_LINES])
      for (let i = 1; i < line.length; i++) {
        const [[ax, az], [bx, bz]] = [line[i - 1], line[i]]
        const n = Math.ceil(Math.max(Math.abs(bx - ax), Math.abs(bz - az)))
        for (let k = 0; k <= n; k++) {
          const [x, z] = [Math.floor(ax + ((bx - ax) * k) / n), Math.floor(az + ((bz - az) * k) / n)]
          const c = chunkOf(x, z)
          ;(fences.get(c) ?? fences.set(c, new Set()).get(c)!).add((z & (CHUNK - 1)) * CHUNK + (x & (CHUNK - 1)))
        }
      }
  }
  return fences.get(c) ?? []
}

type Tree = { x: number; z: number; /** How wide, and how high its top is. */ r: number; top: number }

export class LandMap {
  /** One more with each square drawn: whoever shows the map draws it again. */
  version = 0
  /** Of each part of the land, once a square of it has been read. */
  private parts: ({ tones: Uint8Array; heights: Uint8Array } | null)[] = LAND_PARTS.map(() => null)
  private trees: (Tree[] | null)[] = Array(SQUARES).fill(null)
  /** What has changed, and what it takes to draw that; and what is only to be drawn where there is no picture of it. */
  private stale = new Set<number>()
  private rest = new Set<number>()
  private drawn = new Set<number>()
  private pixels = new Uint8ClampedArray(CHUNK * CHUNK * 4)

  /** `cellsOf`: a square's cells as they are known; null: not at all. `put`: a square's picture (red, green, blue, alpha; by z, then x), to go at (x, z) of a part of the land. `isPictured`: whether a part's picture has come. */
  constructor(
    private cellsOf: (c: number) => Uint16Array | null,
    private linesOf: (c: number) => Line[],
    private put: (pixels: Uint8ClampedArray<ArrayBuffer>, part: number, x: number, z: number) => void,
    private isPictured: (part: number) => boolean = () => false,
  ) {}

  /** All of it anew, from (x, z) outward. */
  touchAll(x: number, z: number) {
    this.trees.fill(null)
    for (const c of this.drawn) this.touchSquare(c)
    this.touchNew(x, z)
  }
  /** What has not been read yet, from (x, z) outward. */
  touchNew(x: number, z: number) {
    const far = (c: number) => {
      const [cx, cz] = cornerOf(c)
      return Math.hypot(cx + CHUNK / 2 - x, cz + CHUNK / 2 - z)
    }
    // (Of the parts about there: of none farther off are the squares here.)
    const about = LAND_PARTS.flatMap(([x0, z0], i) => (Math.hypot(Math.max(x0 - x, 0, x - x0 - PART_SIZE), Math.max(z0 - z, 0, z - z0 - PART_SIZE)) < PART_SIZE ? [i] : []))
    const squares = about.flatMap((i) => Array.from({ length: PART_SQUARES }, (_, n) => i * PART_SQUARES + n)).filter((c) => !this.trees[c])
    this.rest = new Set(squares.map((c) => [c, far(c)] as const).sort((a, b) => a[1] - b[1]).map(([c]) => c))
  }
  /** What is at (x, z) has changed. */
  touch(x: number, z: number) {
    this.touchSquare(chunkOf(x, z))
  }
  touchSquare(c: number) {
    this.stale.add(c)
    // (Its neighbours are drawn with it, and they need theirs.)
    for (const near of squaresRound(c, 2)) if (!this.trees[near]) this.stale.add(near)
  }
  /** Draws what has changed, for so long at most (ms). */
  renew(most: number) {
    const until = performance.now() + most
    for (const some of [this.stale, this.rest])
      for (const c of some) {
        some.delete(c)
        if (some === this.rest && (this.trees[c] || this.isPictured(Math.floor(c / PART_SQUARES)))) continue
        if (!this.read(c)) continue
        // (A square's edges and its trees' shade are its neighbours' too: it is drawn once they are all known.)
        for (const near of squaresRound(c)) if (squaresRound(near).every((q) => this.trees[q])) this.draw(near)
        if (performance.now() > until) return
      }
  }

  private at(x: number, z: number) {
    const part = partAt(x, z)
    return { part, i: part < 0 ? 0 : (z - LAND_PARTS[part][1]) * PART_SIZE + x - LAND_PARTS[part][0] }
  }
  /** Whether there was anything to read. */
  private read(c: number) {
    const cells = this.cellsOf(c)
    if (!cells) return false
    const [x0, z0] = cornerOf(c)
    const { part, i } = this.at(x0, z0)
    const { tones, heights } = (this.parts[part] ??= { tones: new Uint8Array(PART_SIZE * PART_SIZE * 3), heights: new Uint8Array(PART_SIZE * PART_SIZE) })
    const trees: Tree[] = []
    for (let x = 0; x < CHUNK; x++)
      for (let z = 0; z < CHUNK; z++) {
        const column = inChunk(x, 0, z)
        let tone = OTHER
        let y = HEIGHT - 1
        for (; y >= 0; y--) {
          const cell = cells[column + y]
          if (!cell) continue
          const kind = kindOf(cell)
          if (isTree(kind)) {
            const { h, r } = treeOf(cell)
            trees.push({ x: x0 + x + 0.5, z: z0 + z + 0.5, r: h ? r : 1, top: y + (h || 3) })
            continue
          }
          tone = toneOf(cell)
          break
        }
        const at = i + z * PART_SIZE + x
        tones.set(tone, at * 3)
        heights[at] = Math.max(y, 0)
      }
    this.trees[c] = trees
    return true
  }

  private draw(c: number) {
    const [x0, z0] = cornerOf(c)
    const { pixels } = this
    const { part, i: first } = this.at(x0, z0)
    const { tones, heights } = this.parts[part]!
    const heightAt = (x: number, z: number) => {
      if (x >= x0 && z >= z0 && x < x0 + CHUNK && z < z0 + CHUNK) return heights[first + (z - z0) * PART_SIZE + x - x0]
      const { part, i } = this.at(x, z)
      return part < 0 ? HEIGHT : this.parts[part]!.heights[i]
    }
    const mix = (x: number, z: number, tone: Tone, k: number) => {
      const i = (z * CHUNK + x) * 4
      for (let q = 0; q < 3; q++) pixels[i + q] += (tone[q] - pixels[i + q]) * k
    }
    for (let z = 0; z < CHUNK; z++)
      for (let x = 0; x < CHUNK; x++) {
        const [wx, wz] = [x0 + x, z0 + z]
        const at = (first + z * PART_SIZE + x) * 3
        const low = heightAt(wx, wz) - EDGE_H
        const k = heightAt(wx - 1, wz) <= low || heightAt(wx + 1, wz) <= low || heightAt(wx, wz - 1) <= low || heightAt(wx, wz + 1) <= low ? EDGE : 1
        const i = (z * CHUNK + x) * 4
        for (let q = 0; q < 3; q++) pixels[i + q] = tones[at + q] * k
        pixels[i + 3] = 255
      }
    for (const l of this.linesOf(c)) if (l.kind === 'rail') mix(Math.min(CHUNK - 1, Math.floor((l.x0 + l.x1) / 2)), Math.min(CHUNK - 1, Math.floor((l.z0 + l.z1) / 2)), RAIL, 0.7)
    for (const i of fencesIn(c)) mix(i % CHUNK, Math.floor(i / CHUNK), FENCE, 0.75)
    for (const near of squaresRound(c))
      for (const t of this.trees[near]!) {
        if (t.x + TREE_R < x0 || t.x - TREE_R > x0 + CHUNK || t.z + TREE_R < z0 || t.z - TREE_R > z0 + CHUNK) continue
        for (let z = Math.max(0, Math.floor(t.z - t.r - z0)); z < Math.min(CHUNK, t.z + t.r - z0); z++)
          for (let x = Math.max(0, Math.floor(t.x - t.r - x0)); x < Math.min(CHUNK, t.x + t.r - x0); x++) {
            const far = Math.hypot(x0 + x + 0.5 - t.x, z0 + z + 0.5 - t.z)
            if (far > t.r || heightAt(x0 + x, z0 + z) >= t.top) continue
            // (Its rim is darker, so that one is told from the next.)
            mix(x, z, LEAF, 1)
            if (far > t.r - 1 && t.r > 1.5) for (let q = 0; q < 3; q++) pixels[(z * CHUNK + x) * 4 + q] *= 0.86
          }
      }
    this.drawn.add(c)
    this.put(pixels as Uint8ClampedArray<ArrayBuffer>, part, x0 - LAND_PARTS[part][0], z0 - LAND_PARTS[part][1])
    this.version++
  }
}

// ── As it is shown ──
//
// Turned so far, the way a clock goes (rad): the small map as the game's own picture is, so that up on it is up on the
// screen; the whole one with north up.

const NORTH = turned(0, -1)
/** How far the whole map is turned: north is up on it. */
export const NORTH_UP = -Math.atan2(NORTH[0], -NORTH[1])
/** How far the camera is turned (turning.ts) with north up in the picture. */
export const NORTH_TURN = NORTH_UP - FIRST_WAY
/** How far the small one is, the camera having been turned so far. */
export const mapTurnOf = (cameraTurn: number) => Math.PI / 4 + cameraTurn
/** So far along x and z, on a map turned so: right and down. And back. */
export const toMap = (x: number, z: number, turn: number): [right: number, down: number] => [x * Math.cos(turn) - z * Math.sin(turn), x * Math.sin(turn) + z * Math.cos(turn)]
export const fromMap = (right: number, down: number, turn: number): [x: number, z: number] => toMap(right, down, -turn)
/** The way someone faces (as Walker's `facing`), and the way north is: how far from up, on a map turned so. */
export const headingOnMap = (facing: number, turn: number) => Math.PI + turn - facing
export const northOnMap = (turn: number) => turn - NORTH_UP

/** How far a street's name is turned on a map turned so: along its street, and never upside down. */
export const nameTurn = (along: number, turn: number) => Math.atan(Math.tan(along + turn))

/** The line that tells how large a map is: 1, 2 or 5 metres long, or ten times that, and so on; as long as it may be within `mostPx`, but never less than a metre. */
export function scaleLine(pxPerMetre: number, mostPx: number) {
  const most = Math.max(1, mostPx / pxPerMetre)
  const ten = 10 ** Math.floor(Math.log10(most))
  const metres = ten * (most >= 5 * ten ? 5 : most >= 2 * ten ? 2 : 1)
  return { metres, px: metres * pxPerMetre }
}
