// How a player fell, seen again behind what they are told of it when they ask for it, once from each of several sides
// (the user's wish, 2026-12-24). While the game goes on, what stands and moves about the player is written down, so many
// times a second: only where each of its parts is, no picture. Once they have fallen that is played back, on the same
// models, before a camera that stands elsewhere for each shot, slow about the blow. The world itself goes on meanwhile,
// unseen: each picture is taken between `pose` and what that returns, which puts everything back where it was.

import type * as T from 'three'
import type { HeldKind } from './net'

type Point = { x: number; y: number; z: number }

/** So long before the fall is kept (s), and so long after it: the body lies by then (falling.ts, `DOWN_S`). */
const LEAD_S = 2.6
export const AFTER_S = 0.92
/** Written down no more often than this (s); what is between two of them is drawn between them. */
const EVERY_S = 1 / 40
/** Of what is so near the player (m). */
const NEAR_R = 22

/** Each part of a model by itself: where it is, how it is turned and how large, and whether it is seen. */
const EACH = 11
/** What of a model moves by itself: it, its pieces, and its bones with what they carry. */
const partsOf = (model: T.Object3D) => {
  const parts: T.Object3D[] = []
  model.traverse((o) => {
    if (o === model || o.parent === model || (o as T.Bone).isBone || (o as T.Group).isGroup) parts.push(o)
  })
  return parts
}
const skinOf = (model: T.Object3D) => (model.userData.mesh as T.Mesh | undefined) ?? null

type Written = { at: Float32Array; material: T.Material | T.Material[] | null }
type Frame = { s: number; models: Map<T.Object3D, Written>; /** The player's feet, and what the camera looks at. */ me: Point; look: Point; held: HeldKind | null }

/** How a shot is taken: turned so far from where the camera was (rad), so high over the ground (rad), a player so large (of the picture's shorter side), how far it goes round meanwhile (rad/s); from so long before the fall (s), at such a pace, and such a one from about the blow on. */
export type Shot = { turn: number; raised: number; share: number; drift: number; from: number; pace: number; slow: number }
const RAD = Math.PI / 180
/** One after another: what led to it, whole; from the side, low; from high over it; and near, from behind. */
export const SHOTS: readonly Shot[] = [
  { turn: 150 * RAD, raised: 30 * RAD, share: 0.26, drift: 0.05, from: 2.2, pace: 1, slow: 0.55 },
  { turn: -80 * RAD, raised: 17 * RAD, share: 0.42, drift: -0.07, from: 0.9, pace: 0.7, slow: 0.42 },
  { turn: 60 * RAD, raised: 64 * RAD, share: 0.34, drift: 0.1, from: 1.2, pace: 0.9, slow: 0.5 },
  { turn: 205 * RAD, raised: 22 * RAD, share: 0.52, drift: 0.06, from: 0.6, pace: 0.5, slow: 0.32 },
]
/** Slow from so long before the fall, all of the way so long before it (s); and at the end a shot rests so long. */
const SLOWS_S = [0.55, 0.12] as const
const RESTS_S = 0.5

/** How fast the film goes `s` after the fall (before it: less than 0): evenly from the one pace to the other. */
export function paceAt({ pace, slow }: Pick<Shot, 'pace' | 'slow'>, s: number) {
  const k = Math.min(1, Math.max(0, (s + SLOWS_S[0]) / (SLOWS_S[0] - SLOWS_S[1])))
  return pace + (slow - pace) * k * k * (3 - 2 * k)
}

/** How a shot stands now: which it is, whether it has just begun, how far it has gone round (rad), how fast the film goes, and what it shows. */
export type Seen = { shot: Shot; isNew: boolean; round: number; pace: number; me: Point; look: Point; held: HeldKind | null }

export class Film {
  private s = 0
  private frames: Frame[] = []
  private cues: { s: number; play: () => void }[] = []
  /** When they fell; null: they have not. */
  private fellAt: number | null = null
  private parts = new WeakMap<T.Object3D, T.Object3D[]>()
  /** The shot that is played, from the first; how far it is (s of the film, and since the end of it), and how far round. */
  private playing: { n: number; s: number; restS: number; round: number; isNew: boolean } | null = null

