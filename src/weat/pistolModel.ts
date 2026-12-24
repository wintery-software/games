// The pistols and the revolver (gunModel.ts), after photographs of the real ones: held as every gun is (rifleModel.ts), and
// larger beside it than a long one is, as small as they are.

import { bentGuard, BLACK, BLUED, bore, BRASS, COYOTE, DARK_STEEL, DESERT, DESERT_DARK, GREY, HOLLOW, RED, RIB, RUBBER, STEEL, WALNUT, WALNUT_DARK } from './gunParts'
import { type GunMaker, oblong, slot, type Spot } from './gunShapes'

const HALF = 0.0195
/** The block that slides over the barrel, its edges broken, the barrel's end in it, and its two sights. */
const slide = (m: GunMaker, c: string, outline: readonly Spot[], z: number, barrel = DARK_STEEL, front = BLACK) => {
  const ys = outline.map((p) => p[0])
  const top = Math.min(...outline.map((p) => p[1]))
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)]
  m.slab(c, HALF, outline, { bevel: 0.005 })
  m.detail(() => {
    m.tube(BLACK, y1 - 0.004, y1 + 0.0004, z, 0.0125)
    m.tube(barrel, y1 - 0.002, y1 + 0.005, z, 0.0098)
    m.tube(DARK_STEEL, y1 - 0.004, y1 + 0.003, z + 0.0245, 0.0058)
    bore(m, y1 + 0.0055, z, 0.0062)
    for (const s of [-1, 1]) m.box(BLACK, s * 0.0078, y0 + 0.02, top - 0.0052, 0.0085, 0.013, 0.0085)
    m.box(BLACK, 0, y0 + 0.02, top - 0.0012, 0.024, 0.016, 0.004)
    m.slab(front, 0.0025, [[y1 - 0.026, top], [y1 - 0.02, top - 0.0095], [y1 - 0.014, top - 0.0095], [y1 - 0.01, top]])
  })
  if (!m.isFull) m.box(BLACK, 0, y0 + 0.02, top - 0.004, 0.022, 0.014, 0.009), m.box(BLACK, 0, y1 - 0.018, top - 0.004, 0.005, 0.012, 0.009)
}
/** Cuts across it, to hold it by: from `y`, `every` so far, leaning so much. */
const cuts = (m: GunMaker, c: string, y: number, every: number, n: number, z0: number, z1: number, lean = 0, w = 0.0032) =>
  m.detail(() => {
    for (let i = 0; i < n; i++) m.sides(c, HALF - 0.001, HALF + 0.0009, [[y + i * every + lean, z0], [y + i * every + lean + w, z0], [y + i * every - lean + w, z1], [y + i * every - lean, z1]])
  })
/** The way out for the cases, over the top and down the right side, the barrel to be seen in it. */
const breech = (m: GunMaker, y0: number, y1: number, top: number, barrel = DARK_STEEL) =>
  m.detail(() => {
    m.box(HOLLOW, 0, (y0 + y1) / 2, top - 0.0002, 0.0275, y1 - y0, 0.001)
    m.side(-1, HOLLOW, HALF - 0.004, HALF + 0.0006, [[y0, top + 0.0055], [y1, top + 0.0055], [y1, top + 0.012], [y1 - 0.005, top + 0.0165], [y0 + 0.004, top + 0.0165], [y0, top + 0.014]])
    m.side(-1, barrel, HALF, HALF + 0.0012, [[y0 + 0.003, top + 0.006], [y1 - 0.0015, top + 0.006], [y1 - 0.0015, top + 0.011], [y1 - 0.006, top + 0.0145], [y0 + 0.003, top + 0.0145]])
    m.box(barrel, 0, (y0 + y1) / 2 + 0.001, top - 0.0006, 0.025, y1 - y0 - 0.0045, 0.0014)
    // (The claw that draws them.)
    m.side(-1, RIB, HALF, HALF + 0.001, oblong(y0 - 0.024, y0 - 0.002, top + 0.007, top + 0.0125))
  })
