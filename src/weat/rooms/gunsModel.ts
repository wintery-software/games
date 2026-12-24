// What stands in Reed's (shops.ts), after photographs of its counter and of its range on Duane Avenue: long guns stood
// close along a wall of brown boards over lit trays of pistols, boxes of rounds below, glass counters before them; and
// lanes between white partitions, black trays, paper far down on its wires.

import { GUN_MODELS } from '../gunModel'
import type { Builder } from '../model'
import type { RoomLook } from '../roomModel'
import { write } from '../signs'
import { laidIn } from './floors'
import { BLACK, box, CLOTH, light, line, looksOf, type Make, PAPER, pistol, rifle, row, STEEL, STEEL_DARK, stock, WOOD, WOOD_DARK } from './shopParts'
import { RANGE_D } from '../range'

const PINE = '#c08a4a'
const BOARD = '#7d5330'
const FELT = '#2f6b4a'
const SLAT = '#e7e6e0'
const PANEL = '#dfe3e6'
const TAN = '#cbb489'
const YELLOW = '#d9b23a'
const LIME = '#a9cf62'

/** A cabinet of glass in bright metal, open where its glass is: a white floor and two shelves, `fill` on each. */
const glassCase = (b: Builder, w: number, d: number, fill: (y: number, i: number, deep: number) => void) => {
  box(b, w - 0.02, 0.14, d * 0.84, BLACK, 0, 0, 0)
  box(b, w - 0.06, 0.03, d * 0.82, SLAT, 0, 0.14, 0)
  box(b, w - 0.04, 0.82, 0.03, SLAT, 0, 0.14, -d * 0.4)
  for (const [i, y] of [0.17, 0.44, 0.7].entries()) {
    const deep = d * (0.76 - i * 0.12)
    if (i) box(b, w - 0.08, 0.014, deep, '#a9c9c0', 0, y - 0.014, -d * 0.4 + deep / 2)
    fill(y, i, -d * 0.4 + deep / 2)
  }
  const n = Math.max(1, Math.round(w / 2))
  for (let i = 0; i <= n; i++) for (const s of [-1, 1]) box(b, 0.045, 0.95, 0.045, STEEL, -w / 2 + 0.025 + ((w - 0.05) * i) / n, 0.05, s * d * 0.41)
  for (const y of [0.13, 0.96]) box(b, w, 0.05, 0.045, STEEL, 0, y, d * 0.41)
  box(b, w, 0.05, 0.045, STEEL, 0, 0.96, -d * 0.41)
  for (const s of [-1, 1]) box(b, 0.045, 0.05, d * 0.84, STEEL, s * (w / 2 - 0.025), 0.96, 0)
  light(b, w - 0.2, 0.025, 0.03, '#fff6e2', 0, 0.93, d * 0.37, 1.4)
}
/** Things on the counter's top: a mat to lay a gun on, forms, a pen. */
const onTop = (b: Builder, x: number, isMat: boolean) => {
  if (isMat) return void (b.box(0.95, 0.025, 0.5, '#5c6348', x, 1.01, 0, b.span(-0.12, 0.12), 0), b.box(0.9, 0.02, 0.24, '#4e553c', x + 0.02, 1.035, -0.1, b.span(-0.1, 0.1), 0))
  for (let i = 0; i < 2; i++) b.box(0.24, 0.006, 0.32, PAPER, x + i * 0.27, 1.01, 0.02, b.span(-0.25, 0.25), 0)
}