  get isPlaying() {
    return !!this.playing
  }
  /** There is something to be seen again. */
  get isKept() {
    return this.fellAt !== null && this.frames.length > 1
  }
  /** It shows this one somewhere. */
  shows(model: T.Object3D) {
    return this.frames.some((f) => f.models.has(model))
  }
  /** To be played from its first shot. */
  rewind() {
    this.playing = null
  }
  /** They are somewhere else, or up again: nothing of before is kept. */
  clear() {
    this.frames = []
    this.cues = []
    this.fellAt = this.playing = null
  }
  /** The player falls, now. */
  falls() {
    this.fellAt = this.s
  }

  /** Where all the others that moved near them stood as they fell. */
  others(me: T.Object3D): Point[] {
    const { a } = this.at(this.fellAt!)
    return [...a.models].filter(([m]) => m !== me).map(([, { at }]) => ({ x: at[0], y: at[1], z: at[2] }))
  }

  /** A frame of the game, `dt` s of the world on: `models`, those that move; the player's feet, what of them a camera would look at, and what they hold. */
  write(dt: number, models: Iterable<T.Object3D>, me: Point, look: Point, held: HeldKind | null) {
    this.s += dt
    const { s, fellAt } = this
    const last = this.frames.at(-1)
    if (this.playing || (fellAt !== null && s > fellAt + AFTER_S + EVERY_S)) return
    if (last && s - last.s < EVERY_S) return
    const seen = new Map<T.Object3D, Written>()
    for (const m of models) if (Math.hypot(m.position.x - me.x, m.position.z - me.z) < NEAR_R) seen.set(m, this.written(m))
    this.frames.push({ s, models: seen, me: { x: me.x, y: me.y, z: me.z }, look: { ...look }, held })
    const from = (fellAt ?? s) - LEAD_S
    while (this.frames[0].s < from) this.frames.shift()
    while (this.cues.length && this.cues[0].s < from) this.cues.shift()
  }
  private written(model: T.Object3D): Written {
    let parts = this.parts.get(model)
    if (!parts) this.parts.set(model, (parts = partsOf(model)))
    const at = new Float32Array(parts.length * EACH)
    parts.forEach(({ position: p, quaternion: q, scale, visible }, i) => at.set([p.x, p.y, p.z, q.x, q.y, q.z, q.w, scale.x, scale.y, scale.z, visible ? 1 : 0], i * EACH))
    return { at, material: skinOf(model)?.material ?? null }
  }

  /** What is called on `effects` through this is seen now, and again as the film comes to it; while that is played, nothing of the world's now is. */
  through<E extends object>(effects: E): E {
    return new Proxy(effects, {
      get: (of, name) => {
        const does = Reflect.get(of, name)
        if (typeof does !== 'function') return does
        return (...args: unknown[]) => {
          if (this.playing) return
          if (this.fellAt === null || this.s <= this.fellAt + AFTER_S) this.cues.push({ s: this.s, play: () => does.apply(of, args) })
          return does.apply(of, args)
        }
      },
    })
  }

