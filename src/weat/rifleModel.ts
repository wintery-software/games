// The rifles made finely (gunModel.ts has the rest), after photographs of the real ones: held as every gun is, the barrel
// up from the hand (y), the sights to the back (−z), the left side to +x. A third larger than they are, as the other long
// guns, to be seen in a hand. No maker's mark is on either.

import type { GunKind } from './guns'
import { leaning, oblong, panels, plate, rail, slab, slot, type Spot } from './gunShapes'
import type { Builder } from './model'

const BLACK = '#565e67'
const RUBBER = '#474e56'
const RIB = '#667079'
const STEEL = '#8f99a2'
const TORNADO = '#7c8a94'
const COYOTE = '#b39468'
/** What is moulded, not milled: a little redder. */
const COYOTE_GRIP = '#ab8c60'

/**
 * Where the parts a gun is made better with go (weaponAffixes.ts), for when they are to be seen on it: a glass on the rail,
 * what is screwed to the muzzle, a grip under the handguard, a laser at its left side, a magazine at its well's mouth, a stock.
 */
export type Mount = 'sight' | 'muzzle' | 'foregrip' | 'laser' | 'magazine' | 'stock'
export const GUN_MOUNTS = {
  mcx: { sight: [0, 0.04, -0.066], muzzle: [0, 0.476, -0.014], foregrip: [0, 0.33, 0.0275], laser: [0.026, 0.4, -0.014], magazine: [0, 0.115, 0.08], stock: [0, -0.131, -0.014] },
  ddm4: { sight: [0, 0.04, -0.06], muzzle: [0, 0.729, -0.017], foregrip: [0, 0.48, 0.012], laser: [0.029, 0.62, -0.017], magazine: [0, 0.103, 0.094], stock: [0, -0.146, -0.017] },
} satisfies Partial<Record<GunKind, Record<Mount, readonly [x: number, y: number, z: number]>>>

const EIGHTH = Math.PI / 4
/** Both sides alike. */
const both = (f: (side: 1 | -1) => void) => (f(1), f(-1))
/** A pin's or a screw's head, on both sides of what is `half` wide. */
const pin = (b: Builder, y: number, z: number, half: number, r = 0.005, c = BLACK) => b.tube(c, 0, y, z, r, half * 2 + 0.003, 0, Math.PI / 2)
const onSide = (b: Builder, side: 1 | -1, c: string, from: number, to: number, outline: readonly Spot[], bevel = 0) => plate(b, c, side > 0 ? [from, to] : [-to, -from], outline, { bevel })

