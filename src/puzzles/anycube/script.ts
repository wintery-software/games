// anycube played by script, to test its rules: moves written the way the player sees them on the screen, what is
// expected of them, and random play over many levels with checks after every move. The illusions are checked
// against a picture worked out apart from the rules: a ray from the eye through each point of the way the cube
// goes, into boxes as the columns stand, so that a way the rules make must also be one the eye sees, and the other
// way round.
//
//   const g = play(18)                  // or play(3, 'mirage'): Anycube Mirage's third
//   g.input('ur ur dl l dr')            // or g.input('ur', 'ur', 'dl'): ul ur dl dr on the screen, l r (or L R) a turn of the view
//   g.expect({ at: [3, 1], h: 2, seen: true, outcome: 'stopped' })
//   fuzz({ levels: [16, 30], runs: 1000, steps: 40, seed: 7 })
//
// Run from scripts/anycube-play.mjs (node), or in a test.

import { type Action, type Board, type Direction, type Level, type Move, type State, DIRECTIONS, START_STATE, VIEWS, act, heightAt, joinedAt, readLevel } from './game.ts'
import file from './levels.json' with { type: 'json' }
import mirageFile from './mirage.json' with { type: 'json' }

/** The two sets' levels: anycube's, and Anycube Mirage's. */
const SETS = { anycube: file as unknown as Level[], mirage: mirageFile as unknown as Level[] }
type SetName = keyof typeof SETS

/** A way on the screen: up or down, left or right (the board's ways all lie slanted on it); or a turn of the view. */
export type Token = 'ul' | 'ur' | 'dl' | 'dr' | 'L' | 'R'

const SCREEN: Record<'ul' | 'ur' | 'dl' | 'dr', [number, number]> = { ul: [-1, 1], ur: [1, 1], dl: [-1, -1], dr: [1, -1] }

/** The camera's axes seen from view `v` (see Stage.aim): into the picture, to its right, and up it. */
function axes(v: number) {
  const [ax, ay, az] = VIEWS[v]
  const l = Math.hypot(ax, ay, az)
  const f = [ax / l, ay / l, az / l]
  const rl = Math.hypot(f[2], f[0])
  const r = [-f[2] / rl, 0, f[0] / rl]
  // (Up = right × into.)
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]]
  return { f, r, u }
}

/** The way on the board that goes `way` on the screen, seen from view `v`. */
export function boardWay(v: number, way: keyof typeof SCREEN): Direction {
  const { r, u } = axes(v)
  const [sx, sy] = SCREEN[way]
  let best: Direction = 0
  let most = -Infinity
  DIRECTIONS.forEach(([dx, dz], d) => {
    const dot = (dx * r[0] + dz * r[2]) * sx + (dx * u[0] + dz * u[2]) * sy
    if (dot > most) {
      most = dot
      best = d as Direction
    }
  })
  return best
}

/** The tokens of `ways`: each argument split at spaces. */
function tokens(ways: string[]): Token[] {
  // (A turn written either way: l or L, r or R.)
  const all = ways.flatMap((w) => w.trim().split(/\s+/)).filter(Boolean).map((t) => (t === 'l' || t === 'r' ? t.toUpperCase() : t))
  for (const t of all) if (!['ul', 'ur', 'dl', 'dr', 'L', 'R'].includes(t)) throw new Error(`Not a way: ${t} (ul ur dl dr, or l r)`)
  return all as Token[]
}

// The eye's picture, apart from the rules.

/** A column's half width (the gap between columns, 4 of 100, as the stage draws them). */
const HALF = 0.48

/** What the eye sees first along its way in through world point `p` (in steps), view `v`: a column's top or side, or nothing. */
export function seenFirst(b: Board, s: State, p: [number, number, number]): { cell: number; isTop: boolean } | null {
  const { f } = axes(s.view)
  const o = [p[0] - f[0] * 60, p[1] - f[1] * 60, p[2] - f[2] * 60]
  let best: { t: number; cell: number; isTop: boolean } | null = null
  for (let z = 0; z < b.d; z++)
    for (let x = 0; x < b.w; x++) {
      const h = heightAt(b, x, z, s)
      if (h < 0) continue
      const lo = [x - HALF, -40, z - HALF]
      const hi = [x + HALF, h, z + HALF]
      let enter = -Infinity
      let exit = Infinity
      let axis = -1
      for (let i = 0; i < 3; i++) {
        if (Math.abs(f[i]) < 1e-12) {
          if (o[i] < lo[i] || o[i] > hi[i]) exit = -Infinity
          continue
        }
        const a = (lo[i] - o[i]) / f[i]
        const c = (hi[i] - o[i]) / f[i]
        const near = Math.min(a, c)
        if (near > enter) {
          enter = near
          axis = i
        }
        exit = Math.min(exit, Math.max(a, c))
      }
      if (enter <= exit && enter > 0 && (!best || enter < best.t)) best = { t: enter, cell: x + z * b.w, isTop: axis === 1 }
    }
  return best && { cell: best.cell, isTop: best.isTop }
}

