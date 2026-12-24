// The cars people flee in (traffic.ts), as they are drawn: the parked ones' bodies (model.ts `car`), what was tied to
// the roof in a hurry, and their lamps, which are meshes of their own: lit by night, and as they brake. Each is built
// once and shared by all that look so; one that something has happened to (carHarm.ts) is built for itself (wreckModel.ts).
// Only one with a player at its wheel has windows one sees through (carBody.ts).

import type * as T from 'three'

import { carLamps, mirrored, type WheelsTo } from './carBody'
import { designOf, partsOf } from './carDesigns'
import { healthOf, paneOf, PANES, SEAT, type CarHarm } from './carHarm'
import { CarMaker, type Corner } from './carShapes'
import { BODIES, isTaxi, TAXI, TWO_SEATER } from './cars'
import type { Wheels } from './carWheels'
import { genderOf, lookOf, tonesOf, type As } from './look'
import { Builder, car } from './model'
import { isGone as isEyeGone } from './taxiEyes'
import { wreck, type Harm } from './wreckModel'

/** `lamps`: before and behind, lit by night; `brakes`: lit as it slows; `glass`: windows one sees through; `wheels`: those that roll (carWheels.ts). */
export type CarParts = { body: T.BufferGeometry; lamps: T.BufferGeometry; brakes: T.BufferGeometry; glass: T.BufferGeometry | null; wheels: Wheels }

const ROPE = '#c9b98d'
/** From the middle of the roof back, how high it is, and what lies on it. */
function load(b: Builder, kind: number, y: number, z: number) {
  if (!kind) return
  for (const k of [-0.62, 0.62]) b.box(1.3, 0.05, 0.05, '#2b2e31', 0, y, z + k, 0, 0)
  const on = y + 0.05
  if (kind === 1) {
    // Suitcases.
    b.box(0.62, 0.26, 0.92, '#7a3f36', -0.3, on, z - 0.2, 0.05)
    b.box(0.5, 0.3, 0.74, '#3d5a72', 0.33, on, z - 0.3, -0.08)
    b.box(0.56, 0.24, 0.42, '#b08a4c', 0.2, on, z + 0.42, 0.12)
    b.box(0.46, 0.2, 0.6, '#4a5a44', -0.26, on + 0.26, z - 0.16, -0.12)
  } else if (kind === 2) {
    // A mattress, bent down at its ends.
    b.box(1.36, 0.2, 1.7, '#d9d3c4', 0, on, z, 0, 0.02)
    for (const s of [-1, 1]) b.part('box', '#cfc8b7', 0, on + 0.06, z + s * 0.94, 1.36, 0.19, 0.34, s * 0.32, 0, 0, 0, 0.02)
    for (const x of [-0.45, 0.15]) b.box(0.14, 0.012, 1.7, '#8fa3b5', x, on + 0.2, z, 0, 0)
  } else {
    // Boxes and a bag, under a cover.
    b.box(1.08, 0.36, 0.8, '#3f6b8c', -0.04, on, z - 0.36, 0.04)
    b.box(0.6, 0.32, 0.52, '#a9835a', 0.2, on, z + 0.36, -0.1)
    b.part('ball', '#5b5f52', -0.36, on + 0.16, z + 0.36, 0.26, 0.17, 0.32)
  }
  const top = on + (kind === 2 ? 0.215 : kind === 1 ? 0.3 : 0.38)
  for (const k of [-0.42, 0.42]) b.box(1.38, 0.025, 0.035, ROPE, 0, kind === 2 ? top : top - 0.02, z + k, 0, 0)
}