const GUNS: Record<string, Make> = {
  // One bay of the long wall, from its foot: boxes of rounds, a lit tray of pistols, the ledge and its row, white slats.
  gunwall: (b, w, d, of, f) => {
    const back = -d / 2 + 0.04
    box(b, w, 2.35, 0.06, BOARD, 0, 0, back)
    box(b, w, 0.85, 0.05, SLAT, 0, 2.35, back)
    for (let y = 2.45; y < 3.15; y += 0.14) box(b, w, 0.014, 0.055, '#9a9a94', 0, y, back)
    for (const s of [-1, 1]) box(b, 0.07, 1.16, d * 0.86, PINE, s * (w / 2 - 0.035), 0, -d * 0.05)
    // Rounds on two shelves.
    for (const y of [0.04, 0.3]) {
      box(b, w - 0.1, 0.03, d * 0.8, PINE, 0, y, -d * 0.06)
      stock(b, 'ammo', w - 0.3, y + 0.03, d * 0.14, 0.85, 0.24)
    }
    // The tray slopes to who looks at it, and is lit from its upper edge.
    box(b, w - 0.1, 0.04, d * 0.86, PINE, 0, 0.56, -d * 0.04)
    for (let i = 0; i < 4; i++) {
      const [y, z] = [0.62 + i * 0.12, d * 0.3 - i * 0.18]
      box(b, w - 0.16, 0.12, 0.2, FELT, 0, y - 0.06, z)
      row(b, w - 0.3, 0.36, of === 'gun' ? 0.85 : 0.4, (x) => pistol(b, x, y + 0.09, z + 0.02, b.span(-0.5, 0.5)))
    }
    light(b, w - 0.3, 0.03, 0.05, '#ffd18a', 0, 1.09, -d * 0.02, 2)
    box(b, w, 0.06, d * 0.6, PINE, 0, 1.13, -d * 0.17)
    box(b, w, 0.02, d * 0.56, FELT, 0, 1.19, -d * 0.18)
    for (let i = 0; i < 6; i++) if (b.rnd() < 0.7) box(b, 0.16, 0.05, 0.01, b.pick([PAPER, LIME, '#d9587a']), -w / 2 + 0.3 + i * 0.46, 1.13, d * 0.135)
    // Their muzzles rest in a green rail.
    box(b, w, 0.05, 0.28, FELT, 0, 2.2, back + 0.17)
    if (of === 'gun') row(b, w - 0.15, 0.185, 0.93, (x) => b.in(x, 1.62, back + 0.3, b.span(-0.25, 0.25), () => GUN_MODELS[b.pick(['shotgun', 'shotgun', 'huntingRifle', 'rimfireRifle', 't3x', 'ar15', 'ak47', 'ddm4', 'mcx', 'sr25', 'm14', 'svd', 'vector'] as const)](b), 1.08))
    // (Clubs, axes and long blades, head up.)
    else row(b, w - 0.3, 0.26, 0.9, (x) => {
      const [c, head, isBlade] = b.pick([[WOOD, STEEL, false], [YELLOW, '#c2352b', false], [BLACK, STEEL, true], [WOOD, WOOD, false], [WOOD_DARK, STEEL, true]] as const)
      box(b, 0.045, isBlade ? 0.2 : 0.75, 0.045, c, x, 1.2, back + 0.2)
      if (isBlade) box(b, 0.075, 0.6, 0.02, head, x, 1.4, back + 0.2)
      else box(b, head === WOOD ? 0.08 : 0.19, head === WOOD ? 0.36 : 0.14, 0.07, head, x + (head === WOOD ? 0 : 0.03), head === WOOD ? 1.66 : 1.88, back + 0.2)
    })
    for (const x of [-w * 0.24, w * 0.26]) if (b.rnd() < 0.9) rifle(b, x - 0.15, b.span(2.62, 2.85), back + 0.1, b.rnd() < 0.5)
    // The day, on a card between two bays; a telephone; the flag at the end.
    if (f.x === 5) {
      box(b, 0.3, 0.4, 0.03, PAPER, w / 2, 0.98, d * 0.4)
      box(b, 0.3, 0.09, 0.035, BLACK, w / 2, 1.29, d * 0.4)
      b.in(w / 2, 1.04, d * 0.4 + 0.012, 0, () => write(b, BLACK, { text: '23', high: 0.18, thick: 0.18 }, 0, 0, 0))
    }
    if (f.x === 2) (box(b, 0.16, 0.3, 0.08, BLACK, -w / 2 + 0.12, 0.85, d * 0.4), box(b, 0.05, 0.2, 0.05, STEEL_DARK, -w / 2 + 0.08, 0.9, d * 0.46))
    if (f.x === 11) for (let i = 0; i < 7; i++) b.box(0.42, 0.036, 0.015, i % 2 ? PAPER : '#b5303a', w / 2 - 0.25, 2.5 + i * 0.037, back + 0.34, 0.5, 0)
  },
  showcase: (b, w, d, of, f) => {
    glassCase(b, w, d, (y, i, z) => {
      if (of === 'ammo') return stock(b, i < 2 ? 'ammo' : 'gun', i < 2 ? w - 0.2 : 0, y, z + 0.05, 0.85, 0.27)
      for (const at of i ? [0] : [-0.14, 0.2]) row(b, w - 0.24, 0.4, 0.85, (x) => pistol(b, x, y + 0.05, z + at, b.span(-0.5, 0.5)))
    })
    onTop(b, -w * 0.24, f.x === 3)
    onTop(b, w * 0.2, f.x === 11)
    // A green card that says where to sign, on the first of them.
    if (f.x === 7) b.box(0.34, 0.012, 0.2, LIME, 0, 1.01, 0.12, 0.2, 0)
  },
  till: (b, w, d) => {
    glassCase(b, w, d, (y, _, z) => row(b, w - 0.24, 0.3, 0.6, (x) => b.box(0.14, 0.08, 0.2, b.pick([BLACK, '#5c6348', '#a98552']), x, y, z)))
    b.in(-w * 0.18, 1.01, 0, 0.15, () => {
      box(b, 0.42, 0.14, 0.4, BLACK, 0, 0, 0)
      b.part('box', '#3c444c', 0, 0.32, -0.04, 0.36, 0.26, 0.04, -0.3)
      b.part('box', '#7fd6c0', 0, 0.32, -0.014, 0.3, 0.19, 0.02, -0.3, 0, 0, 1, 0)
    })
    box(b, 0.34, 0.1, 0.26, '#4c6a4e', w * 0.26, 1.01, 0)
  },
  // Wire on a frame, hung with small things in packets: ear muffs, slings, brushes, targets in rolls below.
  gridwall: (b, w, d) => {
    const z = -d * 0.2
    for (let x = -w / 2 + 0.05; x <= w / 2; x += 0.2) box(b, 0.014, 1.95, 0.014, BLACK, x, 0.1, z)
    for (let y = 0.1; y < 2.1; y += 0.2) box(b, w - 0.08, 0.014, 0.014, BLACK, 0, y, z)
    for (const s of [-1, 1]) box(b, 0.05, 2.1, 0.05, BLACK, s * (w / 2 - 0.04), 0, z), box(b, 0.05, 0.05, d * 0.7, BLACK, s * (w / 2 - 0.04), 0, 0)
    for (const y of [0.85, 1.2, 1.55]) row(b, w - 0.3, 0.27, 0.8, (x) => {
      if (b.rnd() < 0.3) {
        for (const s of [-1, 1]) b.part('ball', b.pick([YELLOW, '#c2352b', BLACK]), x + s * 0.07, y + 0.08, z + 0.09, 0.1, 0.13, 0.08)
        return b.beam([x - 0.08, y + 0.2, z + 0.09], [x + 0.08, y + 0.2, z + 0.09], 0.025, BLACK)
      }
      b.box(0.17, 0.24, 0.05, b.pick([PAPER, LIME, '#d8662b', '#2f5f96', BLACK]), x, y, z + 0.06, 0, 0.05)
      box(b, 0.12, 0.09, 0.055, b.pick([BLACK, STEEL]), x, y + 0.04, z + 0.062)
    })
    box(b, w - 0.1, 0.05, d * 0.6, WOOD, 0, 0.3, 0.05)
    for (let i = 0; i < 9; i++) b.tube(b.pick([PAPER, '#e4d6b4']), -w / 2 + 0.3 + i * 0.29, 0.62, b.span(-0.05, 0.2), 0.055, 0.6)
  },
  // Cases of rounds on a low table, by the hundred.
  rounds: (b, w, d) => {
    box(b, w, 0.06, d * 0.9, WOOD, 0, 0.42, 0)
    for (const x of [-1, 1]) box(b, 0.1, 0.42, d * 0.7, WOOD_DARK, x * (w / 2 - 0.2), 0, 0)
    for (const z of [-0.2, 0.2]) row(b, w - 0.1, 0.36, 0.92, (x) => {
      const c = b.pick(['#3b7a57', '#3b62a8', '#b5342c', '#2b2f33', '#b98d5c'])
      for (let y = 0, n = 1 + Math.floor(b.rnd() * 3); y < n; y++) (b.box(0.32, 0.17, 0.34, c, x, 0.48 + y * 0.175, z, b.span(-0.06, 0.06)), b.box(0.2, 0.07, 0.345, PAPER, x, 0.53 + y * 0.175, z, 0, 0))
    })
  },
  safe: (b, w, d) => {
    box(b, w * 0.9, 1.6, d * 0.84, '#3f4a44', 0, 0.04, -d * 0.04)
    box(b, w * 0.78, 1.44, 0.05, '#4f5c55', 0, 0.12, d * 0.4)
    b.part('tube', STEEL, 0, 1.02, d * 0.45, 0.12, 0.05, 0.12, Math.PI / 2)
    for (let i = 0; i < 3; i++) b.part('box', STEEL, 0, 0.72, d * 0.46, 0.34, 0.035, 0.035, 0, 0, (i * Math.PI) / 3)
    for (const y of [0.35, 1.35]) box(b, 0.06, 0.16, 0.06, STEEL_DARK, -w * 0.4, y, d * 0.41)
  },
  workbench: (b, w, d) => {
    box(b, w, 0.09, d * 0.84, WOOD, 0, 0.84, 0)
    for (const x of [-1, 1]) for (const z of [-1, 1]) box(b, 0.1, 0.84, 0.1, WOOD_DARK, x * (w / 2 - 0.08), 0, z * d * 0.34)
    box(b, w - 0.2, 0.05, d * 0.7, WOOD_DARK, 0, 0.25, 0)
    b.in(-w * 0.12, 0.99, 0.05, 0.1, () => rifle(b, 0, 0.09, 0, true))
    b.in(w * 0.36, 0.93, 0.1, 0, () => (box(b, 0.24, 0.14, 0.2, '#2f5f96', 0, 0, 0), box(b, 0.1, 0.1, 0.26, STEEL, -0.06, 0.12, 0), box(b, 0.1, 0.1, 0.26, STEEL, 0.08, 0.12, 0)))
    for (let i = 0; i < 4; i++) box(b, 0.34, 0.2, 0.3, b.pick(['#4a5a48', '#5b6a55']), -w * 0.36 + i * 0.52, 0.3, 0)
    b.beam([w * 0.15, 0.93, -d * 0.3], [w * 0.15, 1.45, -d * 0.3], 0.04, STEEL_DARK)
    b.beam([w * 0.15, 1.45, -d * 0.3], [w * 0.05, 1.5, 0], 0.04, STEEL_DARK)
    light(b, 0.2, 0.06, 0.14, '#fff2d2', w * 0.04, 1.42, 0.03, 1.8)
  },

  // ── The range ──
  // Two lanes: a white partition to each side, a black tray to stand at, over them a beam with its numbers, a tube and the wires' motor.
  lanes: (b, w, d, _, f) => {
    const H = 2.35
    const each = w / 2
    for (const x of [-w / 2, 0]) {
      box(b, 0.1, H, d * 1.1, PANEL, x + 0.05, 0.03, 0)
      box(b, 0.105, 0.12, 0.05, BLACK, x + 0.05, 0.95, d * 0.55)
      box(b, 0.03, 0.62, 0.42, SLAT, x + 0.115, 1.3, 0.05)
      box(b, 0.05, 0.16, 0.07, STEEL_DARK, x + 0.13, 1, 0.34)
    }
    if (f.x + w >= 30) box(b, 0.1, H, d * 1.1, PANEL, w / 2 - 0.05, 0.03, 0)
    box(b, w, 0.3, 0.12, '#9aa2a8', 0, H, d * 0.4)
    for (const s of [-0.5, 0.5]) {
      const x = s * each + 0.05
      box(b, each - 0.16, 0.04, 0.62, '#17181a', x, 0.96, -0.12)
      b.part('box', '#2a2c2f', x, 0.78, -0.28, each - 0.2, 0.34, 0.03, -0.35)
      light(b, each - 0.3, 0.05, 0.07, '#f3f8ff', x, H - 0.07, d * 0.3, 1.7)
      box(b, 0.26, 0.16, 0.2, STEEL_DARK, x, H - 0.05, -0.15)
      const n = f.x / 1.5 + (s < 0 ? 1 : 2)
      box(b, 0.42, 0.24, 0.02, '#c9ced2', x, H + 0.03, d * 0.4 + 0.065)
      write(b, BLACK, { text: `${n}`, high: 0.17, thick: 0.18 }, x, H + 0.065, d * 0.4 + 0.07)
      // (On some trays: rounds, muffs, a pistol laid down.)
      if (b.rnd() < 0.4) stock(b, 'ammo', 0.3, 1, -0.05, 1, 0.3)
      if (b.rnd() < 0.3) pistol(b, x + 0.3, 1.05, -0.05, 1.3)
    }
  },
  gunBench: (b, w, d) => {
    box(b, w - 0.1, 0.06, d * 0.55, '#6f767b', 0, 0.44, 0)
    for (const x of [-1, 0, 1]) box(b, 0.07, 0.44, d * 0.45, STEEL_DARK, x * (w / 2 - 0.3), 0, 0)
    for (let i = 0; i < 2; i++) b.box(0.62, 0.22, 0.3, b.pick(['#2b2f33', '#5c6348', ...CLOTH]), b.span(-w / 2 + 0.6, w / 2 - 0.6), 0.5, 0, b.span(-0.3, 0.3))
  },
  brass: (b) => {
    b.tube('#d8662b', 0, 0.2, 0, 0.18, 0.4)
    for (let i = 0; i < 14; i++) b.tube('#d2a640', b.span(-0.12, 0.12), 0.41, b.span(-0.12, 0.12), 0.014, 0.05, b.span(0, 1.5), b.span(0, 3))
    box(b, 0.6, 0.1, 0.06, STEEL_DARK, 0.1, 0.02, 0.35)
    b.beam([0.1, 0.1, 0.35], [0.3, 1.3, -0.3], 0.035, WOOD)
  },
}