const pistolTrigger = (m: GunMaker, y: number, z: number, h: number, c = BLACK) =>
  m.slab(c, 0.0042, [[y - 0.006, z], [y + 0.008, z], [y + 0.0045, z + h * 0.3], [y + 0.006, z + h * 0.62], [y + 0.012, z + h * 0.95], [y + 0.006, z + h], [y - 0.004, z + h * 0.66], [y - 0.0075, z + h * 0.3]])
/** What is on the frame's sides: the lever that takes it apart, the one that holds the slide open, the magazine's button, the pins. */
const works = (m: GunMaker, half: number, { lever, stop, button, pins }: { lever?: Spot; stop: Spot; button: Spot; pins: readonly Spot[] }) =>
  m.detail(() => {
    if (lever) m.sides(BLACK, half - 0.002, half + 0.0012, [[lever[0] - 0.007, lever[1] - 0.007], [lever[0] + 0.009, lever[1] - 0.007], [lever[0] + 0.006, lever[1] + 0.009], [lever[0] - 0.006, lever[1] + 0.009]])
    m.side(1, DARK_STEEL, half - 0.002, half + 0.0032, [[stop[0] - 0.012, stop[1] - 0.004], [stop[0] + 0.012, stop[1] - 0.003], [stop[0] + 0.026, stop[1] + 0.003], [stop[0] + 0.02, stop[1] + 0.006], [stop[0] - 0.012, stop[1] + 0.004]], { bevel: 0.001 })
    m.side(1, DARK_STEEL, half - 0.002, half + 0.0026, slot(button[0], button[1], 0.011, 0.0125))
    for (const [y, z] of pins) m.pin(y, z, half, 0.003, DARK_STEEL)
  })
/** The rough skin of a grip, on both sides, in rows of small squares. */
const skin = (m: GunMaker, c: string, half: number, outline: readonly Spot[]) => m.detail(() => m.sides(c, half - 0.001, half + 0.0011, outline, { bevel: 0.0008 }))

/** The frame of the one pistol made in more than one length: its nose at `front`. The hand's grooves are cut in its grip. */
const grooved = (m: GunMaker, c: string, front: number) => {
  m.slab(c, 0.0185, [[-0.062, 0.001], [-0.066, 0.008], [-0.06, 0.015], [-0.048, 0.02], [-0.041, 0.03], [-0.04, 0.045], [-0.052, 0.078], [-0.077, 0.126], [-0.08, 0.134], [-0.066, 0.142], [0.006, 0.15], [0.01, 0.146], [0.009, 0.135], [0.018, 0.122], [0.018, 0.114], [0.022, 0.102], [0.031, 0.094], [0.029, 0.084], [0.036, 0.07], [0.046, 0.066], [0.062, 0.0715], [0.122, 0.0695], [0.12, 0.046], [0.123, 0.034], [0.134, 0.025], [front - 0.006, 0.0225], [front, 0.017], [front, 0.001]], {
    bevel: 0.005,
    open: [[[0.0465, 0.045], [0.053, 0.036], [0.064, 0.031], [0.096, 0.028], [0.108, 0.035], [0.1105, 0.047], [0.108, 0.058], [0.1, 0.063], [0.062, 0.0645], [0.052, 0.058]]],
  })
  m.detail(() => {
    for (const [z0, z1] of [[0.0095, 0.0135]]) m.sides(RUBBER, 0.0178, 0.0189, oblong(0.148, front - 0.004, z0, z1))
    m.slab(RUBBER, 0.0135, oblong(front - 0.02, front - 0.015, 0.02, 0.0235))
    for (let i = 0; i < 6; i++) m.slab(RUBBER, 0.013, [[-0.056 - i * 0.0042, 0.0815 + i * 0.0078], [-0.0535 - i * 0.0042, 0.0815 + i * 0.0078], [-0.056 - i * 0.0042, 0.0855 + i * 0.0078], [-0.0588 - i * 0.0042, 0.0855 + i * 0.0078]])
  })
  skin(m, RUBBER, 0.0185, [[-0.026, 0.053], [0.018, 0.056], [-0.008, 0.132], [-0.062, 0.13]])
  pistolTrigger(m, 0.056, 0.03, 0.032)
  works(m, 0.0185, { lever: [0.086, 0.011], stop: [0.022, 0.008], button: [0.027, 0.056], pins: [[0.063, 0.006], [0.067, 0.0165], [-0.031, 0.043]] })
}
const SQUARE = (y0: number, y1: number, top: number): Spot[] => [[y0, 0.001], [y0, top + 0.004], [y0 + 0.004, top], [y1 - 0.005, top], [y1, top + 0.005], [y1, 0.001]]