const [WHITE, BLACK, EYE] = ['#e4e7e8', '#17191b', '#30363a']
const [ASH, CHAR, RUST] = ['#5b524b', '#2a2523', '#4a3228']
/** The soot on what one was shot off. */
const SOOT = '#403d3b'
/** They glow red, whatever the hour: the ring round what turns on its roof, and the eye in it. */
const [RED, RED_GLOW] = ['#ff2412', 2.2]
/** What a taxi that drives itself sees with: on its roof, on its front wings and at its back corners. `y`, `z`: where on its roof. Of one burnt out only what was on the roof is left; of one shot off (`gone`, as taxiEyes.ts has them), what held it. */
function sensors(b: Builder, y: number, z: number, isBurnt: boolean, gone = 0) {
  const isOff = isEyeGone(gone, 0)
  const [white, black, eye] = isBurnt ? [ASH, CHAR, RUST] : isOff ? [SOOT, CHAR, RUST] : [WHITE, BLACK, EYE]
  const m = new CarMaker(b)
  /** Turned about an upright line: how high, and how far from it, for each of its rings; a lid on the last. */
  const drum = (c: string, rings: readonly (readonly [number, number])[], glow = 0, n = 8) => {
    m.glow = glow
    const round = (h: number, r: number) => Array.from({ length: n + 1 }, (_, i): Corner => [Math.sin((i / n) * Math.PI * 2) * r, y + h, z + 0.05 + Math.cos((i / n) * Math.PI * 2) * r])
    m.sheet(c, rings.map(([h, r]) => round(h, r)), [0, y + rings[0][0], z + 0.05])
    m.glow = 0
  }
  /** A slab, wider or narrower from its foot to its top; with a lid. */
  const slab = (c: string, [h0, h1]: readonly [number, number], [w0, w1]: readonly [number, number], [front0, front1]: readonly [number, number], [back0, back1]: readonly [number, number], hasLid: boolean) => {
    const at = (h: number, w: number, f: number, r: number): Corner[] => [[-w, y + h, z + f - 0.16], [-w * 0.72, y + h, z + f], [w * 0.72, y + h, z + f], [w, y + h, z + f - 0.16], [w * 0.86, y + h, z + r], [-w * 0.86, y + h, z + r], [-w, y + h, z + f - 0.16]]
    const [low, high] = [at(h0, w0, front0, back0), at(h1, w1, front1, back1)]
    m.sheet(c, [low, high], [0, y + (h0 + h1) / 2, z])
    if (hasLid) m.piece(c, high.slice(0, 6).map(([x, , zz]) => [x, zz] as const), ([x, zz]) => [x, y + h1, zz], [0, 1, 0])
  }
  // A dark band with eyes in it, a white lid; and what turns, with a red ring under it.
  slab(black, [-0.02, 0.12], [0.56, 0.6], [0.5, 0.56], [-0.5, -0.52], false)
  slab(white, [0.12, 0.165], [0.61, 0.55], [0.565, 0.48], [-0.56, -0.5], true)
  if (!isBurnt && !isOff) drum(RED, [[0.165, 0.262], [0.2, 0.258]], RED_GLOW)
  if (isOff && !isBurnt) {
    // (Torn open: its foot, what turned it, and what hangs out of it.)
    drum(black, [[0.165, 0.25], [0.2, 0.17], [0.19, 0]])
    m.box(eye, 0.03, y + 0.23, z + 0.04, 0.07, 0.12, 0.07, 0.3)
    m.box('#b5482f', -0.13, y + 0.2, z + 0.16, 0.03, 0.03, 0.26, 0.5)
    m.box('#c9a23a', 0.15, y + 0.19, z - 0.08, 0.03, 0.03, 0.22, -0.4)
  } else {
    drum(black, [[0.2, 0.25], [0.31, 0.215], [0.335, 0.12]])
    drum(eye, [[0.335, 0.125], [0.46, 0.112], [0.462, 0]])
  }
  if (isBurnt) return
  m.glow = RED_GLOW
  if (!isOff) for (const s of [1, 0, -1]) m.quad(RED, [s * 0.3 - 0.06, y + 0.06, z + 0.56], [s * 0.3 + 0.06, y + 0.06, z + 0.56], [s * 0.3 + 0.06, y + 0.1, z + 0.575], [s * 0.3 - 0.06, y + 0.1, z + 0.575], [0, 0, 1])
  if (!isOff) m.quad(RED, [-0.06, y + 0.37, z + 0.176], [0.06, y + 0.37, z + 0.176], [0.055, y + 0.425, z + 0.172], [-0.055, y + 0.425, z + 0.172], [0, 0, 1])
  m.glow = 0
  for (const s of [1, -1]) {
    const [isFrontOff, isBackOff] = [1, 3].map((i) => isEyeGone(gone, i + (s > 0 ? 0 : 1)))
    m.box(isFrontOff ? SOOT : WHITE, s * 0.875, 1.02, 1.42, 0.17, 0.2, 0.4)
    // (Only what is seen of them.)
    const at = (x: number, yy: number, zz: number): Corner => [s * x, yy, zz]
    const eye = ([x0, x1]: readonly [number, number], [y0, y1]: readonly [number, number], [z0, z1]: readonly [number, number], way: number) => {
      m.quad(BLACK, at(x0, y0, z1), at(x1, y0, z1), at(x1, y1, z1), at(x0, y1, z1), [0, 0, way])
      m.quad(BLACK, at(x1, y0, z0), at(x1, y1, z0), at(x1, y1, z1), at(x1, y0, z1), [s, 0, 0])
      m.quad(BLACK, at(x0, y1, z0), at(x1, y1, z0), at(x1, y1, z1), at(x0, y1, z1), [0, 1, 0])
    }
    // (Shot off, the end of what it stood on is left.)
    if (isFrontOff) m.box(CHAR, s * 0.87, 0.99, 1.64, 0.1, 0.07, 0.08, 0.4)
    else eye([0.8, 0.99], [0.925, 1.085], [1.42, 1.67], 1)
    if (isBackOff) m.box(CHAR, s * 0.8, 0.86, -2.02, 0.12, 0.05, 0.12, 0.3)
    else eye([0.7, 0.93], [0.78, 0.935], [-1.88, -2.14], -1)
    if (isFrontOff) continue
    m.glow = RED_GLOW
    m.quad(RED, ...([[0.86, 0.985, 1.674], [0.93, 0.985, 1.674], [0.93, 1.02, 1.674], [0.86, 1.02, 1.674]] as const).map((p) => mirrored(p, s)) as [Corner, Corner, Corner, Corner], [0, 0, 1])
    m.glow = 0
  }
}