/** The guard about the trigger, and the trigger, from the magazine's well at `y1` back to the grip at `y0`. */
const trigger = (b: Builder, c: string, y0: number, y1: number, z: number, h: number) => {
  slab(b, c, 0.0065, [[y0, z], [y1, z], [y1, z + h * 0.75], [y1 - 0.012, z + h], [y0 + 0.016, z + h], [y0, z + h * 0.7]], { holes: [[[y0 + 0.007, z + 0.001], [y1 - 0.007, z + 0.001], [y1 - 0.007, z + h * 0.68], [y1 - 0.016, z + h - 0.007], [y0 + 0.02, z + h - 0.007], [y0 + 0.007, z + h * 0.65]]] })
  const y = (y0 + y1) / 2
  slab(b, STEEL, 0.004, [[y - 0.008, z], [y + 0.004, z], [y + 0.001, z + h * 0.35], [y + 0.007, z + h * 0.65], [y, z + h * 0.65], [y - 0.007, z + h * 0.35]])
}
/** A magazine of 30: leaning forward, ribbed, a wider foot. `top` and `foot`: its back and front edges there. */
const magazine = (b: Builder, c: string, [t0, t1, tz]: readonly [number, number, number], [f0, f1, fz]: readonly [number, number, number], bow: number) => {
  const at = (k: number): [number, number, number] => [t0 + (f0 - t0) * k - bow * 4 * k * (1 - k), t1 + (f1 - t1) * k - bow * 4 * k * (1 - k), tz + (fz - tz) * k]
  const steps = [0, 0.33, 0.66, 1].map(at)
  slab(b, c, 0.0135, [...steps.map(([y, , z]): Spot => [y, z]), ...steps.toReversed().map(([, y, z]): Spot => [y, z - 0.004])], { bevel: 0.003 })
  for (const k of [0.36, 0.5, 0.64, 0.78]) {
    const [[a0, a1, az], [c0, c1, cz]] = [at(k), at(k + 0.055)]
    slab(b, RIB, 0.0152, [[a0 + 0.008, az], [a1 - 0.008, az - 0.004], [c1 - 0.008, cz - 0.004], [c0 + 0.008, cz]])
  }
  slab(b, RUBBER, 0.0165, [[f0 - 0.004, fz - 0.008], [f1 + 0.004, fz - 0.012], [f1 + 0.006, fz + 0.004], [f0 - 0.002, fz + 0.008]], { bevel: 0.002 })
}
/** The port at the right side the cases fly from, its bolt in it, the lump behind it that turns them away, and the knob that closes it. */
const port = (b: Builder, c: string, half: number, y0: number, y1: number, z0: number, z1: number) => {
  onSide(b, -1, RUBBER, half - 0.002, half + 0.001, oblong(y0, y1, z0, z1))
  onSide(b, -1, STEEL, half, half + 0.0025, oblong(y0 + 0.012, y1 - 0.006, z0 + 0.005, z1 - 0.009))
  onSide(b, -1, c, half - 0.002, half + 0.0065, [[y0 - 0.026, z0 + 0.004], [y0 - 0.004, z0 - 0.002], [y0 - 0.004, z1 + 0.002], [y0 - 0.014, z1 + 0.002]])
  // (The lid, let down.)
  onSide(b, -1, BLACK, half - 0.001, half + 0.005, oblong(y0, y1, z1, z1 + 0.007))
}
/** A sight that folds, stood up on the rail: a post between two ears, or a ring to look through. */
const foldingSight = (b: Builder, y: number, z: number, isFront: boolean) => {
  slab(b, BLACK, 0.015, oblong(y - 0.017, y + 0.017, z - 0.011, z + 0.003), { bevel: 0.003 })
  if (isFront) {
    both((s) => onSide(b, s, BLACK, 0.0075, 0.0115, [[y - 0.008, z - 0.01], [y + 0.008, z - 0.01], [y + 0.005, z - 0.044], [y - 0.005, z - 0.044]]))
    b.part('box', STEEL, 0, y, z - 0.023, 0.004, 0.005, 0.028)
  } else {
    slab(b, BLACK, 0.006, [[y - 0.007, z - 0.01], [y + 0.007, z - 0.01], [y + 0.004, z - 0.024], [y - 0.004, z - 0.024]])
    // (The ring faces along the barrel.)
    for (let i = 0; i < 8; i++) {
      const [a, c] = [i * EIGHTH, (i + 1) * EIGHTH].map((t) => [Math.cos(t) * 0.0095, y, z - 0.033 + Math.sin(t) * 0.0095])
      b.beam(a, c, 0.005, BLACK)
    }
  }
}

/**
 * The short one, in coyote: a handguard with flat sides and leaning windows over its slots, one rail over all of it, a
 * grip of the same colour, and a thin stock behind a hinge.
 */
