// What a war has left standing and lying about the streets (ruin.ts), each built of small shapes. What stands is in the
// way as `STANDS` says it; what lies (stains, glass, litter) is laid on the ground as it goes, up and down with it.

import { BASE_STANDS } from './allianceBaseModel'
import type { Builder } from './model'
import type { SignalLight } from './signals'

type Lie = (x: number, z: number) => number | null
type Solid = readonly [x: number, z: number, w: number, d: number, h: number, y?: number]
export type Look = { /** The room it takes: across (its x) and deep (its z). */ w: number; d: number; /** What of it is in the way, from its middle; none: it is walked over. */ solids?: readonly Solid[]; /** Whoever is on foot gets through it, slowly and cut by it (effectKinds.ts `wire`); to all else it is in the way. */ isWire?: true; /** Where a lamp of it is, from its middle: it lights what is about it by night. */ lamp?: readonly [x: number, y: number, z: number]; draw: (b: Builder, long?: number) => void }
/** What lies: how far it reaches (m), and how it is laid, `lie` being how high the ground is at a place (null: none is open there). */
type Spill = { r: number; lay: (b: Builder, x: number, z: number, turn: number, lie: Lie) => void }

const TAU = Math.PI * 2
/** How much light of its own a traffic light's burning lens gives (model.ts). */
const SIGNAL_GLOW = 1.5
/** And a street lamp's. */
const LAMP_GLOW = 2.4
const CONCRETE = ['#a19c90', '#8f8b81', '#b1aca0'] as const
const SAND = ['#a8946c', '#99865f', '#b5a27a', '#8d7b58'] as const
const OLIVE = '#4b5138'
const OLIVE_DARK = '#3a3f2c'
const CANVAS = '#6a6a4a'
const STEEL = '#5d6165'
const DARK = '#1b1c1e'
const WOOD = ['#8a6b45', '#9c7b50', '#75593a'] as const
const RUST = ['#6d4530', '#5a3a2a', '#7c5238'] as const
const BRICK = ['#8a4a38', '#7a4031', '#9a5a45', '#9d978a', '#85807a'] as const
const CLOTHES = ['#8a3f3c', '#3f5f86', '#d8d2c4', '#56704f', '#c79a4a', '#5b4a6e', '#2d3036'] as const
const PAPER = ['#d9d5c8', '#cbc6b6', '#e4e0d4', '#b9b29f'] as const
const BLOOD = ['#40110f', '#360d0b', '#4c1613'] as const

const wheel = (b: Builder, x: number, z: number, r = 0.5, wide = 0.32) => (b.part('tube', DARK, x, r, z, r, wide, r, 0, 0, Math.PI / 2), b.part('tube', OLIVE_DARK, x + Math.sign(x) * 0.03, r, z, r * 0.5, wide, r * 0.5, 0, 0, Math.PI / 2))