/** What the golden one sees with: a camera on the front of its roof, one on either wing and one on its tail, each a black pod with a red eye. */
function cameras(b: Builder, isBurnt: boolean, gone = 0) {
  if (isBurnt) return
  const m = new CarMaker(b)
  /** A pod on its foot, `way` it looks: to its front or its back (z), or to a side (x). */
  const pod = (i: number, [x, y, z]: Corner, [w, h, d]: Corner, [wayX, wayZ]: readonly [number, number]) => {
    if (isEyeGone(gone, i)) {
      m.box(CHAR, x, y - h / 2 + 0.03, z, w * 0.6, 0.06, d * 0.6, 0.25)
      return void m.box('#b5482f', x + w * 0.15, y - h / 2 + 0.07, z, 0.025, 0.09, 0.025, 0.5)
    }
    m.box(BLACK, x, y, z, w, h, d)
    m.glow = RED_GLOW
    const [half, up] = [(wayX ? d : w) * 0.34, h * 0.24]
    const at = (a: number, dy: number): Corner => (wayX ? [x + wayX * (w / 2 + 0.006), y + dy, z + a] : [x + a, y + dy, z + wayZ * (d / 2 + 0.006)])
    m.quad(RED, at(-half, -up), at(half, -up), at(half, up), at(-half, up), [wayX, 0, wayZ])
    m.glow = 0
  }
  m.box(BLACK, 0, 1.34, 0.12, 0.1, 0.12, 0.16)
  pod(0, [0, 1.47, 0.16], [0.4, 0.19, 0.34], [0, 1])
  for (const s of [1, -1]) pod(s > 0 ? 1 : 2, [s * 0.91, 0.93, 1.02], [0.16, 0.15, 0.34], [s, 0])
  pod(3, [0, 0.98, -1.92], [0.32, 0.18, 0.24], [0, -1])
}

/** Its dents are seen in so many steps. */
const DENTS = 4
/** Half of all its health gone on one side, that is pushed in as far as it goes. (Not told which: all round.) */
const DENT_K = 2
const dentsOf = ({ health, dents }: CarHarm, look: number) => PANES.map((_, i) => Math.floor(Math.min(1, (dents?.[i] ?? (1 - health / healthOf(look)) / PANES.length) * DENT_K) * DENTS) / DENTS)
/** How a car looks that has been harmed so: the same for all the harm that is seen the same. */
export const seenHarm = (h: CarHarm, look = 0) => (h.isWreck ? 'wreck' : h.flat || h.glass || h.cracked || h.driver !== 'in' || dentsOf(h, look).some(Boolean) ? `${h.flat} ${h.glass} ${h.cracked ?? 0} ${h.driver} ${h.who ?? ''} ${h.eyes ?? 0} ${dentsOf(h, look)}` : '')
/** How much of a window is gone (wreckModel.ts). */
const GONE = { whole: 0, cracked: 0.4, broken: 1 }
/** Its dents and all else that is broken; `id`: each car's are its own. */
function harmOf(look: number, id: number, h: CarHarm): Harm {
  const [front, back, left, right] = dentsOf(h, look)
  const some = (n: number) => ((Math.imul(id * 31 + n * 7 + 1, 2654435761) >>> 0) % 1000) / 1000
  const isGone = (bits: number, i: number) => (bits & (1 << i) ? 1 : 0)
  if (h.isWreck) return { burnt: 1, front: 0.3 + some(1) * 0.4, back: some(2) * 0.6, left: some(3) * 0.4, right: some(4) * 0.4, hood: 0.5 + some(5) * 0.5, trunk: some(6), doors: [some(7), some(8), some(9) * 0.6, some(10) * 0.6] }
  const glass = Object.fromEntries(PANES.map((k, i) => [k, GONE[paneOf(h, i)]]))
  const flat = (i: number) => isGone(h.flat, i) * 0.8
  return { dust: 0, front: front * (0.5 + some(1) * 0.2), back: back * (0.45 + some(2) * 0.2), left: left * (0.6 + some(3) * 0.2), right: right * (0.6 + some(4) * 0.2), glass, tyres: [flat(0), flat(1), flat(2), flat(3)], doors: [h.driver === 'out' ? 0.95 : 0, 0, 0, 0] }
}