/** What hangs over the counter: green, where to sign. */
const signIn = (b: Builder, x: number, z: number) => b.in(x, 2.05, z, 0, () => {
  box(b, 1.5, 0.86, 0.03, LIME, 0, 0, 0)
  for (const s of [-1, 1]) box(b, 0.012, 0.35, 0.012, STEEL, s * 0.62, 0.86, 0)
  for (const [text, high, y] of [['GUN DEPARTMENT', 0.095, 0.7], ['PLEASE SIGN IN', 0.095, 0.53], ['HERE', 0.3, 0.12]] as const) write(b, '#25301c', { text, high, thick: high > 0.2 ? 0.22 : 0.17 }, 0, y, 0.015)
})
/** A sheet with a figure on it, on its wire, holes about its middle. */
const paper = (b: Builder, x: number, z: number) => {
  for (const s of [-1, 1]) box(b, 0.03, 0.55, 0.03, STEEL_DARK, x + s * 0.2, 1.95, z)
  b.box(0.58, 1, 0.02, b.pick([PAPER, '#e4d6b4']), x, 0.95, z, b.span(-0.08, 0.08), 0)
  box(b, 0.34, 0.5, 0.012, BLACK, x, 1.05, z + 0.012)
  b.part('tube', BLACK, x, 1.68, z + 0.012, 0.09, 0.012, 0.09, Math.PI / 2)
  for (let i = 0; i < 6; i++) box(b, 0.03, 0.03, 0.01, PAPER, x + b.span(-0.13, 0.13), b.span(1.15, 1.5), z + 0.022)
}