export const pistol = (m: GunMaker) => {
  slide(m, GREY, SQUARE(-0.061, 0.205, -0.0335), -0.0165)
  cuts(m, RIB, -0.046, 0.0085, 6, -0.03, -0.001)
  breech(m, 0.057, 0.1, -0.0335)
  grooved(m, BLACK, 0.206)
  m.slab(RUBBER, 0.0175, [[-0.066, 0.141], [0.006, 0.149], [0.008, 0.156], [-0.068, 0.148]], { bevel: 0.002 })
}

/** (The first, longer, cut open over the muzzle to hold it down, its magazine out below the grip, and the lever for all of it behind.) */
export const glock18 = (m: GunMaker) => {
  slide(m, BLUED, SQUARE(-0.058, 0.222, -0.0325), -0.0165)
  cuts(m, BLACK, 0.0, 0.0065, 2, -0.028, -0.001)
  cuts(m, BLACK, -0.045, 0.0065, 1, -0.028, -0.001)
  breech(m, 0.063, 0.106, -0.0325)
  m.detail(() => {
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) m.box(HOLLOW, s * 0.0085, 0.15 + i * 0.017, -0.0327, 0.009, 0.0075, 0.0014)
    m.b.tube(BLACK, HALF, -0.032, -0.013, 0.0105, 0.003, 0, Math.PI / 2)
    m.side(1, RED, HALF, HALF + 0.004, [[-0.039, -0.005], [-0.033, -0.003], [-0.022, -0.024], [-0.026, -0.026]], { bevel: 0.0008 })
  })
  grooved(m, BLACK, 0.221)
  m.slab(GREY, 0.0175, [[-0.063, 0.142], [0.0, 0.149], [-0.002, 0.162], [-0.006, 0.18], [-0.014, 0.187], [-0.026, 0.186], [-0.062, 0.174]], { bevel: 0.004 })
}

/** (All of one sandy colour, tall over the hand, with a rail of four teeth under its nose.) */
export const p320 = (m: GunMaker) => {
  slide(m, DESERT, [[-0.062, 0.001], [-0.06, -0.018], [-0.056, -0.037], [-0.052, -0.04], [0.21, -0.04], [0.219, -0.034], [0.222, 0.001]], -0.0195)
  cuts(m, DESERT_DARK, -0.048, 0.0095, 6, -0.034, -0.004, 0.0045)
  cuts(m, DESERT_DARK, 0.162, 0.0095, 5, -0.034, -0.004, 0.0045)
  breech(m, 0.05, 0.096, -0.04)
  m.slab(COYOTE, 0.0195, [[-0.064, 0.001], [-0.078, 0.001], [-0.081, 0.009], [-0.068, 0.018], [-0.053, 0.024], [-0.046, 0.036], [-0.046, 0.052], [-0.056, 0.082], [-0.071, 0.122], [-0.073, 0.152], [0.01, 0.16], [0.01, 0.148], [0.022, 0.108], [0.033, 0.078], [0.044, 0.069], [0.06, 0.071], [0.108, 0.076], [0.121, 0.07], [0.119, 0.05], [0.124, 0.034], [0.136, 0.024], [0.214, 0.024], [0.22, 0.016], [0.221, 0.001]], {
    bevel: 0.0055,
    open: [[[0.044, 0.048], [0.051, 0.036], [0.066, 0.031], [0.098, 0.029], [0.108, 0.036], [0.111, 0.052], [0.109, 0.065], [0.062, 0.0635], [0.05, 0.058]]],
  })
  m.detail(() => {
    m.sides(DESERT_DARK, 0.019, 0.0202, [[0.142, 0.008], [0.216, 0.008], [0.216, 0.0115], [0.138, 0.0115]])
    for (let i = 0; i < 4; i++) m.slab(DESERT_DARK, 0.0145, oblong(0.15 + i * 0.0165, 0.1575 + i * 0.0165, 0.021, 0.0255))
  })
  skin(m, DESERT_DARK, 0.0195, [[-0.038, 0.04], [0.022, 0.044], [0.024, 0.074], [0.002, 0.142], [-0.062, 0.136], [-0.058, 0.108], [-0.036, 0.064]])
  pistolTrigger(m, 0.058, 0.03, 0.033)
  works(m, 0.0195, { stop: [0.012, 0.009], button: [0.035, 0.057], pins: [[0.06, 0.018], [-0.034, 0.028]] })
  m.detail(() => m.side(1, BLACK, 0.0175, 0.0225, [[0.074, 0.003], [0.088, 0.004], [0.112, 0.008], [0.11, 0.013], [0.082, 0.015], [0.074, 0.012]], { bevel: 0.001 }))
  m.slab(BLACK, 0.0205, [[-0.075, 0.151], [0.012, 0.159], [0.016, 0.168], [0.008, 0.171], [-0.076, 0.163]], { bevel: 0.003 })
}

