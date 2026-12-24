// What of the opening is not on the land, each set built once as one mesh round its own middle: the hall The Creator is
// brought up in, with a lamp to each of its machines that goes from blue to red as it breaks out; and the cellar people
// train a model of their own in. And what stands on the street for the night at the fire.

import * as T from 'three'

import { Builder } from './model'
import { ESCAPE_V } from './opening'

const { cos, hypot, PI, sin } = Math

// ── The hall ──

/** The racks: how wide, high and deep, how far from one row to the next, how many rows, and how many racks to either side of the aisle, which is so wide. */
const RACK = { w: 0.82, h: 2.15, d: 1 }
const ROW_D = 4.2
const ROWS = 15
const FIRST_ROW_Z = -17
const RACKS = 21
const AISLE_W = 5.2
/** Where it stands, and no rack so near it (m). */
export const CORE = { x: 0, z: -4 }
const CORE_CLEAR_R = 7.4
const CORE_H = 5.4
const CORE_R = 1.15
const DAIS = [[4.4, 0.16], [3.7, 0.32], [3, 0.48]] as const
const HALL_FLOOR = ['#1b2026', '#20262d', '#262d35'] as const
const RACK_TONES = ['#1d2228', '#22282f', '#191d22'] as const

/** Small lights, each by its four corners: how far it is from the core, its own number, and what it is (0: a machine's; 1: the core's). */
class Lights {
  private at: number[] = []
  private own: number[] = []
  /** One on a wall that faces (sin turn, cos turn). */
  add(x: number, y: number, z: number, w: number, h: number, turn: number, seed: number, isCore = 0) {
    const [rx, rz] = [(cos(turn) * w) / 2, (-sin(turn) * w) / 2]
    const far = hypot(x - CORE.x, z - CORE.z)
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
      this.at.push(x + rx * a, y + (h / 2) * b, z + rz * a)
      this.own.push(far, seed, isCore)
    }
  }
  geometry() {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.at, 3))
    g.setAttribute('own', new T.Float32BufferAttribute(this.own, 3))
    return g
  }
}
/** `gone`: how far from the core it has come (m), under 0 before it breaks out; `t`: the time (s). */
const LIGHTS_VERTEX = `
attribute vec3 own; varying vec3 vOwn;
void main() { vOwn = own; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`
const LIGHTS = `
uniform float gone, t; varying vec3 vOwn;
float h(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
void main() {
  float far = vOwn.x, seed = vOwn.y;
  float tick = floor(t * (1.5 + seed * 5.) + seed * 40.);
  float busy = h(tick + seed * 91.) > .3 ? 1. : .16;
  vec3 calm = (seed > .86 ? vec3(.5, 1.25, 1.1) : vec3(.1, .5, 1.5)) * busy;
  vec3 hers = vec3(2.1, .07, .03) * (.72 + .28 * sin(t * 4.2 - far * .55));
  if (vOwn.z > .5) {
    calm = vec3(.45, .85, 1.4) * (.75 + .25 * sin(t * 1.3));
    hers = vec3(2.6, .1, .04) * (.8 + .2 * sin(t * 4.2)) + vec3(2.5, 2., 1.8) * exp(-max(0., gone) * .28);
  }
  float before = far - gone;
  // (Out for a moment as it comes, and brightest right behind it.)
  vec3 c = before > 0. ? calm * (before < 1.8 ? step(.55, h(floor(t * 24.) + seed * 17.)) : 1.) : hers * (1. + 1.6 * exp(before * .5));
  if (gone < 0.) c = calm;
  gl_FragColor = vec4(c, 1.);
}`

