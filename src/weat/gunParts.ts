// What more than one of the guns has on it (gunModel.ts), and the colours they are of: lighter than the real ones, to be
// told from what is behind them.

import { band, type GunMaker, oblong, type Spot } from './gunShapes'

export const BLACK = '#565e67'
export const RUBBER = '#474e56'
export const RIB = '#667079'
export const BLUED = '#6d7986'
export const GREY = '#8a949d'
export const STEEL = '#aeb8c0'
export const DARK_STEEL = '#8f99a2'
/** What is seen down a hole. */
export const HOLLOW = '#363c43'
export const TORNADO = '#7c8a94'
export const COYOTE = '#b39468'
/** What is moulded, not milled: a little redder. */
export const COYOTE_GRIP = '#ab8c60'
export const DESERT = '#a98f68'
export const DESERT_DARK = '#8f7450'
export const OLIVE = '#7d8560'
export const OLIVE_DARK = '#646c4c'
export const WALNUT = '#94602f'
export const WALNUT_DARK = '#7a4d25'
export const LAMINATE = '#a8552c'
export const LAMINATE_DARK = '#8a4423'
export const BRASS = '#c99a45'
export const RED = '#d2453c'

/** A trigger, hung at `y` from what is over it (`z`), in a guard `h` high. */
export const trigger = (m: GunMaker, y: number, z: number, h: number, c = DARK_STEEL) =>
  m.slab(c, 0.004, [[y - 0.008, z], [y + 0.004, z], [y + 0.001, z + h * 0.35], [y + 0.007, z + h * 0.65], [y, z + h * 0.65], [y - 0.007, z + h * 0.35]])
/** The square guard about it, and it, from the magazine's well at `y1` back to the grip at `y0`. */
export const squareGuard = (m: GunMaker, c: string, y0: number, y1: number, z: number, h: number) => {
  m.slab(c, 0.0065, [[y0, z], [y1, z], [y1, z + h * 0.75], [y1 - 0.012, z + h], [y0 + 0.016, z + h], [y0, z + h * 0.7]], { open: [[[y0 + 0.007, z + 0.001], [y1 - 0.007, z + 0.001], [y1 - 0.007, z + h * 0.68], [y1 - 0.016, z + h - 0.007], [y0 + 0.02, z + h - 0.007], [y0 + 0.007, z + h * 0.65]]] })
  trigger(m, (y0 + y1) / 2, z, h)
}
/** A guard bent of a strip of steel, along `path`. */
export const bentGuard = (m: GunMaker, c: string, path: readonly Spot[], w = 0.006, half = 0.006) => m.strip(c, half, path, w)

