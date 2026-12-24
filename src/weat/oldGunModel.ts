// The old soldiers' rifle (gunModel.ts), wood from end to end, after photographs of ones in museums and with dealers. Held
// as every gun is (rifleModel.ts).

import { bentGuard, BLACK, BLUED, bore, DARK_STEEL, GREY, HOLLOW, STEEL, WALNUT, WALNUT_DARK } from './gunParts'
import { type GunMaker, oblong, slot, type Spot } from './gunShapes'

const WOOD = { bevel: 0.009, isRound: true } as const

/** Old triggers are a hook of steel, bent forward at its end. */
const hook = (m: GunMaker, y: number, z: number, h: number) => m.strip(DARK_STEEL, 0.004, [[y - 0.002, z], [y - 0.005, z + h * 0.4], [y - 0.002, z + h * 0.75], [y + 0.004, z + h]], 0.0055)
/** A loop for a sling, hung at `y`, `z`, swung back. */
const loop = (m: GunMaker, y: number, z: number) => m.detail(() => m.slab(STEEL, 0.009, [[y - 0.004, z], [y + 0.005, z], [y - 0.008, z + 0.02], [y - 0.018, z + 0.022], [y - 0.021, z + 0.016]], { holes: [[[y - 0.006, z + 0.006], [y - 0.002, z + 0.007], [y - 0.011, z + 0.017], [y - 0.015, z + 0.016]]] }))
/** The plate of steel the stock ends in, along its back edge. */
const buttPlate = (m: GunMaker, c: string, back: readonly Spot[], w = 0.011) => m.slab(c, 0.0205, [...back, ...back.toReversed().map(([y, z]): Spot => [y - w, z])], { bevel: 0.003 })

