// The fences and walls along a line (fences.ts), a stretch at a time: from its left post to the next one's, its own right
// end only where the line ends. Whatever runs along it goes from the ground at one end to the ground at the other, so
// that one stretch meets the next at any slope and round any corner. Its middle is at (0, 0, 0), and it goes along x; out is −z.

import type { Builder } from './model'

/** `l`: how long it is (m); `rise`: how much higher the ground is at its left and its right end than at its middle; `mitre`: how far what stands out from it goes on past either end, to meet what stands out round the corner. */
export type Stretch = { l: number; rise: readonly [left: number, right: number]; mitre: readonly [left: number, right: number]; isFirst: boolean; isLast: boolean }

const [STEEL, STEEL_DARK, BLACK, SHEET, WIRE] = ['#7c858b', '#4a5157', '#3c444c', '#4a5a48', '#a3a9ac']
const [CONCRETE, CONCRETE_PALE] = ['#9d998f', '#b9b5ac']
/** How far a post goes into the ground (m): it is open to none where the ground is not even. */
const DOWN = 0.35

/** A piece that is in the way goes up or down by no more than this (m). */
const LEVEL = 0.12

/** A stretch, by how far along it one is (0 to 1): where that is, and how high the ground lies under a straight line from end to end. */
const along = ({ l, rise: [a, b] }: Stretch) => ({ x: (k: number) => (k - 0.5) * l, y: (k: number) => a + (b - a) * k })
const box = (b: Builder, w: number, h: number, c: string, x: number, y: number) => b.box(w, h, w, c, x, y, 0, 0, 0)
/** A bar from end to end, so high. */
const bar = (b: Builder, s: Stretch, high: number, w: number, c: string) => b.beam([-s.l / 2, s.rise[0] + high, 0], [s.l / 2, s.rise[1] + high, 0], w, c)
/** A sheet from end to end, from so high to so high, `t` thick, seen from either side, and from above if it is `isCapped`. */
function sheet(b: Builder, s: Stretch, low: number, high: number, t: number, c: string, isCapped = false) {
  const [x, [p, q]] = [s.l / 2, s.rise]
  for (const side of [1, -1]) {
    const [l, r] = side > 0 ? [[-x, p], [x, q]] : [[x, q], [-x, p]]
    const z = (side * t) / 2
    const [a, d, e, f] = [[l[0], l[1] + low, z], [r[0], r[1] + low, z], [r[0], r[1] + high, z], [l[0], l[1] + high, z]]
    b.faces(c, [...a, ...d, ...e, ...a, ...e, ...f], Array.from({ length: 6 }, () => [0, 0, side]).flat())
  }
  if (!isCapped) return
  const [A, B, C, D] = [[-x, p + high, t / 2], [x, q + high, t / 2], [x, q + high, -t / 2], [-x, p + high, -t / 2]]
  b.faces(c, [...A, ...B, ...C, ...A, ...C, ...D], Array.from({ length: 6 }, () => [0, 1, 0]).flat())
}
/** Its posts: at its left end, and at its right one if the line ends there; where it begins or ends, by a way in or a wall, a stouter one. */
function posts(b: Builder, s: Stretch, w: number, h: number, c: string) {
  const { x, y } = along(s)
  const post = (k: number, isEnd: boolean) => {
    const wide = isEnd ? w * 1.7 : w
    box(b, wide, h + DOWN + (isEnd ? 0.1 : 0), c, x(k), y(k) - DOWN)
    if (isEnd) box(b, wide * 1.35, 0.06, c, x(k), y(k) + h + 0.1)
  }
  post(0, s.isFirst)
  if (s.isLast) post(1, true)
}
/** Upright bars, one about every `every` (m), from so high to so high. */
function pickets(b: Builder, s: Stretch, every: number, low: number, high: number, w: number, c: string) {
  const { x, y } = along(s)
  const n = Math.max(1, Math.round(s.l / every))
  for (let i = 1; i < n; i++) box(b, w, high - low, c, x(i / n), y(i / n) + low)
}

/** The town's own. */
function railing(b: Builder, s: Stretch) {
  posts(b, s, 0.08, 1.9, BLACK)
  for (const y of [0.16, 1.72]) bar(b, s, y, 0.055, BLACK)
  pickets(b, s, 0.22, 0.05, 1.86, 0.035, BLACK)
}
function lowWall(b: Builder, s: Stretch) {
  sheet(b, s, -DOWN, 0.82, 0.24, CONCRETE)
  sheet(b, s, 0.82, 0.9, 0.32, CONCRETE_PALE, true)
  const { x, y } = along(s)
  // (Its ends, and its corners, closed.)
  for (const [k, isHere] of [[0, s.isFirst || s.mitre[0]], [1, s.isLast]] as const) if (isHere) b.box(0.34, 0.92 + DOWN, 0.34, CONCRETE_PALE, x(k), y(k) - DOWN, 0, 0, 0)
}
/** So high it is closed: under where a gun is held (shot.ts `MUZZLE_H`). */
const CLOSED_H = 1.1
/** Round the alliance's camp: closed as high as the waist, bars over that, that its guards shoot between, and wire on arms that lean out. */
function campFence(b: Builder, s: Stretch) {
  posts(b, s, 0.12, 2.4, STEEL_DARK)
  sheet(b, s, -DOWN, CLOSED_H, 0.05, SHEET)
  for (const y of [CLOSED_H, 2.3]) bar(b, s, y, 0.07, STEEL)
  pickets(b, s, 0.5, CLOSED_H, 2.3, 0.045, STEEL)
  const [out, up] = [0.4, 0.42]
  const { x, y } = along(s)
  const [left, right] = [x(0) - out * s.mitre[0], x(1) + out * s.mitre[1]]
  b.beam([x(0), y(0) + 2.34, 0], [left, y(0) + 2.34 + up, -out], 0.07, STEEL_DARK)
  if (s.isLast) b.beam([x(1), y(1) + 2.34, 0], [right, y(1) + 2.34 + up, -out], 0.07, STEEL_DARK)
  for (const k of [0.45, 1]) b.beam([x(0) + (left - x(0)) * k, y(0) + 2.34 + up * k, -out * k], [x(1) + (right - x(1)) * k, y(1) + 2.34 + up * k, -out * k], 0.045, WIRE)
}
/** Round its park: bars alone, one sees through. */
function parkFence(b: Builder, s: Stretch) {
  posts(b, s, 0.12, 1.9, STEEL_DARK)
  for (const y of [0.24, 1.64]) bar(b, s, y, 0.07, STEEL_DARK)
  pickets(b, s, 0.4, 0.1, 1.85, 0.05, STEEL_DARK)
}

