// What stands in the alliance's combat centre (allianceBase.ts), each built of a few small shapes, its front to +z and its
// foot on the ground: what each takes up is told beside it, as ruinModel.ts has it.

import type { Builder } from './model'
import type { Look } from './ruinModel'

const [OLIVE, OLIVE_DARK, OLIVE_PALE] = ['#565e3f', '#3f4630', '#6d7450']
const [CANVAS, CANVAS_DARK, INSIDE] = ['#666b45', '#4c5134', '#20231a']
const [STEEL, STEEL_DARK, DARK] = ['#7c858b', '#4a5157', '#1d2023']
const [CONCRETE, SAND, PALE] = ['#a39d90', '#a08f68', '#d9d6ca']
const [BLUE, YELLOW, RED, AMBER, CYAN, GREEN] = ['#35506e', '#d9ac35', '#b03a2e', '#ffcf7a', '#7fdcec', '#6fdc92']
const TAU = Math.PI * 2

const box = (b: Builder, w: number, h: number, d: number, c: string, x: number, y: number, z: number, ry = 0) => b.box(w, h, d, c, x, y, z, ry, 0)
const lit = (b: Builder, w: number, h: number, d: number, c: string, x: number, y: number, z: number, glow = 1.4) => b.part('box', c, x, y, z, w, h, d, 0, 0, 0, glow, 0)

/** The alliance's own sign, on a plate that looks to +z: a square within a square, as wide as `s`. */
const emblem = (b: Builder, s: number, x: number, y: number, z: number) => {
  box(b, s * 1.5, s * 1.3, 0.05, BLUE, x, y - s * 0.65, z)
  for (const k of [-1, 1]) (box(b, s, s * 0.14, 0.03, PALE, x, y + k * s * 0.43 - s * 0.07, z + 0.035), box(b, s * 0.14, s, 0.03, PALE, x + k * s * 0.43, y - s * 0.5, z + 0.035))
  box(b, s * 0.36, s * 0.36, 0.03, PALE, x, y - s * 0.18, z + 0.035)
}

// ── The fence ──

/** From one post to the next (m). */
export const FENCE_L = 3.2
const post = (b: Builder, x: number, h: number) => box(b, 0.12, h, 0.12, STEEL_DARK, x, -0.3, 0)
/** Round the camp: closed as high as the chest, bars over that, and wire on arms that lean out (−z). */
function fence(b: Builder) {
  post(b, -FENCE_L / 2, 2.7)
  box(b, FENCE_L, 1.55, 0.05, b.pick(['#4a5a48', '#475645', '#4e5e4b']), 0, -0.25, 0)
  for (const y of [1.3, 2.25]) box(b, FENCE_L, 0.07, 0.08, STEEL, 0, y, 0)
  for (let i = 1; i < 6; i++) box(b, 0.05, 0.9, 0.05, STEEL, -FENCE_L / 2 + (i * FENCE_L) / 6, 1.36, 0)
  b.beam([-FENCE_L / 2, 2.36, 0], [-FENCE_L / 2, 2.78, -0.4], 0.07, STEEL_DARK)
  for (const k of [0.45, 1]) b.beam([-FENCE_L / 2, 2.36 + 0.42 * k, -0.4 * k], [FENCE_L / 2, 2.36 + 0.42 * k, -0.4 * k], 0.045, '#a3a9ac')
}
/** Round the park: bars alone, one sees through. */
function fenceLow(b: Builder) {
  post(b, -FENCE_L / 2, 2.2)
  for (const y of [0.2, 1.6]) box(b, FENCE_L, 0.07, 0.07, STEEL_DARK, 0, y, 0)
  for (let i = 1; i < 8; i++) box(b, 0.05, 1.75, 0.05, STEEL_DARK, -FENCE_L / 2 + (i * FENCE_L) / 8, 0.1, 0)
}

// ── The gate, and those who keep it ──