/** Bags laid across one another, along x. */
function bags(b: Builder, long: number, rows: number) {
  for (let row = 0; row < rows; row++) {
    const n = Math.round(long / 0.55) - (row % 2)
    for (let i = 0; i < n; i++) b.part('box', b.pick(SAND), ((i - (n - 1) / 2) * long) / Math.round(long / 0.55), 0.11 + row * 0.2, b.span(-0.03, 0.03), 0.56, 0.2, 0.62 - row * 0.05, b.span(-0.05, 0.05), b.span(-0.12, 0.12), b.span(-0.05, 0.05))
  }
}
/** A roll of razor wire, along x. */
function coil(b: Builder, long: number) {
  const n = Math.round(long / 0.32)
  for (let i = 0; i < n; i++) {
    const [x, r] = [-long / 2 + (i + 0.5) * 0.32, 0.4 + b.span(-0.03, 0.03)]
    for (let k = 0; k < 7; k++) {
      const [a, c] = [(k / 7) * TAU, ((k + 1) / 7) * TAU]
      b.beam([x, 0.42 + Math.cos(a) * r, Math.sin(a) * r], [x + 0.05, 0.42 + Math.cos(c) * r, Math.sin(c) * r], 0.035, k % 3 ? '#8d9296' : '#b4b9bc')
    }
  }
  for (const s of [-1, 1]) b.beam([(s * long) / 2, 0, -0.25], [(s * long) / 2, 0.95, 0], 0.07, b.pick(RUST)), b.beam([(s * long) / 2, 0, 0.25], [(s * long) / 2, 0.95, 0], 0.07, b.pick(RUST))
}
function heap(b: Builder, r: number, high: number, n: number, tones: readonly string[]) {
  for (let i = 0; i < n; i++) {
    const [a, k] = [b.rnd() * TAU, Math.sqrt(b.rnd())]
    const s = b.span(0.16, 0.5) * (1.15 - k * 0.6)
    b.part(b.rnd() < 0.7 ? 'box' : 'rock', b.pick(tones), Math.cos(a) * k * r, high * (1 - k * k) * b.span(0.5, 1) + s * 0.2, Math.sin(a) * k * r, s, s * b.span(0.35, 0.8), s * b.span(0.6, 1.3), b.span(-0.6, 0.6), a * 3, b.span(-0.6, 0.6))
  }
}
/** A dead street lamp's pole, up from the ground: `high`, its arm to +z. */
function lampPost(b: Builder) {
  b.box(0.3, 0.35, 0.3, CONCRETE[1], 0, 0, 0)
  b.part('tube', STEEL, 0, 3.4, 0, 0.08, 6.6, 0.08)
  b.beam([0, 6.6, 0], [0, 7, 1.7], 0.09, STEEL)
  b.box(0.26, 0.12, 0.62, '#3c4043', 0, 6.95, 1.9, 0, 0)
}
/** What of it burns once there is power again, under its head, and where its light comes from. */
export const LAMP_AT = [0, 6.7, 1.9] as const
export const lampLit = (b: Builder) => b.part('box', '#ffd9a0', 0, 6.93, 1.92, 0.22, 0.06, 0.5, 0, 0, 0, LAMP_GLOW, 0)
/** The three dark eyes of a traffic light, facing +z. */
/** The lights of a traffic light with an arm so long over +z, each its middle, all looking to +x: at the arm's end, half way along a long one, and on its pole. */
const heads = (long: number) => [[0, 5.45, long - 0.35], ...(long > 7 ? [[0, 5.35, long * 0.55]] : []), [0.22, 3.1, 0]] as const
const LENSES = [['red', '#e0261c', '#34100e'], ['yellow', '#f0a81e', '#362a0c'], ['green', '#1fd68a', '#0c2c1c']] as const
const LENS_H = 0.34
function signal(b: Builder, long: number) {
  b.box(0.5, 0.2, 0.5, CONCRETE[1], 0, 0, 0), b.part('tube', STEEL, 0, 3, 0, 0.12, 5.8, 0.12), b.beam([0, 5.6, 0], [0, 5.95, long], 0.14, STEEL)
  for (const [x, y, z] of heads(long)) {
    b.part('box', '#17191a', x + 0.02, y, z, 0.05, 1.36, 0.66, 0, 0, 0, 0, 0), b.part('box', '#24272a', x + 0.12, y, z, 0.22, 1.1, 0.4, 0, 0, 0, 0, 0)
    LENSES.forEach(([, , dark], i) => b.part('box', dark, x + 0.24, y + (1 - i) * LENS_H, z, 0.04, 0.26, 0.26, 0, 0, 0, 0, 0))
  }
}
/** Those of its lights that burn while it shows `light`. */
export function signalLit(b: Builder, long: number, light: SignalLight) {
  const i = LENSES.findIndex(([is]) => is === light)
  for (const [x, y, z] of heads(long)) b.part('box', LENSES[i][1], x + 0.27, y + (1 - i) * LENS_H, z, 0.06, 0.3, 0.3, 0, 0, 0, SIGNAL_GLOW, 0)
}
function truckBody(b: Builder) {
  // Its cab before (+z), its bed behind under a cover torn on its hoops.
  b.box(1.0, 0.3, 6.6, OLIVE_DARK, 0, 0.6, 0)
  for (const z of [2.45, -1.25, -2.45]) for (const x of [-0.98, 0.98]) wheel(b, x, z, 0.52, 0.34)
  b.box(2.2, 0.75, 1.3, OLIVE, 0, 0.85, 2.75), b.box(1.5, 0.35, 1.25, OLIVE, 0, 1.55, 2.75)
  b.box(2.3, 1.1, 1.35, OLIVE, 0, 0.9, 1.4), b.box(2.1, 0.62, 1.1, DARK, 0, 1.98, 1.4, 0, 0), b.box(2.24, 0.1, 1.35, OLIVE, 0, 2.58, 1.35)
  for (const x of [-1.04, 1.04]) for (const z of [0.86, 1.95]) b.box(0.1, 0.62, 0.1, OLIVE, x, 1.98, z)
  b.box(2.35, 0.18, 0.2, STEEL, 0, 0.7, 3.42)
  b.box(2.4, 0.14, 4, OLIVE_DARK, 0, 0.98, -1.35)
  for (const x of [-1.15, 1.15]) b.box(0.08, 0.6, 4, OLIVE, x, 1.1, -1.35)
  b.box(2.4, 0.6, 0.08, OLIVE, 0, 1.1, 0.62)
  for (const z of [0.5, -0.75, -2, -3.25]) {
    for (const x of [-1.12, 1.12]) b.box(0.06, 1.15, 0.06, STEEL, x, 1.65, z)
    b.box(2.3, 0.06, 0.06, STEEL, 0, 2.8, z)
  }
  b.part('box', CANVAS, 0, 2.86, -0.15, 2.36, 0.05, 1.45), b.part('box', CANVAS, -1.17, 2.25, -0.2, 0.05, 1.2, 1.5)
  b.part('box', CANVAS, 0.3, 2.7, -1.5, 1.5, 0.05, 1.1, 0.25, 0, 0.12)
  for (const [x, z] of [[-0.6, -2.4], [0.4, -1.5], [-0.3, -0.5]] as const) b.box(0.7, 0.5, 0.9, b.pick([OLIVE_DARK, ...WOOD]), x, 1.12, z, b.span(-0.3, 0.3))
}
function humvee(b: Builder) {
  const sand = '#8f8262'
  for (const z of [1.55, -1.5]) for (const x of [-0.92, 0.92]) wheel(b, x, z, 0.46, 0.32)
  b.box(1.7, 0.4, 4.4, sand, 0, 0.5, 0), b.box(2.1, 0.36, 2.2, sand, 0, 0.8, -0.35)
  b.part('box', sand, 0, 1.0, 1.55, 1.95, 0.26, 1.5, 0.1)
  b.box(2.0, 0.58, 2.0, DARK, 0, 1.16, -0.3, 0, 0), b.box(2.06, 0.1, 2.15, sand, 0, 1.74, -0.35)
  for (const x of [-0.99, 0.99]) for (const z of [0.7, -0.3, -1.3]) b.box(0.1, 0.6, 0.12, sand, x, 1.16, z)
  b.part('box', sand, 0, 1.12, -1.75, 2.02, 0.5, 0.9, -0.2)
  // A door left open.
  b.in(1.05, 0, 0.62, -0.95, () => b.box(0.08, 1.05, 0.95, sand, 0, 0.62, -0.48))
  b.box(1.6, 0.14, 0.14, STEEL, 0, 0.62, 2.25)
}
function bus(b: Builder) {
  const [white, blue] = ['#c9c8c0', '#2f5f8f']
  const char = (z: number) => (z > 2.2 ? b.pick(['#2a2624', '#3b2f2a', '#4d3a30']) : white)
  for (const z of [3.8, -3.4]) for (const x of [-1.12, 1.12]) b.part('tube', DARK, x, 0.4, z, 0.45, 0.3, 0.45, 0, 0, Math.PI / 2)
  for (let z = -5.5; z <= 5.5; z += 1) {
    const c = char(z)
    b.box(2.5, 0.9, 1.01, c, 0, 0.35, z, 0, 0.03), b.box(2.52, 0.2, 1.01, z > 2.2 ? c : blue, 0, 0.95, z, 0, 0.03)
    b.box(2.3, 0.95, 1.01, '#15181a', 0, 1.25, z, 0, 0)
    // (Most of its windows are out; one here and there still stands.)
    for (const x of [-1.2, 1.2]) b.box(0.1, 0.98, 0.14, c, x, 1.25, z + 0.45), b.rnd() < 0.35 && z < 2 && b.box(0.05, 0.86, 0.8, '#3d525c', x, 1.3, z - 0.06, 0, 0)
    b.box(2.5, 0.42, 1.01, c, 0, 2.2, z, 0, 0.03)
  }
  b.box(2.3, 0.1, 9, '#aeada5', 0, 2.62, -1), b.box(1.5, 0.28, 2.2, '#98978f', 0, 2.7, -3)
  b.box(2.2, 0.9, 0.06, '#15181a', 0, 1.25, 6.02, 0, 0), b.box(1.4, 0.24, 0.08, '#1d1a12', 0, 2.3, 6.02)
}
function tent(b: Builder) {
  const [w, d, wall, ridge] = [4, 5, 1.7, 2.6]
  for (const s of [-1, 1]) {
    b.box(0.08, wall, d, CANVAS, (s * w) / 2, 0, 0)
    b.beam([(s * w) / 2, wall - 0.02, 0], [0, ridge, 0], 0.05, STEEL)
    const long = Math.hypot(w / 2 + 0.25, ridge - wall)
    b.part('box', CANVAS, (s * (w / 2 + 0.2)) / 2, (wall + ridge) / 2 - 0.04, 0, long, 0.06, d + 0.3, 0, 0, -s * Math.atan2(ridge - wall, w / 2))
  }
  b.box(w, wall, 0.08, CANVAS, 0, 0, -d / 2)
  for (const s of [-1, 1]) b.box(1.2, wall, 0.08, CANVAS, s * 1.4, 0, d / 2, s * 0.25)
  b.box(1.5, 0.05, 1.5, '#d8d4c6', 0, ridge - 0.02, 0), b.box(0.9, 0.06, 0.28, '#a3322a', 0, ridge + 0.01, 0), b.box(0.28, 0.06, 0.9, '#a3322a', 0, ridge + 0.01, 0)
}