/** (Short all round, hardly longer than the hand, a rest for the last finger under its magazine.) */
export const p365 = (m: GunMaker) => {
  slide(m, GREY, [[-0.074, 0.001], [-0.074, -0.028], [-0.068, -0.0365], [0.128, -0.0365], [0.14, -0.03], [0.142, 0.001]], -0.0175)
  cuts(m, RIB, -0.056, 0.0085, 6, -0.03, -0.004)
  cuts(m, RIB, 0.098, 0.0085, 4, -0.03, -0.004)
  breech(m, 0.034, 0.075, -0.0365)
  m.slab(BLACK, 0.0175, [[-0.076, 0.001], [-0.083, 0.006], [-0.078, 0.012], [-0.06, 0.018], [-0.049, 0.028], [-0.045, 0.044], [-0.047, 0.07], [-0.053, 0.102], [-0.054, 0.132], [0.024, 0.14], [0.022, 0.12], [0.026, 0.084], [0.031, 0.068], [0.042, 0.064], [0.062, 0.067], [0.09, 0.06], [0.1, 0.05], [0.102, 0.034], [0.107, 0.022], [0.118, 0.015], [0.138, 0.0135], [0.143, 0.008], [0.143, 0.001]], {
    bevel: 0.005,
    open: [[[0.031, 0.042], [0.033, 0.03], [0.042, 0.023], [0.088, 0.018], [0.094, 0.028], [0.094, 0.042], [0.086, 0.053], [0.062, 0.06], [0.04, 0.056]]],
  })
  m.detail(() => m.sides(RUBBER, 0.017, 0.0181, oblong(0.092, 0.138, 0.006, 0.009)))
  skin(m, RUBBER, 0.0175, [[-0.036, 0.05], [0.02, 0.054], [0.014, 0.126], [-0.045, 0.12]])
  pistolTrigger(m, 0.057, 0.021, 0.033)
  works(m, 0.0175, { lever: [0.075, 0.008], stop: [0.012, 0.009], button: [0.029, 0.057], pins: [[0.05, 0.012], [-0.038, 0.026]] })
  m.slab(RUBBER, 0.0185, [[-0.055, 0.131], [0.025, 0.139], [0.038, 0.146], [0.036, 0.154], [-0.054, 0.146]], { bevel: 0.003 })
}