/** Whoever drives it, at the wheel; or dead, down on it. */
function sit(b: Builder, id: string, isDead: boolean, as: As) {
  const gender = as.gender ?? genderOf(id)
  const look = as.look ?? lookOf(id, gender)
  const { hair, cloth, skin } = tonesOf(look)
  const lean = isDead ? 0.75 : -0.12
  b.in(SEAT.across, 0, SEAT.along - 0.12, 0, () => {
    const at = (up: number) => [0.42 + Math.cos(lean) * up, Math.sin(lean) * up] as const
    const [chestY, chestZ] = at(0.32)
    const [headY, headZ] = at(0.72)
    const isWoman = gender === 'female'
    b.part('box', cloth, 0, chestY + 0.1, chestZ, isWoman ? 0.36 : 0.42, 0.56, 0.24, lean)
    b.part('box', skin.face, 0, headY, headZ, 0.24, 0.26, 0.24, lean)
    b.part('box', hair, 0, headY + 0.1, headZ - 0.03, 0.27, 0.14, 0.27, lean)
    if (look.cut !== 'short') b.part('box', hair, 0, headY - 0.04, headZ - 0.13, 0.29, 0.36, 0.1, lean)
    for (const s of [-1, 1]) b.beam([s * 0.24, chestY + 0.22, chestZ], [s * (isDead ? 0.3 : 0.15), isDead ? 0.62 : 0.9, isDead ? 0.5 : 0.56], 0.1, cloth)
  })
  b.part('tube', '#1b1d1f', SEAT.across, 0.9, SEAT.along + 0.42, 0.17, 0.03, 0.17, 1.15)
}

function build(look: number, id = 0, harm: CarHarm | null = null): CarParts {
  const [body, lamps, brakes] = [new Builder(look + 11), new Builder(1), new Builder(1)]
  const kind = isTaxi(look) ? look : look % BODIES
  const h = harm && harmOf(look, id, harm)
  const design = designOf(kind)
  // (One sees that there is no one in a taxi.)
  const glass = (harm?.driver === 'player' || harm?.driver === 'machine') && !harm.isWreck ? new Builder(1) : null
  const wheels: WheelsTo = { b: new Builder(1), each: [] }
  if (h) wreck(body, kind, h, glass, wheels)
  else car(body, kind, wheels)
  if (harm && harm.driver !== 'out' && harm.driver !== 'machine' && !harm.isWreck) sit(body, harm.who ?? `driver ${id}`, harm.driver === 'dead', harm)
  if (kind === TAXI) sensors(body, ...design.loadAt, !!harm?.isWreck, harm?.eyes)
  else if (kind === TWO_SEATER) cameras(body, !!harm?.isWreck, harm?.eyes)
  else if (!harm?.isWreck) load(body, Math.floor(look / BODIES), ...design.loadAt)
  if (!harm?.isWreck) carLamps(design, h ?? {}, !!glass, lamps, brakes, isTaxi(kind) ? body : null)
  return { body: body.geometry(), lamps: lamps.geometry(), brakes: brakes.geometry(), glass: glass && glass.count ? glass.geometry() : null, wheels: { geometry: wheels.b.geometry(), each: wheels.each, many: partsOf(design) } }
}
/** One that has been harmed: its own, no other's. */
export const harmedParts = (look: number, id: number, harm: CarHarm) => build(look, id, harm)

const made = new Map<number, CarParts>()
export function carParts(look: number): CarParts {
  let parts = made.get(look)
  if (!parts) made.set(look, (parts = build(look)))
  return parts
}
export const isCarPart = (g: T.BufferGeometry) => [...made.values()].some((p) => p.body === g || p.lamps === g || p.brakes === g)