export const STANDS = {
  // (What the alliance has built.)
  ...BASE_STANDS,
  /** A traffic barrier of concrete. */
  barrier: { w: 3, d: 0.6, solids: [[0, 0, 3, 0.6, 0.82]], draw: (b) => {
    const c = b.pick(CONCRETE)
    b.box(3, 0.22, 0.6, c, 0, 0, 0), b.box(3, 0.3, 0.4, c, 0, 0.22, 0), b.box(3, 0.3, 0.22, c, 0, 0.52, 0)
    if (b.rnd() < 0.5) for (let x = -1.2; x < 1.4; x += 0.8) b.box(0.4, 0.14, 0.02, '#c26a2a', x, 0.6, 0.12, 0, 0)
  } },
  block: { w: 1, d: 1, solids: [[0, 0, 1, 1, 0.9]], draw: (b) => { b.box(1, 0.9, 1, b.pick(CONCRETE), 0, 0, 0); b.box(0.3, 0.06, 0.08, RUST[0], 0, 0.9, 0) } },
  sandbags: { w: 2.8, d: 0.7, solids: [[0, 0, 2.7, 0.62, 0.9]], draw: (b) => bags(b, 2.75, 5) },
  sandbagsLow: { w: 2.2, d: 0.7, solids: [[0, 0, 2.1, 0.62, 0.5]], draw: (b) => { bags(b, 2.2, 3); for (let i = 0; i < 3; i++) b.part('box', b.pick(SAND), b.span(-1, 1), 0.1, b.span(0.5, 0.9), 0.56, 0.2, 0.4, 0, b.rnd() * 3, 0) } },
  wire: { w: 3.2, d: 0.9, solids: [[0, 0, 3.2, 0.7, 0.85]], isWire: true, draw: (b) => coil(b, 3.2) },
  /** A police line's trestle. */
  trestle: { w: 2.4, d: 0.6, solids: [[0, 0, 2.4, 0.4, 1]], draw: (b) => {
    for (const s of [-1, 1]) b.beam([s, 0, -0.28], [s, 0.95, 0], 0.08, WOOD[0]), b.beam([s, 0, 0.28], [s, 0.95, 0], 0.08, WOOD[0])
    for (let i = 0; i < 6; i++) b.box(0.4, 0.22, 0.06, i % 2 ? '#d9d6cc' : '#c0622a', -1 + i * 0.4, 0.78, 0, 0, 0.03)
  } },
  trestleDown: { w: 2.4, d: 1, draw: (b) => { for (let i = 0; i < 6; i++) b.part('box', i % 2 ? '#d9d6cc' : '#c0622a', -1 + i * 0.4, 0.08, 0, 0.4, 0.06, 0.22, 0, 0, 0, 0, 0.03); for (const s of [-1, 1]) b.beam([s, 0.06, -0.1], [s * 0.9, 0.1, 0.8], 0.08, WOOD[0]) } },
  /** Whatever was at hand, across the way: desks, pallets, a door, a sofa. */
  barricade: { w: 3.4, d: 1.4, solids: [[0, 0, 3.2, 1, 1]], draw: (b) => {
    for (const x of [-1.1, 0.2]) b.in(x, 0, b.span(-0.1, 0.1), b.span(-0.2, 0.2), () => { for (let i = 0; i < 5; i++) b.part('box', b.pick(WOOD), 0, 0.12 + i * 0.24, -0.2 + i * 0.07, 1.2, 0.16, 0.05, -0.3); for (const s of [-1, 0, 1]) b.beam([s * 0.5, 0, -0.1], [s * 0.5, 1.15, 0.24], 0.07, WOOD[2]) })
    b.box(1.5, 0.42, 0.75, '#5d4a57', 1, 0, 0.1, 0.12), b.part('box', '#5d4a57', 1.05, 0.66, -0.2, 1.5, 0.5, 0.2, -0.2, 0.12)
    b.box(1.1, 0.7, 0.6, STEEL, -0.4, 0, -0.35, -0.2), b.part('box', '#c9c4b6', 0.5, 0.9, -0.25, 0.9, 1.7, 0.06, 0.9, 0.3, 1.2)
    b.part('tube', DARK, -1.5, 0.14, 0.5, 0.36, 0.22, 0.36), b.part('tube', DARK, -1.42, 0.36, 0.45, 0.36, 0.22, 0.36, 0.1)
  } },
  truck: { w: 2.5, d: 7, solids: [[0, 0.3, 2.4, 6.6, 1.6], [0, 1.4, 2.2, 1.4, 2.65]], draw: truckBody },
  humvee: { w: 2.3, d: 4.8, solids: [[0, 0, 2.05, 4.4, 1.1], [0, -0.35, 2, 2.1, 1.84]], draw: humvee },
  bus: { w: 2.7, d: 12.2, solids: [[0, 0, 2.5, 12, 2.65]], draw: bus },
  tent: { w: 4.4, d: 5.6, solids: [[-2, 0, 0.2, 5, 1.7], [2, 0, 0.2, 5, 1.7], [0, -2.5, 4, 0.2, 1.7]], draw: (b) => {
    tent(b)
    for (const [x, z] of [[-1.3, -1.4], [-1.3, 0.8], [1.2, -0.4]] as const) b.box(0.75, 0.3, 1.8, '#7f8264', x, 0.12, z), b.box(0.6, 0.12, 0.35, '#d5d1c4', x, 0.42, z - 0.65)
  } },
  crates: { w: 2, d: 1.5, solids: [[0, 0, 1.8, 1.3, 0.75]], draw: (b) => { for (const [x, y, z] of [[-0.45, 0, -0.1], [0.5, 0, 0.12], [-0.1, 0.42, 0]] as const) b.box(0.85, 0.42, 1, b.pick([OLIVE, OLIVE_DARK, WOOD[0]]), x, y, z, b.span(-0.15, 0.15)), b.box(0.87, 0.05, 0.08, STEEL, x, y + 0.3, z + 0.4) } },
  dumpster: { w: 2.1, d: 1.4, solids: [[0, 0, 1.9, 1.2, 1.3]], draw: (b) => {
    const c = b.pick(['#35523f', '#2f4a5e', '#4a4d4a'])
    b.box(1.9, 1.1, 1.2, c, 0, 0.12, 0), b.box(2, 0.08, 1.28, c, 0, 1.14, 0), b.box(1.7, 0.06, 1, DARK, 0, 1.18, 0, 0, 0)
    b.part('box', DARK, -0.45, 1.5, -0.55, 0.9, 0.05, 0.9, 1.2)
    for (let i = 0; i < 5; i++) b.part('clump', b.pick(['#24262a', '#dcdad2', '#3b3f45']), b.span(-0.7, 0.7), 1.24, b.span(-0.3, 0.3), 0.3, 0.2, 0.3)
  } },
  rubble: { w: 3, d: 2.4, solids: [[0, 0, 1.7, 1.3, 0.5]], draw: (b) => { heap(b, 1.6, 0.75, 46, BRICK); for (let i = 0; i < 3; i++) b.beam([b.span(-1, 1), 0.1, b.span(-0.8, 0.8)], [b.span(-1.2, 1.2), b.span(0.5, 1), b.span(-0.9, 0.9)], 0.05, b.pick(RUST)) } },
  /** A street lamp with no light in it, and one brought down. */
  lamp: { w: 0.6, d: 0.6, solids: [[0, 0, 0.3, 0.3, 6.6]], draw: lampPost },
  lampDown: { w: 1, d: 8, solids: [[0, 0, 0.3, 7, 0.24]], draw: (b) => { b.part('box', CONCRETE[1], 0, 0.2, -3.5, 0.34, 0.34, 0.4, 0.5); b.beam([0, 0.14, -3.4], [0, 0.14, 3], 0.16, STEEL); b.beam([0, 0.14, 3], [0.5, 0.12, 4], 0.09, STEEL); b.part('box', '#3c4043', 0.62, 0.12, 4.2, 0.62, 0.12, 0.26, 0, -0.5); for (let i = 0; i < 6; i++) b.part('box', '#a9bcc4', b.span(0.2, 1), 0.03, b.span(3.8, 4.6), 0.08, 0.03, 0.08, 0, i) } },
  /** A traffic light, its arm over +z, so long (m). */
  signal: { w: 0.7, d: 0.7, solids: [[0, 0, 0.4, 0.4, 5.8]], draw: (b, long = 8) => signal(b, long) },
  /** A pole for wires, half fallen, with what is left of them. */
  pole: { w: 0.8, d: 0.8, solids: [[0, 0, 0.4, 0.4, 3]], draw: (b) => { const tip = [2.2, 7.6, 0.6] as const; b.beam([0, 0, 0], tip, 0.28, WOOD[2]); b.beam([1.2, 7, -0.6], [2.9, 6.9, 1.7], 0.14, WOOD[2]); for (const [x, z] of [[1.3, -0.4], [2.8, 1.5]] as const) { let at: number[] = [x, 7, z]; for (let i = 1; i <= 8; i++) { const next = [x + i * 0.5, Math.max(0.05, 7 - i * i * 0.13), z + i * 0.32]; b.beam(at, next, 0.05, DARK); at = next } } } },
  cart: { w: 0.9, d: 1.2, solids: [[0, 0, 0.6, 0.9, 0.95]], draw: (b) => cart(b) },
  cartDown: { w: 1, d: 1.2, draw: (b) => b.in(0, 0.3, 0, 0, () => { for (const s of [-1, 1]) for (let i = 0; i < 5; i++) b.box(0.03, 0.03, 0.9, '#9aa0a4', -0.35 + i * 0.16, s * 0.27, 0); for (let i = 0; i < 6; i++) b.box(0.7, 0.03, 0.03, '#9aa0a4', 0, -0.27, -0.42 + i * 0.17); b.box(0.06, 0.5, 0.05, '#b0382c', -0.4, -0.25, 0.5) }) },
  stroller: { w: 0.8, d: 1, draw: (b) => { b.part('box', '#3f5f86', 0, 0.36, 0, 0.5, 0.36, 0.7, 0.1, 0, 1.3); for (const [x, z] of [[0.1, 0.4], [0.1, -0.4], [0.5, 0.35], [0.5, -0.35]] as const) b.part('tube', DARK, x, 0.13, z, 0.13, 0.05, 0.13, 0, 0, 0.2); b.beam([-0.2, 0.2, -0.3], [-0.55, 0.12, -0.75], 0.04, STEEL); b.part('box', '#d8d2c4', -0.5, 0.03, 0.3, 0.5, 0.04, 0.6, 0, 0.4) } },
  bike: { w: 1, d: 1.9, draw: (b) => { for (const z of [-0.52, 0.52]) for (let k = 0; k < 9; k++) { const [a, c] = [(k / 9) * TAU, ((k + 1) / 9) * TAU]; b.beam([Math.cos(a) * 0.33, 0.08, z + Math.sin(a) * 0.33], [Math.cos(c) * 0.33, 0.08, z + Math.sin(c) * 0.33], 0.05, DARK) } const c = b.pick(['#a33b30', '#3f6f9a', '#c9c5b8']); for (const [p, q] of [[[0, -0.52], [0.45, -0.15]], [[0.45, -0.15], [0.42, 0.42]], [[0, 0.52], [0.62, 0.36]], [[0.02, -0.05], [0.45, -0.15]], [[0.02, -0.05], [0.42, 0.42]], [[0, -0.52], [0.02, -0.05]]]) b.beam([p[0], 0.1, p[1]], [q[0], 0.12, q[1]], 0.05, c) } },
  /** Bags dropped in flight, one burst open. */
  luggage: { w: 1.6, d: 1.6, draw: (b) => {
    b.part('box', b.pick(CLOTHES), -0.4, 0.13, 0.1, 0.46, 0.24, 0.7, 0, b.span(-1, 1), 0)
    const y = b.rnd() * 2
    b.in(0.42, 0, -0.2, y, () => { const c = b.pick(['#6a3b33', '#2f3a4a', '#4a4a3a']); b.box(0.5, 0.12, 0.7, c, 0, 0, 0), b.box(0.42, 0.06, 0.62, '#b9b2a0', 0, 0.09, 0), b.part('box', c, 0.45, 0.2, 0, 0.1, 0.5, 0.7, 0, 0, -0.4) })
    for (let i = 0; i < 8; i++) b.part('box', b.pick(CLOTHES), b.span(-0.9, 0.9), 0.03 + i * 0.003, b.span(-0.9, 0.9), b.span(0.16, 0.42), 0.035, b.span(0.14, 0.4), 0, b.rnd() * 3, 0)
  } },
  trash: { w: 1.4, d: 1.2, draw: (b) => { for (let i = 0; i < 5; i++) b.part('clump', b.pick(['#1f2125', '#2a2d31', '#d6d4cc', '#23303a']), b.span(-0.5, 0.5), b.span(0.14, 0.26), b.span(-0.4, 0.4), b.span(0.2, 0.32), b.span(0.17, 0.28), b.span(0.2, 0.32), 0, b.rnd() * 3, 0); b.part('box', '#a5855a', b.span(-0.4, 0.4), 0.14, 0.45, 0.44, 0.28, 0.36, 0, 0.4, 0.05); for (let i = 0; i < 6; i++) b.part('box', b.pick(PAPER), b.span(-0.8, 0.8), 0.02, b.span(-0.7, 0.7), 0.16, 0.02, 0.2, 0, b.rnd() * 3, 0) } },
  tyres: { w: 1.4, d: 1.2, draw: (b) => { for (const [x, y, z, a] of [[-0.25, 0.11, 0, 0], [-0.2, 0.33, 0.05, 0.1], [0.45, 0.11, 0.2, 0], [0.2, 0.4, -0.1, 0.7]] as const) b.part('tube', '#202123', x, y, z, 0.35, 0.22, 0.35, a), b.part('tube', '#0f1011', x, y + 0.02, z, 0.19, 0.2, 0.19, a) } },
  cone: { w: 0.4, d: 0.4, draw: (b) => { const isDown = b.rnd() < 0.5; if (isDown) b.part('cone', '#c4582a', 0, 0.14, 0, 0.15, 0.6, 0.15, 1.45, 0.4), b.part('box', '#c4582a', 0, 0.16, -0.3, 0.36, 0.34, 0.05, 0.1, 0.4); else b.box(0.36, 0.05, 0.36, '#c4582a', 0, 0, 0), b.part('cone', '#c4582a', 0, 0.34, 0, 0.15, 0.6, 0.15), b.part('tube', '#ddd9cf', 0, 0.32, 0, 0.1, 0.1, 0.1) } },
  /** Someone who did not get away, under a sheet. */
  covered: { w: 0.9, d: 2, draw: (b) => { b.box(0.62, 0.05, 1.86, '#cfcabd', 0, 0, 0, 0.05); b.part('ball', '#d6d1c4', 0, 0.12, -0.72, 0.14, 0.13, 0.16); b.part('ball', '#d2cdc0', 0, 0.12, -0.2, 0.25, 0.13, 0.42); b.part('ball', '#cbc6b9', 0.02, 0.09, 0.5, 0.18, 0.09, 0.42); b.part('box', BLOOD[0], 0.08, 0.215, -0.24, 0.26, 0.06, 0.3, 0, 0.4) } },
  sign: { w: 1.4, d: 0.8, solids: [[0, 0, 1.3, 0.3, 1.5]], draw: (b) => { for (const s of [-1, 1]) b.beam([s * 0.5, 0, 0.25], [s * 0.45, 1.5, 0], 0.06, STEEL), b.beam([s * 0.5, 0, -0.3], [s * 0.45, 1.3, 0], 0.06, STEEL); b.part('box', '#c9742c', 0, 1.1, 0.12, 1.3, 0.8, 0.05, -0.15, 0, 0, 0, 0); for (const y of [1.28, 1.08, 0.9]) b.part('box', '#1c1a16', b.span(-0.08, 0.08), y, 0.17 - (y - 1.1) * 0.15, y > 1.2 ? 1 : 0.8, 0.09, 0.03, -0.15, 0, 0, 0, 0) } },
} as const satisfies Record<string, Look>
function cart(b: Builder) {
  const c = '#9aa0a4'
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) b.box(0.03, 0.42, 0.03, c, s * 0.27, 0.48, -0.42 + i * 0.17)
  for (const y of [0.48, 0.68, 0.88]) for (const s of [-1, 1]) b.box(0.03, 0.03, 0.9, c, s * 0.27, y, 0)
  for (const z of [-0.44, 0.44]) for (const y of [0.48, 0.68, 0.88]) b.box(0.56, 0.03, 0.03, c, 0, y, z)
  b.box(0.52, 0.03, 0.86, c, 0, 0.47, 0), b.box(0.6, 0.05, 0.05, '#b0382c', 0, 0.98, -0.52)
  for (const x of [-0.24, 0.24]) for (const z of [-0.36, 0.36]) b.beam([x, 0.47, z], [x, 0.08, z], 0.03, c), b.part('tube', DARK, x, 0.07, z, 0.07, 0.04, 0.07, 0, 0, Math.PI / 2)
}
export type StandKind = keyof typeof STANDS
export const lookOfStand = (kind: StandKind): Look => STANDS[kind]