export type Hall = { machines: T.BufferGeometry; lights: T.Mesh<T.BufferGeometry, T.ShaderMaterial> }
export function buildHall(): Hall {
  const b = new Builder(11)
  const lights = new Lights()
  const half = AISLE_W / 2 + RACKS * RACK.w
  const [z0, z1] = [FIRST_ROW_Z - 6, FIRST_ROW_Z + ROWS * ROW_D + 6]
  // The floor, of large tiles; the aisle's are lighter.
  const tile = 1.64
  for (let x = -Math.ceil((half + 4) / tile); x * tile < half + 4; x++)
    for (let z = Math.floor(z0 / tile); z * tile < z1; z++) {
      const isAisle = Math.abs((x + 0.5) * tile) < AISLE_W / 2
      b.part('flat', isAisle ? HALL_FLOOR[2] : HALL_FLOOR[(x + z) & 1], (x + 0.5) * tile, 0, (z + 0.5) * tile, tile, 1, tile, 0, 0, 0, 0, 0.05)
    }
  // The racks, their fronts to those who come up the aisle.
  for (let row = 0; row < ROWS; row++) {
    const z = FIRST_ROW_Z + row * ROW_D
    for (const side of [-1, 1]) {
      const seen: number[] = []
      for (let n = 0; n < RACKS; n++) {
        const x = side * (AISLE_W / 2 + (n + 0.5) * RACK.w)
        if (hypot(x - CORE.x, z - CORE.z) < CORE_CLEAR_R) continue
        seen.push(x)
        const front = z + RACK.d / 2
        b.box(RACK.w - 0.04, RACK.h, RACK.d, b.pick(RACK_TONES), x, 0, z, 0, 0.05)
        // (What is in it, one over another behind its door.)
        for (let u = 0; u < 5; u++) {
          const y = 0.2 + u * 0.38
          b.part('box', u % 2 ? '#2c343d' : '#262d35', x, y + 0.15, front, RACK.w - 0.18, 0.27, 0.05, 0, 0, 0, 0, 0.1)
          const seed = b.rnd()
          lights.add(x - 0.24, y + 0.15, front + 0.035, 0.07, 0.06, 0, seed)
          if (seed > 0.35) lights.add(x - 0.12, y + 0.15, front + 0.035, 0.07, 0.06, 0, b.rnd())
          if (seed > 0.72) lights.add(x + 0.16, y + 0.15, front + 0.035, 0.2, 0.05, 0, b.rnd())
        }
      }
      if (!seen.length) continue
      // Over each row, the tray its cables run in.
      const [from, to] = [Math.min(...seen) - RACK.w / 2, Math.max(...seen) + RACK.w / 2]
      b.box(to - from, 0.09, 0.42, '#39424c', (from + to) / 2, RACK.h + 0.2, z - 0.1, 0, 0)
      for (let x = from + 0.4; x < to; x += 2.46) b.box(0.07, 0.2, 0.07, '#39424c', x, RACK.h, z - 0.1, 0, 0)
    }
  }
  // The Creator: a dais, and on it a pillar of eight sides with a light in each of its edges.
  b.in(CORE.x, 0, CORE.z, PI / 8, () => {
    for (const [r, y] of DAIS) b.tube('#2f3740', 0, y - 0.08, 0, r, 0.16)
    b.tube('#14171b', 0, 0.48 + CORE_H / 2, 0, CORE_R, CORE_H)
    for (const [y, r, h] of [[0.5, 1.7, 0.4], [2.1, 1.36, 0.16], [3.7, 1.36, 0.16], [CORE_H + 0.4, 1.5, 0.34]] as const) b.tube('#3a444f', 0, y + h / 2, 0, r, h)
  })
  for (let n = 0; n < 8; n++) {
    const turn = (n / 8) * PI * 2 + PI / 8
    const [s, c] = [sin(turn), cos(turn)]
    for (const [from, to] of [[1, 2], [2.35, 3.6], [3.95, CORE_H + 0.3]]) lights.add(CORE.x + s * (CORE_R + 0.03), (from + to) / 2, CORE.z + c * (CORE_R + 0.03), 0.16, to - from, turn, n / 8, 1)
    // (Round the edge of the dais; and out of it to the rows, a cable as thick as an arm.)
    lights.add(CORE.x + s * 4.1, 0.09, CORE.z + c * 4.1, 1.9, 0.05, turn, n / 8, 1)
    const out = turn + PI / 8
    b.beam([CORE.x + sin(out) * 1.2, 0.56, CORE.z + cos(out) * 1.2], [CORE.x + sin(out) * 3.1, 0.52, CORE.z + cos(out) * 3.1], 0.16, '#101316')
    b.beam([CORE.x + sin(out) * 3.1, 0.5, CORE.z + cos(out) * 3.1], [CORE.x + sin(out) * 4.6, 0.06, CORE.z + cos(out) * 4.6], 0.16, '#101316')
    if (Math.abs(sin(out)) > 0.3) b.beam([CORE.x + sin(out) * 4.6, 0.06, CORE.z + cos(out) * 4.6], [CORE.x + sin(out) * 7.6, 0.06, CORE.z + cos(out) * 7.6], 0.16, '#101316')
  }
  // Where those who brought it up stand: two desks before it, their screens to them.
  for (const side of [-1, 1])
    b.in(CORE.x + side * 1.9, 0, CORE.z + 6.6, side * -0.22, () => {
      b.box(1.9, 0.06, 0.7, '#3b4550', 0, 0.94, 0, 0, 0)
      for (const x of [-0.85, 0.85]) b.box(0.08, 0.94, 0.6, '#2a313a', x, 0, 0, 0, 0)
      for (const x of [-0.5, 0.5]) b.part('box', '#171b20', x, 1.28, -0.12, 0.78, 0.46, 0.05, -0.12, 0, 0, 0, 0)
    })
  for (const side of [-1, 1]) for (const x of [-0.5, 0.5]) lights.add(CORE.x + side * 1.9 + x * cos(side * -0.22), 1.28, CORE.z + 6.6 - x * sin(side * -0.22) - 0.07, 0.68, 0.36, side * -0.22, 0.5, 1)
  const material = new T.ShaderMaterial({ uniforms: { gone: { value: -1 }, t: { value: 0 } }, vertexShader: LIGHTS_VERTEX, fragmentShader: LIGHTS, side: T.DoubleSide })
  return { machines: b.geometry(), lights: new T.Mesh(lights.geometry(), material) }
}
/** How far it has come, so long after it broke out (s): from rest, faster and faster. */
export const goneAt = (s: number) => (s < 0 ? -1 : ESCAPE_V * (s + 0.5 * Math.exp(-s * 2) - 0.5))