/** The wall of The Creator's machines, round all of the land (cordonLand.ts): closed to so high, with fins over that; the machines behind it are seen between them, and shoot through. */
const [ARMOUR, ARMOUR_DARK, FIN, HAZARD, LIT] = ['#3a4047', '#22262b', '#2f343a', '#c8871f', '#ff3a24']
const CORDON_H = 3.1
const LIT_GLOW = 1.7
function cordon(b: Builder, s: Stretch) {
  const { x, y } = along(s)
  sheet(b, s, -DOWN, 0.2, 0.62, ARMOUR_DARK, true)
  sheet(b, s, 0.2, CLOSED_H, 0.34, ARMOUR, true)
  for (const z of [0.18, -0.18]) b.beam([-s.l / 2, s.rise[0] + 0.86, z], [s.l / 2, s.rise[1] + 0.86, z], 0.05, LIT, LIT_GLOW)
  bar(b, s, CORDON_H - 0.1, 0.14, ARMOUR_DARK)
  const n = Math.round(s.l)
  for (let i = 0; i < n; i++) {
    // (Each comes to an edge over the rail, and leans in at the top.)
    const [k, isPost] = [i / n, !i]
    const high = isPost ? CORDON_H + 0.25 : CORDON_H - 0.1
    b.box(isPost ? 0.2 : 0.09, high - CLOSED_H, isPost ? 0.3 : 0.24, isPost ? ARMOUR_DARK : FIN, x(k), y(k) + CLOSED_H, 0, 0, 0)
  }
  b.box(0.3, CLOSED_H + DOWN, 0.5, ARMOUR_DARK, x(0), y(0) - DOWN, 0, 0, 0)
}
/** The same across a street: heavier, barred twice, and striped. */
function cordonGate(b: Builder, s: Stretch) {
  cordon(b, s)
  const { x, y } = along(s)
  bar(b, s, 2, 0.16, ARMOUR)
  for (const z of [0.2, -0.2]) for (let i = 0; i < 5; i++) b.part('box', i % 2 ? ARMOUR_DARK : HAZARD, x((i + 0.5) / 5), y((i + 0.5) / 5) + 0.5, z, s.l / 5, 0.42, 0.06, 0, 0, 0, 0, 0)
}

/** About how long a stretch of each is, how thick it is to whoever comes against it, how high, from how high it is bars alone, and how it is drawn. */
const FENCES = {
  railing: { l: 2.4, d: 0.14, h: 1.9, bars: 0, draw: railing },
  lowWall: { l: 4, d: 0.3, h: 0.9, bars: undefined, draw: lowWall },
  campFence: { l: 3.2, d: 0.2, h: 2.75, bars: CLOSED_H, draw: campFence },
  parkFence: { l: 3.2, d: 0.16, h: 1.9, bars: 0, draw: parkFence },
  cordon: { l: 4, d: 0.36, h: CORDON_H, bars: CLOSED_H, draw: cordon },
  cordonGate: { l: 4, d: 0.36, h: CORDON_H, bars: CLOSED_H, draw: cordonGate },
} as const satisfies Record<string, { l: number; d: number; h: number; bars: number | undefined; draw: (b: Builder, s: Stretch) => void }>
export type FenceKind = keyof typeof FENCES
export const stretchOf = (kind: FenceKind) => FENCES[kind].l
export const drawStretch = (b: Builder, kind: FenceKind, s: Stretch) => FENCES[kind].draw(b, s)
/** What of a stretch is in the way, piece by piece where the ground slopes: about where along it, half as thick again at its ends as it is long, so that no corner is open; how deep; from how low to how high, and from where up it is bars. */
export function solidsOfStretch(kind: FenceKind, { l, rise: [a, b] }: Stretch) {
  const { d, h, bars } = FENCES[kind]
  const n = Math.max(1, Math.ceil(Math.abs(b - a) / LEVEL))
  return Array.from({ length: n }, (_, i) => {
    const [p, q] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n]
    const y = Math.min(p, q) - DOWN
    return { x: ((i + 0.5) / n - 0.5) * l, w: l / n + d, d, y, h: Math.max(p, q) + h - y, bars: bars === undefined ? undefined : bars ? Math.max(p, q) + bars : y }
  })
}