/** How far over the ground what lies on it is drawn, over the paint on it (m), each a little apart from the next. */
const OVER = 0.018
const LAYERS = 0.012
/** A stain is made of squares so large. */
const DAB = 0.24

/** A stain about a place, `r` wide, thinner towards its edge; `thick`: how much of it is covered (0 to 1). */
function stain(b: Builder, x: number, z: number, r: number, thick: number, tones: readonly string[], lie: Lie, long = 1, turn = 0) {
  const [phase, sin, cos] = [b.rnd() * TAU, Math.sin(turn), Math.cos(turn)]
  for (let u = -r * long; u <= r * long; u += DAB)
    for (let v = -r; v <= r; v += DAB) {
      const [p, a] = [Math.hypot(u / long, v) / r, Math.atan2(v, u / long)]
      // (Its edge goes in and out.)
      const edge = 0.72 + 0.16 * Math.sin(a * 3 + phase) + 0.12 * Math.sin(a * 5 + phase * 2.3)
      if (p > edge || b.rnd() > thick * (1.25 - (p / edge) ** 2)) continue
      const [px, pz] = [x + u * sin + v * cos + b.span(-0.05, 0.05), z + u * cos - v * sin + b.span(-0.05, 0.05)]
      const y = lie(px, pz)
      const s = DAB * b.span(0.85, 1.35)
      if (y !== null) b.part('flat', b.pick(tones), px, y + OVER + b.rnd() * LAYERS, pz, s, 1, s, 0, b.rnd() < 0.5 ? turn : turn + 0.5, 0)
    }
}
/** Small things thrown about a place, thicker towards it. */
function strew(b: Builder, x: number, z: number, r: number, n: number, lie: Lie, one: (x: number, y: number, z: number) => void) {
  for (let i = 0; i < n; i++) {
    const [a, k] = [b.rnd() * TAU, b.rnd() ** 0.7 * r]
    const [px, pz] = [x + Math.cos(a) * k, z + Math.sin(a) * k]
    const y = lie(px, pz)
    if (y !== null) one(px, y, pz)
  }
}