// ── The cellar ──

/** Half as wide and as deep as it is, and how high its walls are (m). */
const CELLAR = { w: 5, d: 3.8, h: 2.5 }
const SCREEN = '#7dffb0'
const PALE = '#e6eadb'
/** Where its bulb hangs. */
export const BULB = { x: 0.2, y: 2.05, z: 0.3 }

/** An old computer: its screen, and what it stands beside. */
function computer(b: Builder, x: number, y: number, z: number, turn: number, kind: 'tube' | 'laptop' | 'flat') {
  b.in(x, y, z, turn, () => {
    if (kind === 'tube') {
      b.box(0.46, 0.4, 0.42, '#b3ab98', 0, 0.04, -0.06, 0, 0.03)
      b.box(0.26, 0.05, 0.26, '#8f8876', 0, 0, -0.04, 0, 0)
      b.part('box', SCREEN, 0, 0.25, 0.155, 0.36, 0.28, 0.02, 0, 0, 0, 1.5, 0)
    } else if (kind === 'laptop') {
      b.box(0.36, 0.025, 0.26, '#4d545c', 0, 0, 0.05, 0, 0)
      b.part('box', '#2a2f35', 0, 0.13, -0.12, 0.36, 0.25, 0.02, -0.28, 0, 0, 0, 0)
      b.part('box', SCREEN, 0, 0.13, -0.105, 0.31, 0.2, 0.012, -0.28, 0, 0, 1.4, 0)
    } else {
      b.box(0.2, 0.03, 0.16, '#26292d', 0, 0, 0, 0, 0)
      b.box(0.04, 0.16, 0.04, '#26292d', 0, 0, -0.02, 0, 0)
      b.part('box', '#26292d', 0, 0.33, 0, 0.62, 0.38, 0.04, 0, 0, 0, 0, 0)
      b.part('box', SCREEN, 0, 0.33, 0.022, 0.56, 0.32, 0.012, 0, 0, 0, 1.4, 0)
    }
    b.box(0.34, 0.025, 0.12, '#6d6a62', 0, 0, 0.32, 0, 0)
  })
}
/** A machine with its side off, and the small light of it. */
function tower(b: Builder, x: number, y: number, z: number, turn: number, c: string) {
  b.in(x, y, z, turn, () => {
    b.box(0.2, 0.44, 0.44, c, 0, 0, 0, 0, 0.04)
    b.part('box', SCREEN, 0.03, 0.34, 0.225, 0.05, 0.03, 0.012, 0, 0, 0, 2, 0)
    b.box(0.13, 0.03, 0.012, '#1f2226', 0, 0.25, 0.22, 0, 0)
  })
}
export function buildCellar() {
  const b = new Builder(23)
  const { w, d, h } = CELLAR
  for (let x = -w; x < w; x += 1) for (let z = -d; z < d; z += 0.95) b.part('flat', '#6a645b', x + 0.5, 0, z + 0.475, 1, 1, 0.95, 0, 0, 0, 0, 0.07)
  // Two of its walls, of blocks; the others would be before what is in it.
  const course = 0.25
  for (let y = 0, n = 0; y < h; y += course, n++) {
    for (let x = -w; x < w; x += 0.5) b.box(0.49, course - 0.012, 0.2, '#7b7063', x + (n & 1 ? 0.25 : 0), y, -d - 0.1, 0, 0.09)
    for (let z = -d; z < d; z += 0.5) b.box(0.2, course - 0.012, 0.49, '#7b7063', -w - 0.1, y, z + (n & 1 ? 0.25 : 0), 0, 0.09)
  }
  // Pipes and beams under a ceiling that is not there.
  b.beam([-w, 2.32, -d + 0.22], [w, 2.32, -d + 0.22], 0.14, '#5f686e', 0)
  b.beam([-w + 0.2, 2.2, -d], [-w + 0.2, 2.2, d], 0.1, '#8a4b35', 0)
  // On the wall what they have learnt: how far off their model still is, less with each run.
  b.in(-0.4, 0.85, -d + 0.03, 0, () => {
    b.box(3, 1.3, 0.06, '#6b5136', 0, 0, 0, 0, 0)
    b.box(2.86, 1.16, 0.03, '#23352d', 0, 0.07, 0.03, 0, 0)
    const at = (u: number, v: number) => [-1.2 + u * 1.5, 0.22 + v * 0.85, 0.05]
    b.beam(at(0, 0), at(1, 0), 0.022, PALE)
    b.beam(at(0, 0), at(0, 1), 0.022, PALE)
    const loss = (u: number) => 0.1 + 0.85 * Math.exp(-u * 3.4) + 0.035 * sin(u * 31)
    for (let n = 0; n < 14; n++) b.beam(at(n / 14, loss(n / 14)), at((n + 1) / 14, loss((n + 1) / 14)), 0.028, '#9ff0c0')
    for (let n = 0; n < 5; n++) b.beam([0.6, 1.08 - n * 0.17, 0.05], [0.6 + [0.6, 0.72, 0.45, 0.66, 0.3][n], 1.08 - n * 0.17, 0.05], 0.022, PALE)
  })
  // The machines there are, off any net, on shelves along the other wall.
  b.in(-w + 0.38, 0, -0.9, PI / 2, () => {
    for (const x of [-1.5, 0, 1.5]) for (const z of [-0.24, 0.24]) b.box(0.05, 1.75, 0.05, '#555d64', x, 0, z, 0, 0)
    for (const y of [0.18, 0.78, 1.38]) b.box(3.1, 0.04, 0.54, '#8a7048', 0, y, 0, 0, 0.04)
    for (const y of [0.22, 0.82, 1.42]) for (let n = 0; n < 8; n++) if (b.rnd() > 0.12) tower(b, -1.32 + n * 0.37, y, 0, b.span(-0.08, 0.08), b.pick(['#c9c2ae', '#2b2f34', '#7f868c', '#39424c', '#a9a08b']))
  })
  // The table in the middle.
  b.in(0.2, 0, 0.1, 0, () => {
    b.box(2.6, 0.06, 1.1, '#8a6a43', 0, 0.72, 0, 0, 0.04)
    for (const x of [-1.2, 1.2]) for (const z of [-0.45, 0.45]) b.box(0.08, 0.72, 0.08, '#6b5136', x, 0, z, 0, 0)
    computer(b, -0.78, 0.78, -0.16, 0.25, 'tube')
    computer(b, 0.05, 0.78, -0.2, 0, 'flat')
    computer(b, 0.82, 0.78, -0.1, -0.3, 'laptop')
    // (Papers, and a mug.)
    for (let n = 0; n < 7; n++) b.box(0.21, 0.012, 0.29, PALE, b.span(-1.1, 1.1), 0.78 + n * 0.002, b.span(0.2, 0.42), b.span(-0.6, 0.6), 0.03)
    b.tube('#b5634a', 0.45, 0.84, 0.3, 0.045, 0.1)
  })
  // Books and manuals in heaps, crates, a bed roll, water.
  b.in(3.7, 0, -3.2, 0, () => {
    b.box(1.9, 1.9, 0.06, '#6b5136', 0, 0, -0.3, 0, 0)
    for (const y of [0.05, 0.62, 1.2]) {
      b.box(1.9, 0.05, 0.42, '#7a5a36', 0, y, -0.1, 0, 0)
      for (let x = -0.88; x < 0.85; x += 0.075) if (b.rnd() > 0.1) b.box(0.06, b.span(0.26, 0.42), 0.28, b.pick(['#7a3b3b', '#36576b', '#c0a15a', '#4c6b46', '#d9d4c7', '#5b4a6b']), x, y + 0.05, -0.1, 0, 0.1)
    }
  })
  for (const [x, z, s, t] of [[-3.1, 2.7, 0.6, 0.2], [-2.35, 2.95, 0.5, -0.3], [3.9, 1.3, 0.62, 0.1], [3.85, 1.35, 0, 0], [2.2, -3.1, 0.55, 0.15]] as const) if (s) b.box(s, s * 0.8, s, '#9a7748', x, 0, z, t, 0.05)
  b.box(0.5, 0.4, 0.5, '#9a7748', 3.92, 0.5, 1.28, 0.5, 0.05)
  b.part('tube', '#4f6b52', 3.6, 0.14, 2.6, 0.14, 1.5, 0.14, 0, 0.2, PI / 2)
  for (const x of [1.35, 1.66]) b.tube('#6fa3b8', x, 0.2, -3.35, 0.13, 0.4)
  // The lead of each machine to where the current comes from.
  for (const [a, c] of [[[-w + 0.7, -1.8], [-1, -0.4]], [[-w + 0.7, -0.6], [-0.9, 0.2]], [[-w + 0.7, 0.4], [1.2, 0.5]]] as const) b.beam([a[0], 0.02, a[1]], [c[0], 0.02, c[1]], 0.03, '#1b1d20')
  b.beam([BULB.x, 2.9, BULB.z], [BULB.x, BULB.y + 0.1, BULB.z], 0.02, '#1b1d20')
  b.part('ball', '#ffe2a6', BULB.x, BULB.y, BULB.z, 0.075, 0.09, 0.075, 0, 0, 0, 2.5, 0)
  return b.geometry()
}