export const mcx = (b: Builder) => {
  // The receiver, in two halves, and what the magazine goes up into.
  slab(b, COYOTE, 0.0215, [[-0.108, -0.04], [-0.09, -0.053], [0.19, -0.053], [0.19, 0.012], [-0.09, 0.012], [-0.108, 0]], { bevel: 0.005 })
  slab(b, COYOTE_GRIP, 0.02, [[-0.092, 0.008], [0.158, 0.008], [0.158, 0.071], [0.07, 0.086], [0.07, 0.052], [-0.03, 0.052], [-0.062, 0.05], [-0.092, 0.026]], { bevel: 0.004 })
  slab(b, COYOTE_GRIP, 0.0225, [[0.068, 0.076], [0.16, 0.06], [0.161, 0.072], [0.068, 0.089]], { bevel: 0.002 })
  magazine(b, BLACK, [0.074, 0.156, 0.066], [0.094, 0.178, 0.23], 0.002)
  trigger(b, COYOTE_GRIP, -0.006, 0.07, 0.05, 0.05)
  slab(b, COYOTE_GRIP, 0.0175, [[-0.004, 0.048], [-0.014, 0.076], [-0.013, 0.096], [-0.034, 0.18], [-0.1, 0.165], [-0.076, 0.09], [-0.061, 0.066], [-0.075, 0.046]], { bevel: 0.006 })
  slab(b, BLACK, 0.0165, [[-0.034, 0.178], [-0.1, 0.163], [-0.104, 0.169], [-0.035, 0.185]])
  // Its small works: the bolt's port and handle, the catches and the pins.
  port(b, COYOTE, 0.0215, 0.05, 0.155, -0.031, 0.002)
  onSide(b, -1, BLACK, 0.02, 0.029, [[-0.026, -0.022], [0.018, -0.026], [0.018, -0.006], [-0.026, -0.008]], 0.002)
  onSide(b, 1, BLACK, 0.019, 0.0245, [[0.036, 0.012], [0.05, 0.012], [0.052, 0.036], [0.04, 0.042], [0.034, 0.03]], 0.001)
  both((s) => onSide(b, s, BLACK, 0.019, 0.025, [[-0.052, 0.025], [-0.02, 0.022], [-0.02, 0.028], [-0.052, 0.033]], 0.001))
  pin(b, -0.08, 0.008, 0.0215, 0.009)
  pin(b, 0.148, 0.018, 0.02, 0.006)
  pin(b, 0.0, 0.034, 0.02, 0.0035)
  b.part('box', BLACK, 0, -0.095, -0.049, 0.06, 0.017, 0.01)
  b.part('box', BLACK, 0, -0.068, -0.055, 0.018, 0.045, 0.007)

  // The handguard: the leaning windows, one large one at the front, and the two rows of slots, to the muzzle.
  const [z, half] = [-0.014, 0.026]
  const windows = [...[0.225, 0.252, 0.279, 0.306].map((y) => leaning(y, -0.019, 0.015, 0.012, 0.004)), slot(0.352, -0.0165, 0.036, 0.019), ...[0.394, 0.419].map((y) => leaning(y, -0.019, 0.014, 0.012, 0.004))]
  const row = (from: number, z: number, n: number) => Array.from({ length: n }, (_, i) => slot(from + i * 0.055, z, 0.042, 0.0095))
  panels(b, COYOTE, 0, z, half, oblong(0.185, 0.445, -0.031, 0.0275), [...windows, ...row(0.253, 0.009, 4)])
  // (Below, drawn in on either side to a narrow foot.)
  panels(b, COYOTE, EIGHTH, 0.0027, 0.0252, oblong(0.2, 0.445, -0.0115, 0.0115), row(0.268, 0, 3))
  slab(b, COYOTE, 0.0095, oblong(0.2, 0.445, 0.0255, 0.0275))
  slab(b, COYOTE, 0.026, [[0.158, -0.053], [0.2, -0.053], [0.212, 0.02], [0.2, 0.0275], [0.176, 0.02], [0.158, 0.01]], { bevel: 0.006 })
  slab(b, COYOTE, 0.026, [[0.188, -0.053], [0.445, -0.053], [0.445, -0.0445], [0.188, -0.0445]], { bevel: 0.006 })
  pin(b, 0.172, -0.006, 0.026, 0.005)
  rail(b, COYOTE, -0.045, 0.445, -0.052, 0.014)

  // The barrel, and what is on its end: three prongs, behind them where a silencer is locked on.
  b.tube(BLACK, 0, 0.33, z, 0.0105, 0.29)
  b.tube(STEEL, 0, 0.32, z - 0.022, 0.006, 0.24)
  b.tube(BLACK, 0, 0.482, z, 0.0165, 0.018)
  b.tube(STEEL, 0, 0.494, z, 0.0135, 0.008)
  for (let i = 0; i < 3; i++) b.in(0, 0, z, (i * Math.PI * 2) / 3 + 0.5, () => b.part('box', BLACK, 0.0085, 0.51, 0, 0.009, 0.026, 0.0125))

  // The hinge, the bar and the butt.
  slab(b, BLACK, 0.017, [[-0.131, -0.042], [-0.106, -0.042], [-0.106, 0.006], [-0.114, 0.022], [-0.131, 0.022]], { bevel: 0.003 })
  b.tube(STEEL, 0.017, -0.12, -0.01, 0.006, 0.02, Math.PI / 2)
  slab(b, COYOTE_GRIP, 0.012, oblong(-0.338, -0.13, -0.033, -0.009), { bevel: 0.003 })
  slab(b, BLACK, 0.0165, oblong(-0.306, -0.158, -0.038, -0.006), { bevel: 0.005 })
  slab(b, COYOTE_GRIP, 0.013, [[-0.322, -0.034], [-0.322, -0.006], [-0.337, 0.018], [-0.342, 0.112], [-0.372, 0.112], [-0.368, -0.034]], { bevel: 0.002, holes: [[[-0.332, -0.024], [-0.334, -0.008], [-0.357, 0.002], [-0.357, -0.014]], [[-0.345, 0.012], [-0.348, 0.088], [-0.36, 0.088], [-0.358, 0.012]]] })
  slab(b, RUBBER, 0.0185, [[-0.364, -0.037], [-0.368, 0.115], [-0.38, 0.11], [-0.386, 0.098], [-0.386, -0.022], [-0.378, -0.037]], { bevel: 0.004 })

  foldingSight(b, 0.42, -0.063, true)
  foldingSight(b, -0.022, -0.063, false)
}