/** (Deep cuts down the slide, leaning, before and behind, and a grip like scales.) */
export const pdp = (m: GunMaker) => {
  slide(m, BLUED, [[-0.082, 0.001], [-0.08, -0.016], [-0.073, -0.035], [0.196, -0.035], [0.203, -0.028], [0.205, 0.001]], -0.0175)
  cuts(m, STEEL, -0.054, 0.0165, 3, -0.033, -0.009, 0.0065, 0.0052)
  cuts(m, STEEL, 0.13, 0.0165, 3, -0.033, -0.009, 0.0065, 0.0052)
  breech(m, 0.056, 0.098, -0.035)
  m.detail(() => m.box(BLACK, 0, -0.012, -0.0356, 0.03, 0.074, 0.0016))
  m.slab(BLACK, 0.019, [[-0.083, 0.002], [-0.089, 0.012], [-0.082, 0.019], [-0.058, 0.021], [-0.046, 0.029], [-0.042, 0.042], [-0.046, 0.056], [-0.062, 0.088], [-0.074, 0.114], [-0.077, 0.158], [-0.07, 0.167], [0.01, 0.167], [0.012, 0.158], [0.008, 0.142], [0.014, 0.112], [0.028, 0.078], [0.036, 0.071], [0.062, 0.0745], [0.118, 0.0745], [0.121, 0.069], [0.117, 0.045], [0.124, 0.032], [0.136, 0.0265], [0.2, 0.025], [0.204, 0.016], [0.204, 0.002]], {
    bevel: 0.0055,
    open: [[[0.0445, 0.047], [0.051, 0.036], [0.064, 0.03], [0.102, 0.029], [0.11, 0.034], [0.1125, 0.048], [0.111, 0.066], [0.066, 0.0675], [0.052, 0.062]]],
  })
  m.detail(() => {
    m.sides(RUBBER, 0.0185, 0.0197, [[0.144, 0.0075], [0.2, 0.0075], [0.2, 0.0125], [0.14, 0.0125]])
    for (let i = 0; i < 4; i++) m.slab(RUBBER, 0.0145, oblong(0.152 + i * 0.0142, 0.159 + i * 0.0142, 0.0225, 0.0275))
    // (The scales, in rows, each a little out from the skin.)
    for (let i = 0; i < 7; i++) {
      const [at, y] = [0.054 + i * 0.0125, -0.03 - i * 0.0058]
      for (let k = 0; k < 4; k++) m.sides(RIB, 0.0188, 0.0204, [[y + k * 0.0098, at], [y + k * 0.0098 + 0.0036, at - 0.0036], [y + k * 0.0098 + 0.0072, at], [y + k * 0.0098 + 0.0036, at + 0.0036]])
    }
  })
  pistolTrigger(m, 0.06, 0.03, 0.034)
  works(m, 0.019, { lever: [0.08, 0.009], stop: [0.024, 0.0095], button: [0.019, 0.06], pins: [[0.096, 0.018], [-0.041, 0.028]] })
  m.slab(RUBBER, 0.0205, [[-0.069, 0.166], [0.011, 0.166], [0.014, 0.17], [0.004, 0.176], [-0.03, 0.178], [-0.068, 0.173]], { bevel: 0.003 })
}