export const GUNS_LOOK: RoomLook = {
  floor: '#97938a',
  wall: '#ddd9cf',
  trim: '#3b4046',
  cap: '#c9c4b7',
  laid: laidIn([{ at: [24, 27, 30, 32], c: '#3b4046' }, { at: [0, 28, 30, 40], c: '#2d3a50' }, { at: [0, 0, 30, RANGE_D], c: '#8e877a', by: 0.05 }], { c: '#a6a49d', by: 0.03 }),
  fixture: looksOf(GUNS),
  hung: [
    // Tan boards along the lanes, and what the shots go into.
    { side: 'west', at: RANGE_D / 2, model: (b) => (box(b, RANGE_D, 3, 0.05, TAN, 0, 0.1, 0.025), [-6, 0, 6].forEach((x) => box(b, 0.03, 3, 0.055, '#a8946d', x, 0.1, 0.028))) },
    { side: 'east', at: RANGE_D / 2, model: (b) => (box(b, RANGE_D, 3, 0.05, TAN, 0, 0.1, 0.025), [-6, 0, 6].forEach((x) => box(b, 0.03, 3, 0.055, '#a8946d', x, 0.1, 0.028))) },
    { side: 'north', at: 15, model: (b) => {
      b.part('box', '#1d1e20', 0, 1.5, 0.35, 30, 3.1, 0.1, -0.2, 0, 0, 0, 0)
      for (let i = 0; i < 90; i++) b.box(b.span(0.05, 0.16), b.span(0.05, 0.12), 0.02, '#3a3b3d', b.span(-14.6, 14.6), b.span(0.7, 2), 0.5, b.span(0, 1))
    } },
  ],
  more: (b) => {
    signIn(b, 8.6, 30.1)
    // Yellow across the floor at each five yards, spent brass thick near the booths and thinner on.
    for (const z of [4.5, 9.1, 13.7, 18.2, 22.2]) line(b, YELLOW, 0, z, 30, 0.09)
    line(b, '#b5303a', 0, 24.9, 30, 0.1)
    for (let i = 0; i < 260; i++) b.box(0.05, 0.016, 0.016, b.pick(['#d2a640', '#b98f35', '#a8a29a']), b.span(0.2, 29.8), 0, RANGE_D - 0.1 - b.rnd() ** 2 * 9, b.span(0, 3), 0.05)
    for (let i = 0; i < 40; i++) b.box(0.05, 0.016, 0.016, '#d2a640', b.span(0.2, 29.8), 0, b.span(24.1, 25.6), b.span(0, 3), 0.05)
    for (let i = 0; i < 60; i++) b.part('clump', b.pick(['#242526', '#2f3031', '#1c1d1e']), b.span(0, 30), 0.02, b.span(0.4, 1.4), 0.3, 0.12, 0.25)
    // The wires each paper runs on.
    for (let i = 0; i < 20; i++) {
      const x = i * 1.5 + 0.8
      box(b, 0.035, 0.035, RANGE_D - 1.5, STEEL_DARK, x, 2.5, RANGE_D / 2 + 0.5)
      if (b.rnd() < 0.7) paper(b, x, b.pick([4.5, 9, 13.5, 18, 21]) + b.span(-0.8, 0.8))
    }
  },
  lamps: [
    [9.5, 2.8, 31.2],
    [21, 2.8, 33.5],
    [7.5, 2.8, 25],
    [22.5, 2.8, 25],
    [8, 2.8, 15],
    [22, 2.8, 15],
  ],
}