/**
 * The long one, in grey: a slim handguard of eight sides, slotted nearly to the muzzle, one rail over all of it, a grip
 * and a stock of black, that with a large opening before the butt.
 */
export const ddm4 = (b: Builder) => {
  const z = -0.017
  // The receiver, in two halves, and what the magazine goes up into.
  slab(b, TORNADO, 0.021, [[-0.087, -0.032], [-0.076, -0.046], [0.187, -0.046], [0.187, 0.003], [0.1, 0.011], [-0.06, 0.011], [-0.087, 0.004]], { bevel: 0.006 })
  slab(b, TORNADO, 0.019, [[-0.093, -0.002], [-0.075, 0.006], [0.158, 0.006], [0.162, 0.028], [0.153, 0.09], [0.055, 0.094], [0.05, 0.053], [-0.02, 0.053], [-0.078, 0.05], [-0.093, 0.03]], { bevel: 0.004 })
  slab(b, TORNADO, 0.0225, [[0.053, 0.072], [0.157, 0.07], [0.154, 0.092], [0.054, 0.096]], { bevel: 0.003 })
  magazine(b, BLACK, [0.062, 0.147, 0.076], [0.083, 0.18, 0.226], 0.006)
  trigger(b, TORNADO, -0.02, 0.054, 0.051, 0.038)
  slab(b, BLACK, 0.0175, [[-0.016, 0.047], [-0.026, 0.082], [-0.024, 0.098], [-0.047, 0.183], [-0.113, 0.172], [-0.098, 0.115], [-0.076, 0.068], [-0.086, 0.047]], { bevel: 0.007 })
  slab(b, RUBBER, 0.0186, [[-0.038, 0.09], [-0.032, 0.1], [-0.052, 0.172], [-0.1, 0.163], [-0.086, 0.11]])
  // Its small works: the port, the knob that closes the bolt, the catches, the pins and the handle it is loaded by.
  port(b, TORNADO, 0.021, 0.035, 0.112, -0.031, -0.008)
  b.beam([-0.02, -0.02, -0.018], [-0.034, -0.034, -0.018], 0.014, BLACK, 0, 'tube')
  onSide(b, 1, BLACK, 0.018, 0.024, [[0.034, 0.012], [0.05, 0.01], [0.052, 0.03], [0.044, 0.044], [0.036, 0.032]], 0.001)
  onSide(b, -1, BLACK, 0.018, 0.024, [[0.034, 0.03], [0.048, 0.03], [0.048, 0.042], [0.034, 0.042]], 0.001)
  onSide(b, 1, BLACK, 0.018, 0.025, [[-0.062, 0.022], [-0.03, 0.019], [-0.03, 0.025], [-0.062, 0.031]], 0.001)
  pin(b, -0.074, 0.018, 0.019, 0.005)
  pin(b, 0.147, 0.018, 0.019, 0.005)
  pin(b, 0.005, 0.032, 0.019, 0.0035)
  pin(b, -0.028, 0.038, 0.019, 0.0035)
  b.part('box', BLACK, 0, -0.079, -0.043, 0.062, 0.016, 0.01)
  b.part('box', BLACK, 0, -0.056, -0.049, 0.016, 0.045, 0.006)

  // The handguard: slots in every face but the lowest, and the block it is bolted on by.
  const [r, from, to] = [0.029, 0.187, 0.7]
  const face = oblong(from, to, -0.0121, 0.0121)
  const slots = Array.from({ length: 7 }, (_, i) => slot(0.275 + i * 0.0642, 0, 0.046, 0.0105))
  for (const turn of [0, EIGHTH]) panels(b, TORNADO, turn, z, r, face, slots)
  panels(b, TORNADO, -EIGHTH, z, r, face)
  slab(b, TORNADO, 0.0121, oblong(from, to, z + r - 0.004, z + r))
  slab(b, TORNADO, 0.0125, oblong(from, to, -0.049, -0.043))
  slab(b, TORNADO, 0.031, [[0.187, -0.036], [0.232, -0.036], [0.24, -0.026], [0.24, 0.0], [0.23, 0.014], [0.187, 0.014]], { bevel: 0.008 })
  for (const y of [0.2, 0.225]) pin(b, y, -0.012, 0.031, 0.0045)
  rail(b, TORNADO, -0.04, to, -0.046, 0.014)

  // The barrel, the tube for its gas over it, and the cage on its end.
  b.tube(BLACK, 0, 0.46, z, 0.0105, 0.55)
  b.tube(STEEL, 0, 0.36, z - 0.017, 0.004, 0.32)
  b.tube(BLACK, 0, 0.5, z - 0.006, 0.015, 0.035)
  b.tube(STEEL, 0, 0.731, z, 0.0135, 0.005)
  b.tube(BLACK, 0, 0.742, z, 0.0155, 0.017)
  for (let i = 0; i < 5; i++) b.in(0, 0, z, (i * Math.PI * 2) / 5, () => b.part('box', BLACK, 0.0115, 0.76, 0, 0.0065, 0.024, 0.009))
  b.tube(BLACK, 0, 0.7745, z, 0.0155, 0.006)

  // The tube behind, its ring, and the stock that slides on it.
  b.tube(BLACK, 0, -0.21, z, 0.0165, 0.25)
  b.tube(STEEL, 0, -0.1, z, 0.0215, 0.012)
  slab(b, BLACK, 0.0165, [[-0.136, -0.037], [-0.375, -0.037], [-0.375, 0.143], [-0.275, 0.143], [-0.215, 0.056], [-0.19, 0.042], [-0.136, 0.022]], { bevel: 0.005, holes: [[[-0.246, 0.026], [-0.342, 0.026], [-0.342, 0.112], [-0.332, 0.12], [-0.302, 0.12]]] })
  slab(b, RUBBER, 0.0245, [[-0.155, -0.034], [-0.365, -0.034], [-0.365, 0.012], [-0.17, 0.012], [-0.155, 0]], { bevel: 0.008 })
  slab(b, BLACK, 0.0205, [[-0.182, 0.024], [-0.232, 0.024], [-0.226, 0.052], [-0.208, 0.056]], { bevel: 0.002 })
  slab(b, RUBBER, 0.0205, [[-0.37, -0.039], [-0.37, 0.147], [-0.38, 0.147], [-0.388, 0.135], [-0.388, -0.03], [-0.382, -0.039]], { bevel: 0.004 })
  pin(b, -0.352, -0.012, 0.0205, 0.006, STEEL)

  foldingSight(b, 0.665, -0.06, true)
  foldingSight(b, -0.018, -0.06, false)
}
