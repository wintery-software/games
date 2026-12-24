// Takes the pictures the cars are painted with (carSkin.ts) of the finely made ones (carFine.ts). Never in the game:
// scripts/weat-car-skins.mjs writes them to carSkins.png, and a test sees that they are those of the designs there are.

import * as T from 'three'

import { wheelOf } from './carBody'
import { designs, type CarDesign } from './carDesigns'
import { BURNT, fineCar, fineWheel, type SkinState, STATES } from './carFine'
import { ISLANDS, SKIN_PX, STATE_AT, STATE_COUNT, TILE_PX, type SkinView, seenFrom, VIEWS } from './carSkin'
import { Builder } from './model'

/** Each pixel is the middle of so many by so many. */
const FINER = 4
const DARK = [0.012, 0.014, 0.016]
/** What is made, and the same painted white: what of its colours is the paint. */
type Shapes = { at: number[]; own: number[]; white: number[] }

function shapesOf(make: (b: Builder, paint: string) => void): Shapes {
  const [black, white] = ['#000000', '#ffffff'].map((paint) => {
    const b = new Builder(7)
    make(b, paint)
    return b as unknown as { at: number[]; color: number[] }
  })
  return { at: black.at, own: black.color, white: white.color }
}
/** How near the eye a point is, in a picture. */
const nearOf = (view: SkinView, x: number, y: number, z: number) => (view === 'top' ? y : view === 'front' ? z : view === 'back' ? -z : x)

type Picture = { own: Float32Array; paint: Float32Array; isMet: Uint8Array }
function taken({ at, own, white }: Shapes, view: SkinView): Picture {
  const { w, h, from } = ISLANDS[view]
  const [W, H, px] = [w * FINER, h * FINER, SKIN_PX * FINER]
  const near = new Float32Array(W * H).fill(-Infinity)
  const face = new Int32Array(W * H).fill(-1)
  for (let t = 0; t < at.length; t += 9) {
    const p = [0, 3, 6].map((k) => {
      const [x, y, z] = [at[t + k], at[t + k + 1], at[t + k + 2]]
      const [across, up] = seenFrom(view, [x, y, z])
      return [(across - from[0]) * px, (from[1] - up) * px, nearOf(view, x, y, z)]
    })
    const [a, b, c] = p
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])
    if (Math.abs(area) < 1e-6) continue
    const [x0, x1] = [Math.max(0, Math.floor(Math.min(a[0], b[0], c[0]))), Math.min(W - 1, Math.ceil(Math.max(a[0], b[0], c[0])))]
    const [y0, y1] = [Math.max(0, Math.floor(Math.min(a[1], b[1], c[1]))), Math.min(H - 1, Math.ceil(Math.max(a[1], b[1], c[1])))]
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const k = ((x + 0.5 - a[0]) * (c[1] - a[1]) - (y + 0.5 - a[1]) * (c[0] - a[0])) / area
        const l = ((b[0] - a[0]) * (y + 0.5 - a[1]) - (b[1] - a[1]) * (x + 0.5 - a[0])) / area
        if (k < 0 || l < 0 || k + l > 1) continue
        const n = a[2] + k * (b[2] - a[2]) + l * (c[2] - a[2])
        const i = y * W + x
        if (n > near[i]) (near[i] = n), (face[i] = t)
      }
  }
  const out: Picture = { own: new Float32Array(w * h * 3), paint: new Float32Array(w * h), isMet: new Uint8Array(w * h) }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let n = 0
      const [sum, i] = [[0, 0, 0, 0], y * w + x]
      for (let j = 0; j < FINER * FINER; j++) {
        const t = face[(y * FINER + Math.floor(j / FINER)) * W + x * FINER + (j % FINER)]
        if (t < 0) continue
        n++
        const c = (t / 9) * 12
        for (let k = 0; k < 3; k++) sum[k] += own[c + k]
        sum[3] += white[c] - own[c]
      }
      if (!n) continue
      out.isMet[i] = 1
      for (let k = 0; k < 3; k++) out.own[i * 3 + k] = sum[k] / n
      out.paint[i] = sum[3] / n
    }
  return out
}
/** What nothing was met at is as what is next to it: the shapes it is laid on reach a little over what was taken. */
function spread({ own, paint, isMet }: Picture, w: number, h: number) {
  for (let left = true; left; ) {
    left = false
    const was = isMet.slice()
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const i = y * w + x
        if (was[i]) continue
        const next = [[1, 0], [-1, 0], [0, 1], [0, -1]].filter(([dx, dy]) => x + dx >= 0 && x + dx < w && y + dy >= 0 && y + dy < h).map(([dx, dy]) => i + dx + dy * w).find((j) => was[j])
        if (next === undefined) {
          left = true
          continue
        }
        for (let k = 0; k < 3; k++) own[i * 3 + k] = own[next * 3 + k]
        paint[i] = paint[next]
        isMet[i] = 1
      }
  }
}