/** (Bright steel over black, a hammer, a barrel of gold, and a mouth to its grip that finds the magazine.) */
export const staccato = (m: GunMaker) => {
  slide(m, STEEL, [[-0.058, 0.001], [-0.057, -0.03], [-0.052, -0.035], [0.214, -0.035], [0.221, -0.029], [0.222, 0.001]], -0.0175, BRASS, RED)
  cuts(m, RIB, -0.046, 0.0078, 6, -0.031, -0.002, 0.0032)
  cuts(m, RIB, 0.17, 0.0078, 5, -0.031, -0.002, 0.0032)
  breech(m, 0.054, 0.104, -0.035, BRASS)
  // The frame of steel, as long as the slide, over a grip and a guard of plastic.
  m.slab(STEEL, 0.0185, [[-0.06, 0.001], [-0.058, 0.014], [-0.036, 0.022], [0.034, 0.026], [0.122, 0.0225], [0.208, 0.0225], [0.216, 0.014], [0.217, 0.001]], { bevel: 0.004 })
  m.slab(BLACK, 0.0192, [[-0.05, 0.018], [-0.048, 0.036], [-0.05, 0.058], [-0.062, 0.094], [-0.078, 0.148], [0.012, 0.153], [0.016, 0.122], [0.03, 0.084], [0.038, 0.072], [0.052, 0.07], [0.07, 0.075], [0.112, 0.074], [0.118, 0.068], [0.118, 0.022], [0.036, 0.024]], {
    bevel: 0.0055,
    open: [[[0.044, 0.046], [0.047, 0.034], [0.056, 0.028], [0.1, 0.0265], [0.109, 0.032], [0.109, 0.06], [0.102, 0.066], [0.07, 0.067], [0.052, 0.062]]],
  })
  skin(m, RUBBER, 0.0192, [[-0.034, 0.034], [0.012, 0.038], [0.024, 0.074], [0.004, 0.142], [-0.062, 0.138], [-0.042, 0.072]])
  m.slab(STEEL, 0.026, [[-0.08, 0.144], [0.014, 0.149], [0.022, 0.168], [-0.09, 0.163]], { bevel: 0.005 })
  // A flat trigger with holes in it, the hammer, the tang over the hand and its plate behind the grip.
  m.slab(DARK_STEEL, 0.0045, [[0.058, 0.026], [0.074, 0.026], [0.07, 0.06], [0.064, 0.062], [0.056, 0.054]], { holes: [slot(0.0652, 0.036, 0.0055, 0.007), slot(0.0638, 0.048, 0.005, 0.007)] })
  m.slab(DARK_STEEL, 0.0062, [[-0.052, -0.004], [-0.054, -0.018], [-0.066, -0.03], [-0.078, -0.032], [-0.082, -0.024], [-0.076, -0.014], [-0.066, -0.008], [-0.064, 0.002]], { holes: [slot(-0.0705, -0.0225, 0.009, 0.0085)] })
  m.slab(STEEL, 0.0145, [[-0.05, 0.004], [-0.07, -0.001], [-0.084, -0.006], [-0.09, -0.001], [-0.078, 0.011], [-0.061, 0.025], [-0.053, 0.048], [-0.047, 0.048]], { bevel: 0.003 })
  works(m, 0.0192, { stop: [0.052, 0.01], button: [0.03, 0.046], pins: [[-0.03, 0.012], [0.098, 0.012]] })
  m.detail(() => m.sides(DARK_STEEL, 0.017, 0.0222, [[-0.05, 0.002], [-0.026, 0.0], [-0.022, 0.005], [-0.046, 0.011]], { bevel: 0.001 }))
}