function gatePost(b: Builder) {
  box(b, 0.6, 3, 0.6, CONCRETE, 0, 0, 0)
  for (const [y, c] of [[0.5, YELLOW], [0.8, DARK], [1.1, YELLOW], [1.4, DARK]] as const) box(b, 0.63, 0.3, 0.63, c, 0, y, 0)
  box(b, 0.7, 0.14, 0.7, STEEL_DARK, 0, 3, 0)
  lit(b, 0.3, 0.2, 0.3, AMBER, 0, 3.24, 0)
}
const GATE_L = 8
/** The gate itself, drawn aside on its wheels. */
function gate(b: Builder) {
  for (const y of [0.18, 1.2, 2.2]) box(b, GATE_L, 0.1, 0.09, STEEL, 0, y, 0)
  for (const x of [-GATE_L / 2, -GATE_L / 6, GATE_L / 6, GATE_L / 2]) box(b, 0.11, 2.15, 0.1, STEEL, x, 0.14, 0)
  for (let x = -GATE_L / 2 + 0.33; x < GATE_L / 2; x += 0.36) box(b, 0.05, 2, 0.05, STEEL_DARK, x, 0.2, 0)
  for (const x of [-3, 3]) b.part('tube', DARK, x, 0.1, 0, 0.1, 0.08, 0.1, Math.PI / 2)
  emblem(b, 0.8, 0, 1.25, 0.06)
}
/** A bar across the way in, up. */
function boom(b: Builder) {
  box(b, 0.42, 1.05, 0.42, YELLOW, 0, 0, 0)
  for (let i = 0; i < 6; i++) b.beam([0.12 + i * 0.19, 1 + i * 0.68, 0.27], [0.12 + (i + 1) * 0.19, 1 + (i + 1) * 0.68, 0.27], 0.1, i % 2 ? RED : PALE)
  b.beam([0.12, 1, 0.27], [-0.1, 0.5, 0.27], 0.2, STEEL_DARK)
}
function booth(b: Builder) {
  box(b, 2.4, 0.95, 2.4, OLIVE_PALE, 0, 0, 0)
  box(b, 2.2, 1.1, 2.2, '#2a3b41', 0, 0.95, 0)
  for (const x of [-1.12, 1.12]) for (const z of [-1.12, 1.12]) box(b, 0.16, 1.15, 0.16, OLIVE, x, 0.95, z)
  for (const z of [-1.13, 1.13]) box(b, 0.1, 1.1, 0.06, OLIVE, 0.25, 0.95, z)
  box(b, 2.9, 0.16, 2.9, OLIVE_DARK, 0, 2.08, 0)
  box(b, 0.8, 2, 0.05, OLIVE_DARK, -0.6, 0, 1.22)
  box(b, 0.5, 0.55, 0.03, '#31454c', -0.6, 1.25, 1.25)
  lit(b, 0.7, 0.1, 0.16, AMBER, 0.5, 2.02, 1.3)
  b.beam([0.9, 2.2, -0.9], [0.9, 3.6, -0.9], 0.04, STEEL_DARK)
  box(b, 0.9, 0.45, 0.5, STEEL, -0.3, 2.24, -0.5)
}
/** Baskets of wire filled with earth, side by side. */
const BASKETS = 4
function baskets(b: Builder) {
  for (let i = 0; i < BASKETS; i++) {
    const x = (i - (BASKETS - 1) / 2) * 1.08
    b.box(1.07, 1.3, 1.05, b.pick([SAND, '#99885f', '#a99872']), x, -0.1, 0, 0, 0.03)
    for (const s of [-1, 1]) (box(b, 0.05, 1.32, 1.1, STEEL_DARK, x + s * 0.52, -0.1, 0), box(b, 1.06, 0.045, 1.1, STEEL_DARK, x, 0.35 + s * 0.3, 0))
    b.part('clump', '#8b7850', x + b.span(-0.1, 0.1), 1.2, b.span(-0.1, 0.1), 0.42, 0.14, 0.4)
  }
}
/** How high the floor of a watchtower is. */
export const TOWER_H = 4.2
function tower(b: Builder) {
  const [r, H] = [1.35, TOWER_H]
  for (const x of [-r, r]) for (const z of [-r, r]) (b.beam([x * 1.18, -0.2, z * 1.18], [x, H, z], 0.17, OLIVE_DARK), box(b, 0.12, 1.7, 0.12, OLIVE_DARK, x * 1.1, H + 0.9, z * 1.1))
  for (const s of [-1, 1]) {
    b.beam([-r * 1.15, 0.5, s * r * 1.14], [r * 1.03, 3.7, s * r * 1.03], 0.09, STEEL_DARK), b.beam([s * r * 1.14, 0.5, r * 1.15], [s * r * 1.03, 3.7, -r * 1.03], 0.09, STEEL_DARK)
    box(b, 3.3, 1, 0.1, OLIVE, 0, H + 0.06, s * 1.6), box(b, 0.1, 1, 3.3, OLIVE, s * 1.6, H + 0.06, 0)
  }
  box(b, 3.3, 0.16, 3.3, '#7a6a4c', 0, H - 0.1, 0)
  // Bags along the front, a roof, a lamp that looks out, and the ladder behind.
  for (let i = 0; i < 6; i++) b.box(0.52, 0.2, 0.36, b.pick([SAND, '#99885f']), -1.35 + i * 0.54, H + 1.05, 1.6, b.span(-0.1, 0.1), 0.04)
  box(b, 3.9, 0.14, 3.9, OLIVE_DARK, 0, H + 2.6, 0), box(b, 2.6, 0.12, 2.6, OLIVE, 0, H + 2.74, 0)
  b.part('tube', STEEL_DARK, 1.1, H + 2.42, 1.95, 0.26, 0.34, 0.26, Math.PI / 2 + 0.35), b.part('tube', '#fff0c4', 1.1, H + 2.36, 2.12, 0.22, 0.05, 0.22, Math.PI / 2 + 0.35, 0, 0, 2, 0)
  for (const x of [-0.24, 0.24]) b.beam([x, 0, -2.1], [x, H + 0.9, -1.72], 0.06, STEEL)
  for (let i = 1; i < 11; i++) box(b, 0.46, 0.04, 0.05, STEEL, 0, i * 0.42, -2.1 + i * 0.031)
}