/** A magazine of 30: leaning forward, ribbed, a wider foot. `top` and `foot`: its back and front edges there. */
export const magazine = (m: GunMaker, c: string, [t0, t1, tz]: readonly [number, number, number], [f0, f1, fz]: readonly [number, number, number], bow: number, half = 0.0135, rib = RIB) => {
  const at = (k: number): [number, number, number] => [t0 + (f0 - t0) * k - bow * 4 * k * (1 - k), t1 + (f1 - t1) * k - bow * 4 * k * (1 - k), tz + (fz - tz) * k]
  const steps = [0, 0.33, 0.66, 1].map(at)
  m.slab(c, half, [...steps.map(([y, , z]): Spot => [y, z]), ...steps.toReversed().map(([, y, z]): Spot => [y, z - 0.004])], { bevel: 0.003 })
  m.detail(() => {
    for (const k of [0.36, 0.5, 0.64, 0.78]) {
      const [[a0, a1, az], [c0, c1, cz]] = [at(k), at(k + 0.055)]
      m.slab(rib, half + 0.0017, [[a0 + 0.008, az], [a1 - 0.008, az - 0.004], [c1 - 0.008, cz - 0.004], [c0 + 0.008, cz]])
    }
  })
  m.slab(RUBBER, half + 0.003, [[f0 - 0.004, fz - 0.008], [f1 + 0.004, fz - 0.012], [f1 + 0.006, fz + 0.004], [f0 - 0.002, fz + 0.008]], { bevel: 0.002 })
}
/** One pressed of steel, along two edges from its top to its foot, with ribs that run the length of it. */
export const steelMagazine = (m: GunMaker, c: string, back: readonly Spot[], front: readonly Spot[], half: number, ribs: readonly number[], foot = c) => {
  m.slab(c, half, [...back, ...front.toReversed()], { bevel: 0.003 })
  const between = (k: number, from: number, to: number) => back.map(([y, z], i): Spot => [y + (front[i][0] - y) * k, z + (front[i][1] - z) * k]).slice(from, to)
  m.detail(() => {
    for (const k of ribs) m.slab(RIB, half + 0.0016, band(between(k, 0, back.length), 0.006))
  })
  const [a, b] = [back.at(-1)!, front.at(-1)!]
  m.strip(foot, half + 0.0025, [[a[0] - (b[0] - a[0]) * 0.03, a[1]], b], 0.009)
}
/** The port at the right side the cases fly from, and its bolt in it. */
export const port = (m: GunMaker, half: number, outline: readonly Spot[], bolt = STEEL) => {
  m.side(-1, HOLLOW, half - 0.002, half + 0.001, outline)
  const [ys, zs] = [outline.map((p) => p[0]), outline.map((p) => p[1])]
  const [y0, y1, z0, z1] = [Math.min(...ys), Math.max(...ys), Math.min(...zs), Math.max(...zs)]
  m.detail(() => m.side(-1, bolt, half, half + 0.0025, oblong(y0 + 0.012, y1 - 0.006, z0 + (z1 - z0) * 0.18, z1 - (z1 - z0) * 0.3)))
}
/** An AR's: with the lump behind it that turns the cases away, and its lid, let down. */
export const armalitePort = (m: GunMaker, c: string, half: number, y0: number, y1: number, z0: number, z1: number) => {
  port(m, half, oblong(y0, y1, z0, z1), DARK_STEEL)
  m.side(-1, c, half - 0.002, half + 0.0065, [[y0 - 0.026, z0 + 0.004], [y0 - 0.004, z0 - 0.002], [y0 - 0.004, z1 + 0.002], [y0 - 0.014, z1 + 0.002]])
  m.detail(() => m.side(-1, BLACK, half - 0.001, half + 0.005, oblong(y0, y1, z1, z1 + 0.007)))
}
/** A ring that faces along the barrel, to look through. */
export const ring = (m: GunMaker, c: string, y: number, z: number, r: number, w: number) => {
  const n = m.isFull ? 8 : 4
  for (let i = 0; i < n; i++) {
    const [a, b] = [i, i + 1].map((k) => ((k + (n === 4 ? 0.5 : 0)) * Math.PI * 2) / n).map((t) => [Math.cos(t) * r, y, z + Math.sin(t) * r])
    m.b.beam(a, b, w, c)
  }
}
/** A sight that folds, stood up on the rail: a post between two ears, or a ring to look through. */
export const foldingSight = (m: GunMaker, y: number, z: number, isFront: boolean) => {
  if (!m.isFull) return m.box(BLACK, 0, y, z - 0.02, isFront ? 0.02 : 0.016, 0.014, 0.042)
  m.slab(BLACK, 0.015, oblong(y - 0.017, y + 0.017, z - 0.011, z + 0.003), { bevel: 0.003 })
  if (isFront) {
    m.sides(BLACK, 0.0075, 0.0115, [[y - 0.008, z - 0.01], [y + 0.008, z - 0.01], [y + 0.005, z - 0.044], [y - 0.005, z - 0.044]])
    m.box(DARK_STEEL, 0, y, z - 0.023, 0.004, 0.005, 0.028)
  } else {
    m.slab(BLACK, 0.006, [[y - 0.007, z - 0.01], [y + 0.007, z - 0.01], [y + 0.004, z - 0.024], [y - 0.004, z - 0.024]])
    ring(m, BLACK, y, z - 0.033, 0.0095, 0.005)
  }
}
/** The cage on a barrel's end, from `y` on: bars round the flash, a ring before them. */
export const cage = (m: GunMaker, c: string, y: number, z: number, r = 0.0155) => {
  if (!m.isFull) return m.tube(c, y, y + 0.044, z, r)
  m.b.tube(DARK_STEEL, 0, y - 0.0025, z, r * 0.87, 0.005)
  m.b.tube(c, 0, y + 0.0085, z, r, 0.017)
  for (let i = 0; i < 5; i++) m.b.in(0, 0, z, (i * Math.PI * 2) / 5, () => m.box(c, r * 0.74, y + 0.0265, 0, r * 0.42, 0.024, r * 0.58))
  m.b.tube(c, 0, y + 0.041, z, r, 0.006)
}
/** Its muzzle, seen from before: the hole of the barrel. */
export const bore = (m: GunMaker, y: number, z: number, r: number) => m.detail(() => m.b.tube(HOLLOW, 0, y, z, r, 0.002))
/** The handle of a bolt worked by hand, at the right side, turned down: from the bolt at `y`, `z` to its knob. */
export const boltHandle = (m: GunMaker, c: string, knob: string, y: number, z: number, out: number, down: number, back: number, r: number) => {
  m.b.beam([-0.012, y, z], [-out, y - back, z + down], r * 0.9, c, 0, m.isFull ? 'tube' : 'box')
  if (m.isFull) m.b.part('ball', knob, -out - r * 0.5, y - back - 0.002, z + down + r * 0.4, r * 1.25)
  else m.box(knob, -out - r * 0.5, y - back - 0.002, z + down + r * 0.4, r * 2, r * 2, r * 2)
}
/** Two legs folded back along the barrel, from `y`, `l` long. */
export const legs = (m: GunMaker, y: number, z: number, l: number) => {
  m.box(BLACK, 0, y, z, 0.046, 0.034, 0.024)
  for (const s of [-1, 1]) {
    m.b.beam([s * 0.024, y, z + 0.01], [s * 0.032, y - l * 0.62, z + 0.022], 0.014, BLACK)
    m.b.beam([s * 0.03, y - l * 0.45, z + 0.018], [s * 0.034, y - l, z + 0.03], 0.0095, GREY)
    m.box(RUBBER, s * 0.034, y - l - 0.008, z + 0.03, 0.018, 0.02, 0.02)
    m.detail(() => m.b.beam([s * 0.024, y - 0.02, z + 0.026], [s * 0.031, y - l * 0.5, z + 0.034], 0.005, DARK_STEEL))
  }
}
