// The player's map (components/WeatMap.tsx), and the dev panel's: the whole area seen from straight above, a pixel to a
// cell, as it is now, or as it was last known to be: what players have built and dug is on it, once the page has heard
// of it. It is kept square by square, each drawn again as it changes.

import { CHUNK, CHUNKS, chunkOf, cornerOf, HEIGHT, inChunk, SIZE, WATER_Y } from './grid'
import { isCar, isMaterial, isPlane, isTree, kindOf, treeOf } from './kinds'
import { turned } from './geo'
import type { Line } from './land'
import { TONES } from './model'
import STREETS from './streets.json'
import { farTone } from './tiles'
import { FIRST_WAY } from './turning'

type Tone = readonly number[]
const WATER: Tone = [47, 134, 168]
const LEAF: Tone = [75, 125, 55]
const CAR: Tone = [214, 219, 222]
const PLANE: Tone = [240, 242, 243]
const OTHER: Tone = [111, 123, 134]
const RAIL: Tone = [92, 80, 72]
/** What stands so much over what is beside it (cells) has an edge there, so dark. */
const EDGE_H = 2
const EDGE = 0.62
/** The widest crown there is (cells): no tree farther off reaches into a square. */
const TREE_R = 8

const rgb = (h: string): Tone => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

function toneOf(cell: number, y: number): Tone {
  const kind = kindOf(cell)
  if (y < Math.floor(WATER_Y)) return WATER
  if (isCar(kind)) return CAR
  if (isPlane(kind)) return PLANE
  return farTone(cell) ?? (isMaterial(kind) ? rgb(TONES[kind][0]) : OTHER)
}

type Tree = { x: number; z: number; /** How wide, and how high its top is. */ r: number; top: number }

/** The squares round one, and itself. */
const round = (c: number) => {
  const [i, k] = [Math.floor(c / CHUNKS), c % CHUNKS]
  const all: number[] = []
  for (let a = Math.max(0, i - 1); a <= Math.min(CHUNKS - 1, i + 1); a++) for (let b = Math.max(0, k - 1); b <= Math.min(CHUNKS - 1, k + 1); b++) all.push(a * CHUNKS + b)
  return all
}

export class LandMap {
  /** One more with each square drawn: whoever shows the map draws it again. */
  version = 0
  private tones = new Uint8Array(SIZE * SIZE * 3)
  private heights = new Uint8Array(SIZE * SIZE)
  private trees: (Tree[] | null)[] = Array(CHUNKS * CHUNKS).fill(null)
  private stale = new Set<number>()
  private pixels = new Uint8ClampedArray(CHUNK * CHUNK * 4)

  /** `cellsOf`: a square's cells as they are known. `put`: a square's picture (red, green, blue, alpha; by z, then x), to go at (x, z). */
  constructor(
    private cellsOf: (c: number) => Uint16Array,
    private linesOf: (c: number) => Line[],
    private put: (pixels: Uint8ClampedArray<ArrayBuffer>, x: number, z: number) => void,
  ) {}

  /** All of it anew, from (x, z) outward. */
  touchAll(x: number, z: number) {
    const far = (c: number) => {
      const [cx, cz] = cornerOf(c)
      return Math.hypot(cx + CHUNK / 2 - x, cz + CHUNK / 2 - z)
    }
    this.stale = new Set(Array.from({ length: CHUNKS * CHUNKS }, (_, c) => [c, far(c)] as const).sort((a, b) => a[1] - b[1]).map(([c]) => c))
    this.trees.fill(null)
  }
  /** What is at (x, z) has changed. */
  touch(x: number, z: number) {
    this.stale.add(chunkOf(x, z))
  }
  touchSquare(c: number) {
    this.stale.add(c)
  }
  /** Draws what has changed, for so long at most (ms). */
  renew(most: number) {
    if (!this.stale.size) return
    const until = performance.now() + most
    for (const c of this.stale) {
      this.stale.delete(c)
      this.read(c)
      // (A square's edges and its trees' shade are its neighbours' too: it is drawn once they are all known.)
      for (const near of round(c)) if (round(near).every((q) => this.trees[q])) this.draw(near)
      if (performance.now() > until) return
    }
  }

  private read(c: number) {
    const cells = this.cellsOf(c)
    const [x0, z0] = cornerOf(c)
    const trees: Tree[] = []
    for (let x = 0; x < CHUNK; x++)
      for (let z = 0; z < CHUNK; z++) {
        const column = inChunk(x, 0, z)
        let tone = WATER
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
          tone = toneOf(cell, y)
          break
        }
        const at = (z0 + z) * SIZE + x0 + x
        this.tones.set(tone, at * 3)
        this.heights[at] = Math.max(y, 0)
      }
    this.trees[c] = trees
  }

  private draw(c: number) {
    const [x0, z0] = cornerOf(c)
    const { pixels, heights, tones } = this
    const heightAt = (x: number, z: number) => (x < 0 || z < 0 || x >= SIZE || z >= SIZE ? HEIGHT : heights[z * SIZE + x])
    const mix = (x: number, z: number, tone: Tone, k: number) => {
      const i = (z * CHUNK + x) * 4
      for (let q = 0; q < 3; q++) pixels[i + q] += (tone[q] - pixels[i + q]) * k
    }
    for (let z = 0; z < CHUNK; z++)
      for (let x = 0; x < CHUNK; x++) {
        const [wx, wz] = [x0 + x, z0 + z]
        const at = (wz * SIZE + wx) * 3
        const low = heightAt(wx, wz) - EDGE_H
        const k = heightAt(wx - 1, wz) <= low || heightAt(wx + 1, wz) <= low || heightAt(wx, wz - 1) <= low || heightAt(wx, wz + 1) <= low ? EDGE : 1
        const i = (z * CHUNK + x) * 4
        for (let q = 0; q < 3; q++) pixels[i + q] = tones[at + q] * k
        pixels[i + 3] = 255
      }
    for (const l of this.linesOf(c)) if (l.kind === 'rail') mix(Math.min(CHUNK - 1, Math.floor((l.x0 + l.x1) / 2)), Math.min(CHUNK - 1, Math.floor((l.z0 + l.z1) / 2)), RAIL, 0.7)
    for (const near of round(c))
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
    this.put(pixels as Uint8ClampedArray<ArrayBuffer>, x0, z0)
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

/** The streets' names: where the middle of each goes, and the way its street runs (rad, from x toward z). The longest street's first. */
export const STREET_NAMES = STREETS.map(({ name, x, z, turn }) => ({ name, x, z, along: (turn * Math.PI) / 180 }))
/** How far a street's name is turned on a map turned so: along its street, and never upside down. */
export const nameTurn = (along: number, turn: number) => Math.atan(Math.tan(along + turn))