// ── Tents ──

/** How far a roof comes out over the walls (m). */
const EAVE = 0.35
/** A tent `w` across its front and `d` deep; its ridge along x where it is told so. */
function tent(b: Builder, w: number, d: number, wall: number, ridge: number, isAlong = false) {
  b.in(0, 0, 0, isAlong ? Math.PI / 2 : 0, () => {
    // (From here on the ridge runs along z.)
    const [across, long] = isAlong ? [d, w] : [w, d]
    for (const s of [-1, 1]) (box(b, 0.08, wall, long, CANVAS, (s * across) / 2, 0, 0), box(b, across, wall, 0.08, CANVAS, 0, 0, (s * long) / 2))
    const [half, rise] = [across / 2 + EAVE, ((ridge - wall) * (across / 2 + EAVE)) / (across / 2)]
    const [slant, angle] = [Math.hypot(half, rise), Math.atan2(rise, half)]
    for (const s of [-1, 1]) {
      b.part('box', CANVAS, (s * half) / 2, ridge - rise / 2, 0, slant, 0.07, long + EAVE * 2, 0, 0, -s * angle, 0, 0)
      // The gable, a step at a time to its top, and the poles' ribs over the roof.
      const n = [0, (s * long) / 2, 0]
      const at = [-across / 2, wall, across / 2, wall, 0, ridge]
      const corners = s > 0 ? [0, 1, 2] : [1, 0, 2]
      b.faces(CANVAS_DARK, corners.flatMap((i) => [at[i * 2], at[i * 2 + 1], n[1]]), corners.flatMap(() => [0, 0, s]))
    }
    for (let z = -long / 2; z <= long / 2 + 0.01; z += long / Math.round(long / 3.2)) for (const s of [-1, 1]) (b.part('box', CANVAS_DARK, (s * half) / 2, ridge - rise / 2 + 0.03, z, slant, 0.07, 0.12, 0, 0, -s * angle, 0, 0), box(b, 0.12, wall, 0.12, CANVAS_DARK, (s * across) / 2, 0, z))
    box(b, 0.16, 0.08, long + EAVE * 2, CANVAS_DARK, 0, ridge - 0.02, 0)
  })
}
/** A way in at the front: dark, its flaps tied back, in a frame of poles. */
const flaps = (b: Builder, z: number, w = 2, h = 2.2) => {
  box(b, w, h, 0.06, INSIDE, 0, 0, z)
  for (const s of [-1, 1]) box(b, 0.3, h, 0.16, CANVAS_DARK, s * (w / 2 + 0.12), 0, z + 0.03)
  box(b, w + 0.55, 0.18, 0.2, CANVAS_DARK, 0, h, z + 0.03)
}
export const COMMAND = { w: 14, d: 12, wall: 3.05, ridge: 5.1 } as const
function commandTent(b: Builder) {
  const { w, d, wall, ridge } = COMMAND
  // (A little out from the cells it stands in.)
  tent(b, w + 0.1, d + 0.1, wall, ridge, true)
  const front = d / 2 + 0.1
  flaps(b, front)
  // A roof over the way in, a lamp under it; the sign beside it; and the masts it is heard by.
  for (const s of [-1, 1]) b.beam([s * 1.6, 0, front + 2], [s * 1.6, 2.6, front + 2], 0.1, STEEL_DARK)
  b.part('box', CANVAS, 0, 2.72, front + 1.05, 3.6, 0.07, 2.3, 0.13, 0, 0, 0, 0)
  lit(b, 0.5, 0.1, 0.2, AMBER, 0, 2.5, front + 0.25)
  emblem(b, 1.25, 4.3, 1.75, front)
  emblem(b, 1.25, -4.3, 1.75, front)
  for (const [x, h] of [[-5.6, 4.2], [-4.9, 3.2]] as const) b.beam([x, 3.6, -3], [x, 3.6 + h, -3], 0.05, STEEL)
  // What cools it, at its back.
  for (const x of [-3.5, 3.5]) (box(b, 1.5, 1.3, 0.9, OLIVE_PALE, x, 0, -d / 2 - 0.6), box(b, 1.2, 0.9, 0.04, DARK, x, 0.2, -d / 2 - 1.07), b.beam([x, 1.2, -d / 2 - 0.5], [x, 2.1, -d / 2], 0.4, PALE))
}
const BARRACKS = { w: 6.4, d: 9, wall: 1.95, ridge: 3.2 } as const
function barracks(b: Builder) {
  tent(b, BARRACKS.w, BARRACKS.d, BARRACKS.wall, BARRACKS.ridge)
  flaps(b, BARRACKS.d / 2 + 0.02, 1.3, 1.9)
  b.part('tube', STEEL_DARK, 1.6, 3.2, -2.6, 0.09, 1.6)
  box(b, 1.5, 0.12, 0.9, '#7a6a4c', 0, 0, BARRACKS.d / 2 + 0.55)
}