/**
 * Whether the way from the top of (x, z) at height y, the way `dir`, looks to go on, to the eye: near the edge the
 * cube's own top is seen, and past it one other column's top, whole (looked at along the way and to each side of
 * it). The column it looks to go on to, or null.
 */
export function looksOnto(b: Board, s: State, x: number, z: number, y: number, dir: Direction) {
  const [dx, dz] = DIRECTIONS[dir]
  const here = x + z * b.w
  let onto: number | null = null
  for (const side of [-0.3, 0, 0.3])
    for (const u of [0.3, 0.4, 0.6, 0.7, 0.8, 0.9]) {
      const hit = seenFirst(b, s, [x + dx * u - dz * side, y, z + dz * u + dx * side])
      if (!hit || !hit.isTop) return null
      if (u < 0.5) {
        if (hit.cell !== here) return null
      } else {
        if (hit.cell === here || (onto !== null && hit.cell !== onto)) return null
        onto = hit.cell
      }
    }
  return onto
}

/** A disagreement found between the rules and the picture. */
export class Found extends Error {}

/** A level played by script. */
export class Game {
  readonly board: Board
  at: number
  state: State = START_STATE
  /** Every move made, the last last. */
  readonly made: { token: Token; move: Move; from: number; before: State }[] = []
  /** The script so far, to play it again. */
  readonly done: Token[] = []

  readonly level: Level
  readonly name: string

  // (No parameter properties: node runs this file as it is, its types stripped.)
  constructor(level: Level, name: string) {
    this.level = level
    this.name = name
    this.board = readLevel(level)
    this.at = this.board.start
  }

  /** Moves and turns, as the player sees them: `g.input('ur ur dl l dr')` or `g.input('ur', 'ur')`. */
  input(...ways: string[]) {
    for (const t of tokens(ways)) {
      const view = this.state.view
      const a: Action = t === 'L' ? 'left' : t === 'R' ? 'right' : boardWay(view, t)
      const before = this.state
      const from = this.at
      const m = act(this.board, this.at, a, this.state)
      this.made.push({ token: t, move: m, from, before })
      this.done.push(t)
      // (Lost: the level begun again, as the game does; won: it stays won.)
      if (m.outcome === 'fell') {
        this.at = this.board.start
        this.state = START_STATE
      } else {
        this.at = m.end
        this.state = m.state
      }
    }
    return this
  }

  /** Where the head is: [x, z] and its height. */
  get where() {
    return { at: [this.at % this.board.w, Math.floor(this.at / this.board.w)] as [number, number], h: heightAt(this.board, this.at % this.board.w, Math.floor(this.at / this.board.w), this.state) }
  }

  /** The script so far, to play it again. */
  get script() {
    return `play(${this.name}).input('${this.done.join(' ')}')`
  }

  /** Throws (with the script) unless the last move and where the head is are as said. */
  expect(want: { at?: [number, number]; h?: number; seen?: boolean; outcome?: Move['outcome'] }) {
    const last = this.made[this.made.length - 1]?.move
    const w = this.where
    const wrong: string[] = []
    if (want.at && (w.at[0] !== want.at[0] || w.at[1] !== want.at[1])) wrong.push(`at ${w.at}, not ${want.at}`)
    if (want.h !== undefined && w.h !== want.h) wrong.push(`h ${w.h}, not ${want.h}`)
    if (want.seen !== undefined && !!last?.touched.has('seen') !== want.seen) wrong.push(want.seen ? 'no illusion taken' : 'an illusion taken')
    if (want.outcome && last?.outcome !== want.outcome) wrong.push(`${last?.outcome}, not ${want.outcome}`)
    if (wrong.length) throw new Found(`${wrong.join('; ')}\n  ${this.script}`)
    return this
  }

  /** The checks, each over every move made so far. */
  readonly check = {
    /** Every step of every move where the rules and the picture could disagree on a way the view makes: they agree. */
    illusion: () => {
      this.made.forEach(({ move, from, before, token }, i) => {
        if (token === 'L' || token === 'R') return
        try {
          this.checkMove(move, from, before, boardWay(before.view, token))
        } catch (e) {
          if (e instanceof Found) e.message = `move ${i + 1} (${token}), ${e.message}`
          throw e
        }
      })
      return this
    },
    /** No move went round for ever. */
    noLoop: () => {
      const looped = this.made.findIndex((m) => m.move.isLooped)
      if (looped >= 0) throw new Found(`move ${looped + 1} goes round for ever\n  ${this.script}`)
      return this
    },
  }