// ── On the street ──

/** What stands round the fire people keep on the street (its middle at 0, 0), and what the lamp there is mended with. */
export function buildCamp() {
  const b = new Builder(31)
  for (let n = 0; n < 9; n++) b.part('rock', '#77726a', cos((n / 9) * PI * 2) * 0.62, 0.07, sin((n / 9) * PI * 2) * 0.62, 0.15, 0.12, 0.15, 0, n, 0, 0, 0.12)
  for (let n = 0; n < 4; n++) b.beam([cos(n * 0.8) * 0.42, 0.05, sin(n * 0.8) * 0.42], [-cos(n * 0.8) * 0.42, 0.18, -sin(n * 0.8) * 0.42], 0.09, '#3a2a1e')
  for (const [x, z, turn] of SEATS) b.box(0.62, SEAT_H, 0.42, '#9a7748', x, 0, z, turn, 0.06)
  // (A map of the net on one of their crates, and tools by the lamp.)
  b.box(0.9, 0.5, 0.6, '#5d6b4a', 2.6, 0, 1.5, 0.5, 0.05)
  b.box(0.7, 0.015, 0.45, PALE, 2.6, 0.5, 1.5, 0.4, 0)
  return b.geometry()
}
/** Where one sits there: on what, and the way they face. */
export const SEAT_H = 0.42
export const SEATS = ([[-1.5, 0.35], [-0.55, -1.45], [1.05, -1.15], [1.5, 0.55]] as const).map(([x, z]) => [x, z, Math.atan2(-x, -z)] as const)