// ── What feeds it, what it is heard by, what the model is trained on ──

function generator(b: Builder) {
  box(b, 3.9, 0.22, 1.7, STEEL_DARK, 0, 0, 0)
  box(b, 3.4, 1.45, 1.5, OLIVE, 0, 0.22, 0), box(b, 3.55, 0.1, 1.62, OLIVE_DARK, 0, 1.67, 0)
  for (let i = 0; i < 4; i++) box(b, 1.25, 0.1, 0.03, DARK, -0.85, 0.62 + i * 0.22, 0.76)
  box(b, 0.85, 0.75, 0.04, '#9aa08a', 0.95, 0.65, 0.76)
  lit(b, 0.34, 0.16, 0.02, CYAN, 0.8, 1.22, 0.79, 0.9), lit(b, 0.08, 0.08, 0.02, GREEN, 1.2, 1.24, 0.79), lit(b, 0.08, 0.08, 0.02, AMBER, 1.2, 1.08, 0.79)
  box(b, 0.5, 0.3, 0.02, YELLOW, 0.95, 0.3, 0.77)
  b.part('tube', '#33363a', -1.2, 2.2, -0.3, 0.11, 1), b.part('tube', DARK, -1.2, 2.74, -0.22, 0.13, 0.16, 0.13, 0.7)
  b.part('box', DARK, 1.73, 0.95, 0, 0.05, 1, 1.15, 0, 0, 0, 0, 0)
}
function fuelTank(b: Builder) {
  b.part('tube', '#8c8f84', 0, 1.15, 0, 0.8, 3.6, 0.8, 0, 0, Math.PI / 2)
  for (const x of [-1.1, 1.1]) (box(b, 0.25, 0.6, 1.4, CONCRETE, x, 0, 0), b.part('tube', STEEL_DARK, x, 1.15, 0, 0.82, 0.1, 0.82, 0, 0, Math.PI / 2))
  b.part('tube', STEEL_DARK, 0, 2, 0, 0.2, 0.24), b.part('box', RED, 0, 1.15, 0.79, 0.5, 0.5, 0.05, 0, 0, Math.PI / 4, 0, 0)
  b.beam([1.5, 0.5, 0.5], [1.5, 0.1, 1.1], 0.09, DARK)
}
export const CONTAINER = { l: 12.2, d: 2.44, h: 2.65 } as const
/** A container of machines, its doors to +x: what the model is trained on. */
function servers(b: Builder) {
  const { l, d, h } = CONTAINER
  const paint = '#c4c8c4'
  box(b, l, h - 0.1, d, paint, 0, 0.1, 0)
  for (const z of [-1, 1]) for (const y of [0.06, h - 0.1]) box(b, l + 0.04, 0.16, 0.1, '#9da39f', 0, y, z * (d / 2))
  for (let x = -l / 2 + 0.6; x < l / 2; x += 1.1) for (const s of [-1, 1]) box(b, 0.12, h - 0.4, 0.05, '#aeb4b0', x, 0.2, (s * d) / 2)
  // Its doors, a strip of light over them, and a line of it along the front.
  box(b, 0.05, h - 0.35, d - 0.25, '#59646c', l / 2 + 0.01, 0.18, 0)
  for (const z of [-0.55, -0.15, 0.15, 0.55]) box(b, 0.05, h - 0.5, 0.05, STEEL, l / 2 + 0.06, 0.25, z)
  lit(b, l - 1.6, 0.07, 0.03, CYAN, -0.3, h - 0.42, d / 2 + 0.035, 1.6)
  emblem(b, 0.95, l / 2 - 1.7, 1.35, d / 2 + 0.03)
  // What cools it, on its roof.
  for (const x of [-3.9, 0, 3.9]) {
    box(b, 2.2, 0.62, 1.8, '#8f979b', x, h, 0), box(b, 2.25, 0.08, 1.85, STEEL_DARK, x, h + 0.62, 0)
    for (const s of [-0.52, 0.52]) (b.part('tube', DARK, x + s, h + 0.72, 0, 0.42, 0.05), b.part('box', STEEL, x + s, h + 0.76, 0, 0.74, 0.02, 0.1, 0, s * 3, 0, 0, 0))
  }
}
/** Cables from one to another, on a tray that is stepped over. */
function cables(b: Builder) {
  box(b, 4, 0.06, 0.5, STEEL, 0, 0, 0)
  for (const [z, c] of [[-0.15, DARK], [0, BLUE], [0.15, DARK]] as const) box(b, 4, 0.08, 0.1, c, 0, 0.05, z)
}
const MAST_H = 19
function mast(b: Builder) {
  box(b, 2.2, 0.4, 2.2, CONCRETE, 0, 0, 0)
  // Of three legs, thinner as it goes up, laced on every side.
  const legAt = (i: number, y: number) => { const r = 0.72 * (1 - (y / MAST_H) * 0.72); return [Math.cos((i / 3) * TAU) * r, 0.4 + y, Math.sin((i / 3) * TAU) * r] as const }
  const steps = 7
  for (let i = 0; i < 3; i++) {
    b.beam(legAt(i, 0), legAt(i, MAST_H), 0.12, STEEL)
    for (let k = 0; k < steps; k++) b.beam(legAt(i + (k % 2), (k * MAST_H) / steps), legAt(i + 1 - (k % 2), ((k + 1) * MAST_H) / steps), 0.06, k % 2 ? RED : PALE)
    const [x, , z] = [Math.cos((i / 3) * TAU), 0, Math.sin((i / 3) * TAU)]
    b.beam([x * 5, 0.05, z * 5], [x * 0.3, 14, z * 0.3], 0.035, STEEL_DARK), box(b, 0.5, 0.35, 0.5, CONCRETE, x * 5, 0, z * 5)
  }
  for (const [y, a] of [[9, 0.6], [11.5, 2.6], [13.5, 4.7]] as const) b.in(0, y, 0, a, () => (b.part('cone', PALE, 0, 0, 0.72, 0.62, 0.36, 0.62, -Math.PI / 2), b.part('tube', STEEL_DARK, 0, 0, 0.42, 0.1, 0.5, 0.1, Math.PI / 2)))
  for (const s of [-1, 1]) (box(b, 0.09, 2.3, 0.09, PALE, s * 0.55, 16.2, 0), box(b, 1.2, 0.06, 0.06, STEEL, 0, 17 + s * 0.4, 0))
  b.beam([0, MAST_H, 0], [0, MAST_H + 2.4, 0], 0.06, STEEL), b.part('ball', '#ff4a3c', 0, MAST_H + 0.6, 0, 0.17, 0.2, 0.17, 0, 0, 0, 2, 0)
}
/** A dish on its trailer, looking up to the south. */
function dish(b: Builder) {
  box(b, 1.5, 0.35, 2.4, OLIVE_DARK, 0, 0.45, 0)
  for (const x of [-0.85, 0.85]) b.part('tube', DARK, x, 0.36, 0, 0.36, 0.2, 0.36, 0, 0, Math.PI / 2)
  b.beam([0, 0.6, -1.1], [0, 0.35, -2.1], 0.12, STEEL_DARK), box(b, 0.7, 0.75, 0.7, OLIVE, 0, 0.8, 0.5)
  b.beam([0, 0.8, 0], [0, 1.9, 0], 0.2, STEEL)
  const [n, r, tilt] = [10, 1.55, 0.7]
  const [sin, cos] = [Math.sin(tilt), Math.cos(tilt)]
  // (Out along the way it looks: (0, sin, cos).)
  const at = (a: number, k: number, out: number) => { const [u, v] = [Math.cos(a) * k, Math.sin(a) * k]; return [u, 2.1 + v * cos + out * sin, -v * sin + out * cos] }
  for (let i = 0; i < n; i++) {
    const [a, c] = [(i / n) * TAU, ((i + 1) / n) * TAU]
    const [mid, p, q] = [at(0, 0, 0), at(a, r, 0.42), at(c, r, 0.42)]
    const inward = [-Math.cos((a + c) / 2) * 0.35, sin - Math.sin((a + c) / 2) * 0.35 * cos, cos + Math.sin((a + c) / 2) * 0.35 * sin]
    b.faces(PALE, [...mid, ...p, ...q], [...inward, ...inward, ...inward])
    b.faces('#9aa09a', [...mid, ...q, ...p], [...inward, ...inward, ...inward].map((v) => -v))
  }
  for (const a of [0.5, 2.6, 4.7]) b.beam(at(a, r * 0.9, 0.4), at(0, 0, 1.25), 0.04, STEEL_DARK)
  b.beam(at(0, 0, 1.15), at(0, 0, 1.4), 0.16, STEEL_DARK)
}
function flag(b: Builder) {
  box(b, 0.7, 0.25, 0.7, CONCRETE, 0, 0, 0)
  b.part('tube', '#c9ccc8', 0, 4.3, 0, 0.055, 8.2), b.part('ball', YELLOW, 0, 8.5, 0, 0.12)
  // (A light wind in it.)
  const wave = [0, 0.06, 0.02, -0.07, -0.02, 0.05]
  for (let i = 0; i < 6; i++) box(b, 0.38, 1.4, 0.05, i % 2 ? '#3a5677' : BLUE, 0.24 + i * 0.36, 6.75, wave[i], (wave[(i + 1) % 6] - wave[i]) * -1.5)
  for (const s of [-1, 1]) for (const z of [-0.06, 0.09]) (box(b, 0.62, 0.09, 0.05, PALE, 1.1, 7.45 + s * 0.27, z), box(b, 0.09, 0.62, 0.05, PALE, 1.1 + s * 0.27, 7.18, z))
}
const LIGHT_H = 6.4
/** Lamps on a pole, over the ways of the camp. */
function light(b: Builder) {
  box(b, 0.7, 0.4, 0.7, CONCRETE, 0, 0, 0), b.beam([0, 0.4, 0], [0, LIGHT_H, 0], 0.13, STEEL_DARK), box(b, 1.7, 0.1, 0.1, STEEL_DARK, 0, LIGHT_H, 0)
  for (const x of [-0.6, 0.6]) (b.part('box', STEEL_DARK, x, LIGHT_H - 0.05, 0.16, 0.5, 0.36, 0.2, 0.6, 0, 0, 0, 0), b.part('box', '#fff0c4', x, LIGHT_H - 0.12, 0.27, 0.42, 0.28, 0.04, 0.6, 0, 0, 2.2, 0))
}
/** What came for the camp and is not yet opened, under a net of ropes. */
function stores(b: Builder) {
  for (const [x, z] of [[-0.95, 0], [0.95, 0.05]] as const) {
    box(b, 1.3, 0.14, 1.1, '#7a6242', x, 0, z)
    for (let i = 0; i < 2; i++) for (const s of [-1, 1]) b.box(0.6, 0.46, 0.95, b.pick([OLIVE, OLIVE_PALE, '#8a7350']), x + s * 0.31, 0.14 + i * 0.47, z, 0, 0.05)
    for (const s of [-1, 1]) box(b, 0.05, 1, 1, SAND, x + s * 0.3, 0.12, z)
  }
}