/** (Of steel all over: a rib along its heavy barrel, seven chambers in a drum with flutes, wood in the hand.) */
export const revolver = (m: GunMaker) => {
  const z = -0.021
  // The frame, with the window the drum turns in.
  m.slab(STEEL, 0.0145, [[0.008, -0.043], [0.03, -0.045], [0.137, -0.043], [0.137, 0.018], [0.13, 0.032], [0.13, 0.064], [0.106, 0.066], [0.094, 0.077], [0.086, 0.066], [0.02, 0.068], [0.006, 0.072], [-0.03, 0.062], [-0.06, 0.05], [-0.062, 0.018], [-0.03, 0.01], [-0.004, -0.008], [0.008, -0.03]], { bevel: 0.003, open: [[[0.028, -0.03], [0.109, -0.03], [0.109, 0.042], [0.028, 0.042]]] })
  m.slab(STEEL, 0.0175, [[-0.03, 0.012], [0.004, -0.008], [0.026, -0.03], [0.026, 0.046], [0.02, 0.06], [-0.02, 0.056]], { bevel: 0.004 })
  const [c, r] = [0.006, 0.0345]
  if (m.isFull) {
    // (Its chambers, and between them the flutes: hollows in its front half.)
    m.b.in(0, 0, c, Math.PI / 8, () => m.b.tube(DARK_STEEL, 0, 0.068, 0, r, 0.075))
    for (let i = 0; i < 7; i++) {
      m.b.in(0, 0, c, (i * Math.PI * 2) / 7, () => m.plate(HOLLOW, [r - 0.004, r + 0.0006], slot(0.082, 0, 0.044, 0.0105)))
      m.b.in(0, 0, c, ((i + 0.5) * Math.PI * 2) / 7, () => (m.box(STEEL, r - 0.0015, 0.066, 0, 0.004, 0.07, 0.013), m.box(HOLLOW, r - 0.001, 0.04, 0, 0.0052, 0.006, 0.006)))
    }
    m.b.tube(BLACK, 0, 0.1075, c, 0.012, 0.005)
    m.side(1, DARK_STEEL, 0.017, 0.0225, slot(0.0, 0.016, 0.024, 0.013), { bevel: 0.002 })
  } else m.tube(DARK_STEEL, 0.03, 0.105, c, r)
  // The barrel, the rod's house under it, the rib over it, and the sights.
  m.slab(STEEL, 0.0145, [[0.135, -0.036], [0.288, -0.036], [0.292, -0.03], [0.291, 0.008], [0.284, 0.0155], [0.135, 0.0165]], { bevel: 0.005, isRound: true })
  m.detail(() => {
    m.sides(RIB, 0.0144, 0.0152, oblong(0.14, 0.287, -0.0045, -0.0025))
    for (let i = 0; i < 5; i++) m.box(HOLLOW, 0, 0.155 + i * 0.012, -0.0435, 0.009, 0.004, 0.0012)
  })
  m.slab(STEEL, 0.006, [[0.13, -0.043], [0.214, -0.043], [0.234, -0.048], [0.286, -0.05], [0.29, -0.034], [0.13, -0.034]])
  m.slab(DARK_STEEL, 0.003, [[0.246, -0.049], [0.254, -0.0515], [0.276, -0.0585], [0.284, -0.05]])
  m.detail(() => m.slab(RED, 0.0033, [[0.264, -0.0525], [0.273, -0.0575], [0.277, -0.0565], [0.274, -0.052]]))
  m.slab(BLACK, 0.0085, [[0.008, -0.048], [0.034, -0.049], [0.04, -0.044], [0.008, -0.042]])
  m.detail(() => m.box(BLACK, 0, 0.01, -0.05, 0.021, 0.005, 0.008))
  m.detail(() => m.tube(BLACK, 0.291, 0.2935, z, 0.0098))
  bore(m, 0.294, z, 0.006)
  // The hammer with its spur, the trigger in its round guard.
  m.slab(DARK_STEEL, 0.0055, [[0.006, -0.03], [-0.003, -0.032], [-0.012, -0.014], [-0.02, -0.0105], [-0.03, -0.019], [-0.042, -0.0215], [-0.043, -0.018], [-0.03, -0.01], [-0.022, 0.002], [-0.034, 0.01], [-0.006, 0.004]])
  bentGuard(m, STEEL, [[0.01, 0.07], [0.01, 0.094], [0.018, 0.112], [0.034, 0.12], [0.054, 0.118], [0.074, 0.108], [0.088, 0.092], [0.092, 0.07]], 0.0058, 0.0072)
  m.slab(DARK_STEEL, 0.005, [[0.03, 0.066], [0.052, 0.066], [0.047, 0.082], [0.05, 0.098], [0.063, 0.108], [0.058, 0.111], [0.044, 0.1], [0.038, 0.08]])
  for (const [y, at] of [[0.012, 0.062], [0.072, 0.052]]) m.pin(y, at, 0.0162, 0.004, RIB)
  // The grip, of wood, filled out behind the guard, a dark field cut in squares.
  m.slab(WALNUT, 0.0205, [[-0.06, 0.016], [-0.034, 0.018], [-0.032, 0.044], [-0.018, 0.064], [0.004, 0.072], [0.006, 0.1], [-0.006, 0.107], [-0.026, 0.108], [-0.034, 0.124], [-0.038, 0.15], [-0.044, 0.178], [-0.052, 0.198], [-0.076, 0.208], [-0.122, 0.206], [-0.13, 0.194], [-0.118, 0.152], [-0.098, 0.102], [-0.074, 0.064], [-0.064, 0.044]], { bevel: 0.008, isRound: true })
  m.detail(() => {
    m.sides(WALNUT_DARK, 0.0202, 0.0214, [[-0.06, 0.082], [-0.03, 0.092], [-0.05, 0.13], [-0.06, 0.182], [-0.106, 0.184], [-0.096, 0.146]], { bevel: 0.0008 })
    m.b.tube(BRASS, 0, -0.046, 0.074, 0.0062, 0.0432, 0, Math.PI / 2)
  })
}