const BURNT_RGB = BURNT.map((c) => new T.Color(c).toArray())
const chance = (x: number, y: number) => {
  const v = Math.imul(Math.imul(x + 917, 374761393) ^ Math.imul(y + 331, 668265263), 1274126177)
  return ((v ^ (v >>> 15)) >>> 0) / 2 ** 32
}
/** Smooth from one to the next, `far` apart (px). */
function cloud(x: number, y: number, far: number) {
  const [i, j] = [Math.floor(x / far), Math.floor(y / far)]
  const [k, l] = [x / far - i, y / far - j].map((v) => v * v * (3 - 2 * v))
  const row = (n: number) => chance(i, n) * (1 - k) + chance(i + 1, n) * k
  return row(j) * (1 - l) + row(j + 1) * l
}
/** What was painted, burnt: patches of char, rust and ash. */
function burn({ own, paint }: Picture, w: number, seed: number) {
  paint.forEach((k, i) => {
    if (!k) return
    const [x, y] = [(i % w) + seed * 40, Math.floor(i / w) + seed * 90]
    const at = cloud(x, y, 19) * 0.62 + cloud(x, y, 6) * 0.3 + chance(x, y) * 0.16 - 0.06
    const c = BURNT_RGB[Math.max(0, Math.min(BURNT.length - 1, Math.floor(at * BURNT.length)))]
    for (let n = 0; n < 3; n++) own[i * 3 + n] += k * c[n]
    paint[i] = 0
  })
}

/** The whole file: three bytes a pixel. */
export function bake(all: readonly CarDesign[] = designs) {
  const [width, half] = [all.length * TILE_PX, STATE_COUNT * TILE_PX]
  const data = new Uint8Array(width * half * 2 * 3)
  const lay = (at: number, state: SkinState, view: SkinView, { own, paint }: Picture) => {
    const { x: x0, y: y0, w, h } = ISLANDS[view]
    // (And a little over its edges, for what is read between its pixels and the next's.)
    for (let y = -2; y < h + 2; y++)
      for (let x = -2; x < w + 2; x++) {
        const i = Math.max(0, Math.min(h - 1, y)) * w + Math.max(0, Math.min(w - 1, x))
        const to = ((STATE_AT[state] * TILE_PX + y0 + y) * width + at * TILE_PX + x0 + x) * 3
        for (let k = 0; k < 3; k++) {
          data[to + k] = Math.round(Math.min(1, own[i * 3 + k]) ** (1 / 2.2) * 255)
          data[to + half * width * 3 + k] = Math.round(Math.min(1, paint[i]) * 255)
        }
      }
  }
  all.forEach((d, at) => {
    const outline = new Map<SkinView, Uint8Array>()
    for (const state of STATES) {
      const car = shapesOf((b, paint) => fineCar(b, d, paint, state))
      const isBurnt = state === 'burnt' || state === 'burntOpen'
      for (const view of VIEWS) {
        const { w, h } = ISLANDS[view]
        const isWheel = view === 'wheel' || view === 'rim'
        const picture = taken(isWheel ? shapesOf((b) => b.in(0, view === 'rim' ? -0.215 : -wheelOf(d), 0, 0, () => fineWheel(b, d, view === 'rim', isBurnt))) : car, view)
        if (!isWheel) {
          // Where one sees through it, it is dark within.
          if (state === 'whole') outline.set(view, picture.isMet.slice())
          outline.get(view)!.forEach((is, i) => {
            if (is && !picture.isMet[i]) picture.own.set(DARK, i * 3), (picture.isMet[i] = 1)
          })
        }
        if (isBurnt) burn(picture, w, at * VIEWS.length + VIEWS.indexOf(view))
        spread(picture, w, h)
        lay(at, state, view, picture)
      }
    }
  })
  return { width, height: half * 2, data }
}