/** A tent's walls, all four. */
const wallsOf = (w: number, d: number, h: number) => [-1, 1].flatMap((s) => [[(s * w) / 2, 0, 0.3, d, h], [0, (s * d) / 2, w, 0.3, h]] as const)

export const BASE_STANDS = {
  fence: { w: FENCE_L, d: 0.2, solids: [[0, 0, FENCE_L, 0.2, 2.8, -0.3]], draw: fence },
  fenceLow: { w: FENCE_L, d: 0.2, solids: [[0, 0, FENCE_L, 0.2, 2.2, -0.3]], draw: fenceLow },
  gatePost: { w: 0.6, d: 0.6, solids: [[0, 0, 0.6, 0.6, 3]], lamp: [0, 3.4, 0], draw: gatePost },
  gate: { w: GATE_L, d: 0.2, solids: [[0, 0, GATE_L, 0.2, 2.3]], draw: gate },
  boom: { w: 0.6, d: 0.6, solids: [[0, 0, 0.42, 0.42, 1.05]], draw: boom },
  booth: { w: 2.9, d: 2.9, solids: [[0, 0, 2.4, 2.4, 2.24]], draw: booth },
  baskets: { w: BASKETS * 1.08, d: 1.1, solids: [[0, 0, BASKETS * 1.08, 1.1, 1.2]], draw: baskets },
  tower: { w: 3.6, d: 4.2, solids: [...[-1.5, 1.5].flatMap((x) => [-1.5, 1.5].map((z) => [x, z, 0.35, 0.35, TOWER_H] as const)), [0, 0, 3.3, 3.3, 0.16, TOWER_H - 0.1], [0, -1.9, 0.5, 0.35, TOWER_H]], lamp: [0, TOWER_H + 1.9, 2.6], draw: tower },
  commandTent: { w: COMMAND.w, d: COMMAND.d + 4, solids: [[-3.5, -COMMAND.d / 2 - 0.6, 1.5, 0.9, 1.3], [3.5, -COMMAND.d / 2 - 0.6, 1.5, 0.9, 1.3]], lamp: [0, 2.9, COMMAND.d / 2 + 2.6], draw: commandTent },
  barracks: { w: BARRACKS.w, d: BARRACKS.d, solids: wallsOf(BARRACKS.w, BARRACKS.d, BARRACKS.ridge), draw: barracks },
  generator: { w: 3.9, d: 1.7, solids: [[0, 0, 3.7, 1.6, 1.75]], draw: generator },
  fuelTank: { w: 3.6, d: 1.7, solids: [[0, 0, 3.6, 1.5, 1.9]], draw: fuelTank },
  servers: { w: CONTAINER.l, d: CONTAINER.d, draw: servers },
  cables: { w: 4, d: 0.5, draw: cables },
  mast: { w: 2.2, d: 2.2, solids: [[0, 0, 1.6, 1.6, 6]], draw: mast },
  dish: { w: 1.9, d: 2.6, solids: [[0, 0, 1.6, 2.4, 1.5]], draw: dish },
  flag: { w: 0.7, d: 0.7, solids: [[0, 0, 0.5, 0.5, 3]], draw: flag },
  light: { w: 0.7, d: 0.7, solids: [[0, 0, 0.6, 0.6, 3]], lamp: [0, LIGHT_H - 0.6, 1.2], draw: light },
  stores: { w: 3.2, d: 1.2, solids: [[0, 0, 3.2, 1.1, 1.05]], draw: stores },
} as const satisfies Record<string, Look>
export type BaseStandKind = keyof typeof BASE_STANDS