  /** The film on by `dt` s of the clock, from its first shot where it is not played yet; null once the last is over. */
  play(dt: number): Seen | null {
    const [first, last] = [this.frames[0], this.frames.at(-1)!]
    const fellAt = this.fellAt!
    const begins = (n: number) => ({ n, s: Math.max(first.s, fellAt - SHOTS[n].from), restS: 0, round: 0, isNew: true })
    let p = this.playing
    if (!p) p = begins(0)
    else if (p.restS >= RESTS_S) {
      if (p.n + 1 === SHOTS.length) return (this.playing = null)
      p = begins(p.n + 1)
    }
    else {
      const was = p.s
      const s = Math.min(last.s, was + dt * paceAt(SHOTS[p.n], was - fellAt))
      p = { ...p, s, restS: s === last.s ? p.restS + dt : 0, round: p.round + SHOTS[p.n].drift * dt, isNew: false }
      for (const c of this.cues) if (c.s > was && c.s <= s) c.play()
    }
    this.playing = p
    const { a, b, k } = this.at(p.s)
    const between = (u: Point, v: Point) => ({ x: u.x + (v.x - u.x) * k, y: u.y + (v.y - u.y) * k, z: u.z + (v.z - u.z) * k })
    const shot = SHOTS[p.n]
    return { shot, isNew: p.isNew, round: p.round, pace: p.restS ? 0 : paceAt(shot, p.s - fellAt), me: between(a.me, b.me), look: between(a.look, b.look), held: a.held }
  }
  /** What was written down last before a time, and next after it, and how far it is from the one to the other. */
  private at(s: number) {
    const { frames } = this
    let i = frames.findLastIndex((f) => f.s <= s)
    if (i < 0) i = 0
    const [a, b] = [frames[i], frames[Math.min(i + 1, frames.length - 1)]]
    return { a, b, k: a === b ? 0 : Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s))) }
  }

  /** Puts the models that there are (`now`) where the film has them, and hides those near by that were not there yet; what it returns puts them back. */
  pose(now: Iterable<T.Object3D>): () => void {
    const { a, b, k } = this.at(this.playing!.s)
    const undo: (() => void)[] = []
    for (const m of now) {
      const [from, to] = [a.models.get(m) ?? b.models.get(m), b.models.get(m)]
      if (!from) {
        if (!m.visible || Math.hypot(m.position.x - a.me.x, m.position.z - a.me.z) > NEAR_R) continue
        m.visible = false
        undo.push(() => (m.visible = true))
        continue
      }
      const parts = this.parts.get(m)!
      const skin = skinOf(m)
      const was = parts.map((o) => ({ p: o.position.clone(), r: o.rotation.clone(), scale: o.scale.clone(), visible: o.visible }))
      const material = skin?.material
      undo.push(() => {
        parts.forEach((o, i) => {
          o.position.copy(was[i].p)
          // (Its angles as they were, not others that come to the same: the game reads them.)
          o.rotation.copy(was[i].r)
          o.scale.copy(was[i].scale)
          o.visible = was[i].visible
        })
        if (skin && material) skin.material = material
      })
      if (skin && from.material) skin.material = from.material
      parts.forEach((o, i) => {
        const at = i * EACH
        o.position.fromArray(from.at, at)
        o.quaternion.fromArray(from.at, at + 3)
        o.scale.fromArray(from.at, at + 7)
        o.visible = !!from.at[at + 10]
        if (!to || !k) return
        o.position.set(...([0, 1, 2].map((n) => from.at[at + n] + (to.at[at + n] - from.at[at + n]) * k) as [number, number, number]))
        // (The short way round.)
        const q = to.at.subarray(at + 3, at + 7)
        const same = q[0] * from.at[at + 3] + q[1] * from.at[at + 4] + q[2] * from.at[at + 5] + q[3] * from.at[at + 6] < 0 ? -1 : 1
        const [x, y, z, w] = [3, 4, 5, 6].map((n) => from.at[at + n] * (1 - k) + to.at[at + n] * same * k)
        o.quaternion.set(x, y, z, w).normalize()
      })
    }
    return () => undo.forEach((back) => back())
  }
}

/** Beside the way a shot was to be taken from, others, the nearest first (rad): the first with nothing before what it shows is taken. */
const BESIDE = [0, 20, -20, 40, -40, 65, -65, 90, -90, 120, -120, 150, -150, 180].map((d) => d * RAD)
/** Which way round the camera stands for a shot: `sightOf`, how far it sees clear from there toward the camera (m); the clearest of them, if none is. */
export function turnFor(turn: number, sightOf: (turn: number) => number) {
  let best = { turn, far: -1 }
  for (const by of BESIDE) {
    const far = sightOf(turn + by)
    if (far > best.far) best = { turn: turn + by, far }
    if (far === Infinity) break
  }
  return best.turn
}