/** (Eight shots from a clip that flies out with the last: a sight on a drum, a rod of steel along its right side, the wood in three pieces.) */
export const garand = (m: GunMaker) => {
  const z = -0.0145
  m.slab(WALNUT, 0.0195, [[-0.348, 0.036], [-0.2, 0.029], [-0.125, 0.0275], [-0.106, 0.032], [-0.09, 0.035], [-0.072, 0.031], [-0.045, 0.016], [-0.024, 0.003], [0.01, 0.002], [0.01, 0.0585], [-0.024, 0.063], [-0.046, 0.072], [-0.066, 0.088], [-0.087, 0.11], [-0.11, 0.108], [-0.14, 0.104], [-0.18, 0.115], [-0.31, 0.165], [-0.344, 0.171]], WOOD)
  m.slab(WALNUT, 0.022, [[-0.004, 0.0], [0.2, -0.001], [0.34, -0.005], [0.466, -0.008], [0.468, 0.026], [0.44, 0.034], [0.3, 0.044], [0.215, 0.052], [0.185, 0.06], [0.164, 0.064], [0.155, 0.054], [0.075, 0.053], [-0.002, 0.059]], WOOD)
  buttPlate(m, GREY, [[-0.346, 0.0355], [-0.35, 0.06], [-0.349, 0.13], [-0.341, 0.172]])
  // The receiver, open over the clip; the bolt; the rod with its handle.
  m.slab(BLUED, 0.0165, [[-0.027, 0.004], [-0.022, -0.009], [0.018, -0.013], [0.156, -0.013], [0.156, 0.003]], { bevel: 0.003 })
  m.slab(BLUED, 0.0185, [[0.152, 0.002], [0.158, -0.016], [0.184, -0.021], [0.19, -0.028], [0.206, -0.0285], [0.21, -0.024], [0.21, 0.002]], { bevel: 0.004 })
  m.tube(DARK_STEEL, 0.045, 0.162, -0.0145, 0.0095)
  m.detail(() => m.box(HOLLOW, 0, 0.118, -0.0135, 0.021, 0.06, 0.002))
  m.side(-1, BLUED, 0.017, 0.0245, [[0.108, -0.012], [0.16, -0.015], [0.21, -0.018], [0.334, -0.018], [0.346, -0.006], [0.2, -0.004], [0.108, -0.003]], { bevel: 0.0015 })
  m.b.beam([-0.02, 0.166, -0.014], [-0.042, 0.158, -0.021], 0.0115, STEEL, 0, m.isFull ? 'tube' : 'box')
  // The rear sight, with a drum at either side.
  m.slab(BLUED, 0.0125, [[0.024, -0.012], [0.026, -0.03], [0.034, -0.036], [0.05, -0.034], [0.056, -0.028], [0.074, -0.026], [0.078, -0.029], [0.086, -0.021], [0.088, -0.013]], { bevel: 0.002 })
  m.detail(() => {
    m.b.tube(BLACK, 0, 0.038, -0.029, 0.0115, 0.054, 0, Math.PI / 2)
    m.b.tube(DARK_STEEL, 0, 0.038, -0.029, 0.0045, 0.057, 0, Math.PI / 2)
    m.box(DARK_STEEL, 0, 0.032, -0.0395, 0.009, 0.005, 0.01)
  })
  // The guard, the floor of steel before it, and the catch that locks both.
  m.slab(BLUED, 0.0145, [[0.066, 0.05], [0.156, 0.048], [0.157, 0.064], [0.076, 0.0645]], { bevel: 0.002 })
  bentGuard(m, BLUED, [[-0.018, 0.0605], [-0.012, 0.072], [0.0, 0.083], [0.018, 0.086], [0.034, 0.082], [0.042, 0.07], [0.047, 0.058], [0.072, 0.058]], 0.0058, 0.0065)
  m.detail(() => m.slab(DARK_STEEL, 0.0045, [[0.042, 0.06], [0.054, 0.06], [0.052, 0.078], [0.043, 0.077]], { holes: [slot(0.048, 0.07, 0.005, 0.008)] }))
  hook(m, 0.015, 0.056, 0.025)
  // The wood over the barrel, in two pieces, and what holds them; under them what the gas works in.
  m.slab(WALNUT_DARK, 0.0185, [[0.209, -0.026], [0.468, -0.0265], [0.47, -0.006], [0.209, -0.002]], { bevel: 0.009, isRound: true })
  m.slab(WALNUT, 0.0195, [[0.483, -0.0275], [0.68, -0.028], [0.68, 0.014], [0.483, 0.0195]], { bevel: 0.0095, isRound: true })
  m.slab(BLUED, 0.0205, [[0.466, -0.0275], [0.485, -0.028], [0.485, 0.0205], [0.466, 0.029]], { bevel: 0.007 })
  m.slab(GREY, 0.0185, [[0.679, -0.0285], [0.691, -0.0245], [0.691, 0.013], [0.679, 0.0165]], { bevel: 0.007 })
  m.detail(() => m.slab(BLUED, 0.0187, oblong(0.254, 0.264, -0.0265, -0.012), { bevel: 0.008 }))
  m.tube(BLUED, 0.2, 0.855, z, 0.0092)
  m.tube(BLUED, 0.688, 0.84, 0.003, 0.0088)
  m.tube(DARK_STEEL, 0.832, 0.843, 0.003, 0.0072)
  m.slab(DARK_STEEL, 0.0085, [[0.8, -0.022], [0.838, -0.021], [0.838, 0.002], [0.8, 0.004]], { bevel: 0.002 })
  m.detail(() => (m.tube(DARK_STEEL, 0.796, 0.838, z, 0.0122), m.slab(DARK_STEEL, 0.004, [[0.741, 0.008], [0.762, 0.008], [0.756, 0.02], [0.742, 0.019]])))
  // The front sight, a post between two wings.
  m.box(BLACK, 0, 0.81, -0.034, 0.0035, 0.007, 0.022)
  if (m.isFull) m.sides(GREY, 0.0065, 0.0095, [[0.799, -0.022], [0.8, -0.042], [0.807, -0.0475], [0.816, -0.047], [0.82, -0.041], [0.82, -0.022]])
  else m.sides(GREY, 0.0065, 0.0095, oblong(0.8, 0.82, -0.047, -0.02))
  bore(m, 0.8555, z, 0.0055)
  loop(m, 0.474, 0.024)
  loop(m, 0.694, 0.01)
  loop(m, -0.262, 0.143)
}