  /** The cube's way through `m` from `from`: each place it slid off checked, the board as the move had it then. */
  private checkMove(m: Move, from: number, before: State, dir: Direction) {
    const b = this.board
    let x = from % b.w
    let z = Math.floor(from / b.w)
    let y = heightAt(b, x, z, before)
    let way = dir
    let state = before
    // At (x, z, y), going `way`: the rules and the eye agree on where a way the view makes goes, if one.
    const agree = () => {
      const [dx, dz] = DIRECTIONS[way]
      if (!b.isSeenOn) return
      const rule = joinedAt(b, x + dx, z + dz, y, state, [x, z])
      const ruled = rule ? rule.x + rule.z * b.w : null
      const eye = looksOnto(b, state, x, z, y, way)
      // (The real next column, level and in sight, is no way the view makes.)
      const isReal = eye === x + dx + (z + dz) * b.w && heightAt(b, x + dx, z + dz, state) === y
      const seen = eye !== null && !isReal && heightAt(b, eye % b.w, Math.floor(eye / b.w), state) >= 0 ? eye : null
      if (ruled === seen) return
      const cell = (c: number | null) => (c === null ? 'none' : `${c % b.w},${Math.floor(c / b.w)}`)
      throw new Found(`from ${x},${z} h${y} going ${['+x', '+z', '-x', '-z'][way]} (view ${state.view}): the rules go onto ${cell(ruled)}, the eye onto ${cell(seen)}\n  ${this.script}`)
    }
    // (A cracked column falls as the cube goes off it: after the way off it is worked out, as the rules have it.)
    let falling: number[] = []
    for (const s of m.steps) {
      if (s.kind === 'slide' || s.kind === 'hop') {
        if (s.kind === 'slide') agree()
        if (falling.length) state = { ...state, fallen: new Set([...state.fallen, ...falling]) }
        falling = []
      }
      if (s.kind === 'turn') way = s.dir
      else if (s.kind === 'switch') state = { ...state, flipped: s.flipped }
      else if (s.kind === 'crack') falling.push(s.cell)
      else if (s.kind === 'smash') state = { ...state, broken: new Map(state.broken).set(s.cell, s.y) }
      else if (s.kind === 'slide' || s.kind === 'hop' || s.kind === 'seen' || s.kind === 'portal' || s.kind === 'drop') {
        if (s.y < 0) return
        x = s.x
        z = s.z
        y = s.y
      }
    }
    // (Stopped against what is in the way: that too.)
    if (m.outcome === 'stopped' || m.outcome === 'blocked') agree()
  }
}

/** Level `n` (from 1) of a set, or a level written out. */
export function play(n: number | Level, set: SetName = 'anycube') {
  if (typeof n === 'number') {
    const level = SETS[set][n - 1]
    if (!level) throw new Error(`No level ${n} in ${set}`)
    return new Game(level, set === 'anycube' ? String(n) : `${n}, ${set}`)
  }
  return new Game(n, JSON.stringify(n))
}

/** A random number from a seed, 0–1 (mulberry32). */
function seeded(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/**
 * Random play: `runs` times, on a level at random from `levels` ([first, last], from 1), up to `steps` moves and
 * turns at random, `body` (if given) after each, and the checks. Throws on the first disagreement found, with its
 * script; else what was played.
 */
export function fuzz(o: { levels?: [number, number]; runs?: number; steps?: number; seed?: number; set?: SetName }, body?: (g: Game) => void) {
  const set = o.set ?? 'anycube'
  const [first, last] = o.levels ?? [1, SETS[set].length]
  const rnd = seeded(o.seed ?? 1)
  const ways: Token[] = ['ul', 'ur', 'dl', 'dr', 'ul', 'ur', 'dl', 'dr', 'L', 'R']
  let moves = 0
  let illusions = 0
  for (let run = 0; run < (o.runs ?? 1000); run++) {
    const g = play(first + Math.floor(rnd() * (last - first + 1)), set)
    for (let i = 0; i < (o.steps ?? 40); i++) {
      g.input(ways[Math.floor(rnd() * ways.length)])
      const m = g.made[g.made.length - 1].move
      moves++
      if (m.touched.has('seen')) illusions++
      g.check.noLoop()
      body?.(g)
      if (m.outcome === 'won') break
    }
    g.check.illusion()
  }
  return { runs: o.runs ?? 1000, moves, illusions }
}
