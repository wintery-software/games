// Table geometry in millimetres. The play area runs from (0, 0) to (L, W); y points down.
// A Chinese eight-ball table: 2540 × 1270 mm bed, 57.15 mm balls, tight rounded pockets.

export const L = 2540
export const W = 1270
export const R = 28.575
export const D = R * 2

/** Cushion rubber, outside the play area. */
export const CUSHION = 44
/** Rail beyond the cushion. */
export const RAIL = 112
export const FRAME = CUSHION + RAIL

/** Distance from a corner, along each rail, to where the cushion stops. */
const CORNER_GAP = 68
/** Half the middle pocket opening. */
const MIDDLE_GAP_HALF = 52
/** How far the jaws run out towards the pocket. */
const JAW = 70

export type Seg = { ax: number; ay: number; bx: number; by: number }

export const HEAD_X = L / 4
export const FOOT_X = (L * 3) / 4

function seg(ax: number, ay: number, bx: number, by: number): Seg {
  return { ax, ay, bx, by }
}

// Cushion lines and the jaws that lead into each pocket.
export const SEGMENTS: Seg[] = (() => {
  const s: Seg[] = []
  // Long rails, split by the middle pockets.
  for (const y of [0, W]) {
    s.push(seg(CORNER_GAP, y, L / 2 - MIDDLE_GAP_HALF, y), seg(L / 2 + MIDDLE_GAP_HALF, y, L - CORNER_GAP, y))
  }
  // Short rails.
  for (const x of [0, L]) s.push(seg(x, CORNER_GAP, x, W - CORNER_GAP))
  // Corner jaws at 45°, so the throat keeps its width.
  const corners: [number, number, number, number][] = [
    [0, 0, 1, 1],
    [L, 0, -1, 1],
    [0, W, 1, -1],
    [L, W, -1, -1],
  ]
  for (const [cx, cy, sx, sy] of corners) {
    s.push(seg(cx + sx * CORNER_GAP, cy, cx + sx * CORNER_GAP - sx * JAW, cy - sy * JAW))
    s.push(seg(cx, cy + sy * CORNER_GAP, cx - sx * JAW, cy + sy * CORNER_GAP - sy * JAW))
  }
  // Middle jaws, narrowing a little.
  for (const [y, sy] of [
    [0, 1],
    [W, -1],
  ] as const) {
    s.push(seg(L / 2 - MIDDLE_GAP_HALF, y, L / 2 - MIDDLE_GAP_HALF + 12, y - sy * JAW * 0.7))
    s.push(seg(L / 2 + MIDDLE_GAP_HALF, y, L / 2 + MIDDLE_GAP_HALF - 12, y - sy * JAW * 0.7))
  }
  return s
})()

/** How far below the cloth a pocket's bottom is (mm). */
export const POCKET_DEPTH = 150

/** Where each pocket's hole is drawn, and what the computer aims at. */
export type Pocket = { x: number; y: number; r: number; ax: number; ay: number; middle: boolean }

export const POCKETS: Pocket[] = [
  { x: -20, y: -20, r: 60, ax: 6, ay: 6, middle: false },
  { x: L / 2, y: -30, r: 54, ax: L / 2, ay: -8, middle: true },
  { x: L + 20, y: -20, r: 60, ax: L - 6, ay: 6, middle: false },
  { x: -20, y: W + 20, r: 60, ax: 6, ay: W - 6, middle: false },
  { x: L / 2, y: W + 30, r: 54, ax: L / 2, ay: W + 8, middle: true },
  { x: L + 20, y: W + 20, r: 60, ax: L - 6, ay: W - 6, middle: false },
]

/** The cushion pieces as polygons, for drawing: each runs from its rail line out to the rail. */
export function cushionPolys(): [number, number][][] {
  const C = CUSHION
  const k = 12 / (JAW * 0.7)
  return [
    [[CORNER_GAP, 0], [L / 2 - MIDDLE_GAP_HALF, 0], [L / 2 - MIDDLE_GAP_HALF + k * C, -C], [CORNER_GAP - C, -C]],
    [[L / 2 + MIDDLE_GAP_HALF, 0], [L - CORNER_GAP, 0], [L - CORNER_GAP + C, -C], [L / 2 + MIDDLE_GAP_HALF - k * C, -C]],
    [[CORNER_GAP, W], [L / 2 - MIDDLE_GAP_HALF, W], [L / 2 - MIDDLE_GAP_HALF + k * C, W + C], [CORNER_GAP - C, W + C]],
    [[L / 2 + MIDDLE_GAP_HALF, W], [L - CORNER_GAP, W], [L - CORNER_GAP + C, W + C], [L / 2 + MIDDLE_GAP_HALF - k * C, W + C]],
    [[0, CORNER_GAP], [0, W - CORNER_GAP], [-C, W - CORNER_GAP + C], [-C, CORNER_GAP - C]],
    [[L, CORNER_GAP], [L, W - CORNER_GAP], [L + C, W - CORNER_GAP + C], [L + C, CORNER_GAP - C]],
  ]
}

export const BALL_COLORS: Record<number, string> = {
  0: '#f8fafc',
  1: '#f2b705',
  2: '#1d4ed8',
  3: '#dc2626',
  4: '#6d28d9',
  5: '#ea580c',
  6: '#15803d',
  7: '#7f1d1d',
  8: '#111827',
  9: '#f2b705',
  10: '#1d4ed8',
  11: '#dc2626',
  12: '#6d28d9',
  13: '#ea580c',
  14: '#15803d',
  15: '#7f1d1d',
}

export const isSolid = (n: number) => n >= 1 && n <= 7
export const isStripe = (n: number) => n >= 9 && n <= 15

/** Rack positions for the fifteen balls, apex on the foot spot. */
export function rackOrder(random: () => number = Math.random): number[] {
  // Row by row: 1 at the apex, 8 in the middle of the third row, one of each group in the back corners.
  const solids = [2, 3, 4, 5, 6, 7]
  const stripes = [9, 10, 11, 12, 13, 14, 15]
  const shuffle = (a: number[]) => {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  shuffle(solids)
  shuffle(stripes)
  const backSolid = solids.pop()!
  const backStripe = stripes.pop()!
  const rest = shuffle([...solids, ...stripes])
  const order: number[] = new Array(15)
  order[0] = 1
  order[4] = 8
  const flip = random() < 0.5
  order[10] = flip ? backSolid : backStripe
  order[14] = flip ? backStripe : backSolid
  let k = 0
  for (let i = 0; i < 15; i++) if (order[i] === undefined) order[i] = rest[k++]
  return order
}

export function rackPositions(): [number, number][] {
  const pos: [number, number][] = []
  const gap = 0.08
  const dx = (D + gap) * Math.cos(Math.PI / 6)
  for (let row = 0; row < 5; row++) {
    for (let j = 0; j <= row; j++) {
      pos.push([FOOT_X + row * dx, W / 2 + (j - row / 2) * (D + gap)])
    }
  }
  return pos
}