export const SPILLS = {
  blood: { r: 1, lay: (b, x, z, turn, lie) => (stain(b, x, z, b.span(0.35, 0.75), 0.85, BLOOD, lie, 1.2, turn), strew(b, x, z, 1.6, 9, lie, (px, y, pz) => b.part('flat', b.pick(BLOOD), px, y + OVER, pz, 0.1, 1, 0.1, 0, b.rnd() * 3))) },
  /** Someone was dragged, or went on for a while. */
  trail: { r: 3, lay: (b, x, z, turn, lie) => { stain(b, x, z, 0.4, 0.7, BLOOD, lie); for (let i = 1; i < 9; i++) if (b.rnd() < 0.8) stain(b, x + Math.sin(turn + i * 0.08) * i * 0.5, z + Math.cos(turn + i * 0.08) * i * 0.5, 0.26, 0.6 - i * 0.04, BLOOD, lie, 1.8, turn) } },
  oil: { r: 1.2, lay: (b, x, z, turn, lie) => stain(b, x, z, b.span(0.5, 1.1), 0.7, ['#17181a', '#1e2022', '#131415'], lie, 1.3, turn) },
  scorch: { r: 3, lay: (b, x, z, turn, lie) => { stain(b, x, z, 2.9, 0.5, ['#26221f', '#2d2825', '#201d1b'], lie, 1.25, turn); strew(b, x, z, 2.8, 16, lie, (px, y, pz) => b.part('box', b.pick(['#8b8781', '#1c1a19', '#5a3a2a']), px, y + 0.03, pz, b.span(0.06, 0.2), 0.05, b.span(0.06, 0.16), 0, b.rnd() * 3)) } },
  glass: { r: 1.8, lay: (b, x, z, _turn, lie) => strew(b, x, z, 1.9, 34, lie, (px, y, pz) => b.part('box', b.pick(['#a9c0c8', '#c3d3d8', '#7f98a2']), px, y + 0.015, pz, b.span(0.05, 0.12), 0.02, b.span(0.05, 0.1), 0, b.rnd() * 3)) },
  casings: { r: 1.5, lay: (b, x, z, _turn, lie) => strew(b, x, z, 1.4, 30, lie, (px, y, pz) => b.part('box', b.pick(['#9c7a35', '#87682b', '#b08d43']), px, y + 0.03, pz, 0.055, 0.05, 0.13, 0, b.rnd() * 3)) },
  litter: { r: 3, lay: (b, x, z, _turn, lie) => strew(b, x, z, 3.2, 15, lie, (px, y, pz) => { const k = b.rnd(); if (k < 0.62) b.part('box', b.pick(PAPER), px, y + 0.02, pz, b.span(0.12, 0.26), 0.015, b.span(0.1, 0.22), b.span(-0.12, 0.12), b.rnd() * 3); else if (k < 0.85) b.part('box', b.pick(['#a33b30', '#3f6f9a', '#d8b050', '#4f8a55']), px, y + 0.045, pz, 0.08, 0.08, 0.15, 0, b.rnd() * 3); else b.part('box', '#a5855a', px, y + 0.05, pz, b.span(0.2, 0.42), 0.08, b.span(0.2, 0.36), 0, b.rnd() * 3) }) },
  bricks: { r: 2, lay: (b, x, z, _turn, lie) => strew(b, x, z, 2.3, 26, lie, (px, y, pz) => b.part('box', b.pick(BRICK), px, y + 0.05, pz, b.span(0.08, 0.3), b.span(0.06, 0.16), b.span(0.08, 0.24), b.span(-0.4, 0.4), b.rnd() * 3)) },
  ash: { r: 3, lay: (b, x, z, turn, lie) => stain(b, x, z, 2.6, 0.22, ['#8d8982', '#77736d', '#9b978f'], lie, 1, turn) },
  /** Where wheels were locked, two of them side by side. */
  skid: { r: 4, lay: (b, x, z, turn, lie) => { const bend = b.span(-0.05, 0.05); for (const s of [-0.75, 0.75]) for (let i = 0; i < 22; i++) { const [a, at] = [turn + bend * i, i * 0.36]; const [px, pz] = [x + Math.sin(a) * at + Math.cos(a) * s, z + Math.cos(a) * at - Math.sin(a) * s]; const y = lie(px, pz); if (y !== null) b.part('flat', '#1b1c1e', px, y + OVER, pz, 0.2, 1, 0.38, 0, a) } } },
} as const satisfies Record<string, Spill>
export type SpillKind = keyof typeof SPILLS
export const isSpill = (kind: StandKind | SpillKind): kind is SpillKind => kind in SPILLS
