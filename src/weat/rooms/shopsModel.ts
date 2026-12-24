// How the shops still open look inside (shops.ts): the gun shop and the petrol station's booth, each in a file of its
// own; and here, what the army gives out in its tent.

import { type Clothing, CLOTHES, type ClothingKind } from '../clothes'
import { drawEyes } from '../figure'
import { CLOTHES_MODELS } from '../groceryModel'
import type { Builder } from '../model'
import type { RoomLook } from '../roomModel'
import { GUNS_LOOK } from './gunsModel'
import { box, CARTON, CLOTH, light, looksOf, type Make, OLIVE, OLIVE_DARK, PAPER, row, STEEL, STEEL_DARK, stock, WOOD, WOOD_DARK } from './shopParts'
import { STATION_LOOK } from './stationModel'

/** Of a place, some of the clothes there are. */
const clothesOf = (...places: Clothing['place'][]) => (Object.keys(CLOTHES) as ClothingKind[]).filter((k) => places.includes(CLOTHES[k].place))
const [TOPS, TROUSERS, SHOES, HATS] = [clothesOf('body'), clothesOf('legs'), clothesOf('feet'), clothesOf('head')]
/** Whoever gives out what the army has. `head`: as the clerk's (stationModel.ts). */
export const soldier = (b: Builder, head = b, isShut = false) => {
  for (const x of [-0.08, 0.08]) box(b, 0.14, 0.88, 0.16, OLIVE_DARK, x, 0, 0)
  box(b, 0.36, 0.6, 0.22, OLIVE, 0, 0.8, 0)
  box(b, 0.38, 0.42, 0.26, '#4a5136', 0, 0.94, 0)
  for (const s of [-1, 1]) (b.beam([s * 0.22, 1.36, 0], [s * 0.2, 1, 0.16], 0.1, OLIVE), box(b, 0.08, 0.08, 0.1, '#c98f68', s * 0.2, 0.94, 0.2))
  box(b, 0.11, 0.07, 0.11, '#c98f68', 0, 1.4, 0)
  box(head, 0.17, 0.2, 0.18, '#d09a74', 0, 1.46, 0.01)
  box(head, 0.24, 0.1, 0.26, OLIVE_DARK, 0, 1.62, 0)
  box(head, 0.26, 0.04, 0.3, OLIVE_DARK, 0, 1.6, 0.02)
  drawEyes(head, isShut, 1.545)
}
const RELIEF: Record<string, Make> = {
  // (Field shelves, their goods in rows on them, and what is still packed below.)
  stores: (b, w, d, of) => {
    for (const x of [-1, 1]) for (const z of [-1, 1]) box(b, 0.05, 1.85, 0.05, OLIVE_DARK, x * (w / 2 - 0.05), 0, z * (d / 2 - 0.12))
    for (const [i, y] of [0.12, 0.72, 1.28].entries()) {
      box(b, w - 0.06, 0.04, d - 0.2, OLIVE, 0, y, 0)
      if (i) stock(b, of ?? 'food', w - 0.2, y + 0.04, 0.1, 0.8, 0.34)
      else row(b, w - 0.1, 0.62, 0.9, (x) => (b.box(0.54, b.span(0.34, 0.48), 0.6, b.pick([...CARTON, OLIVE]), x, y + 0.04, 0)))
    }
    box(b, w - 0.04, 0.05, d - 0.18, OLIVE, 0, 1.83, 0)
  },
  // (A folding table under a blanket, the list and the money box on it, and who keeps them.)
  issue: (b, w, d) => {
    box(b, w - 0.1, 0.05, d - 0.3, OLIVE_DARK, 0, 0.78, 0.08)
    box(b, w - 0.12, 0.5, 0.03, OLIVE, 0, 0.3, d / 2 - 0.08)
    for (const x of [-1, 1]) box(b, 0.06, 0.78, d - 0.4, STEEL_DARK, x * (w / 2 - 0.2), 0, 0.08)
    b.box(0.34, 0.03, 0.44, PAPER, -0.5, 0.83, 0.12, 0.1, 0)
    b.box(0.36, 0.16, 0.26, '#4c6a4e', -1.3, 0.83, 0.08, -0.1, 0)
    for (let i = 0; i < 3; i++) b.box(0.32, 0.09, 0.26, b.pick(CLOTH), 1.3, 0.83 + i * 0.09, 0.1)
    b.tube(STEEL, 0.75, 0.93, 0.1, 0.09, 0.2)
    light(b, 0.1, 0.1, 0.1, '#fff0cc', 0.75, 0.88, 0.1, 1.4)
    b.in(0.1, 0, -d / 2 + 0.14, 0, () => soldier(b))
  },
  // (What hangs on it is seen from its side: sleeve to sleeve.)
  rail: (b, w, d) => {
    for (const s of [-1, 1]) {
      box(b, 0.05, 1.55, 0.05, STEEL_DARK, s * (w / 2 - 0.08), 0, 0)
      box(b, 0.06, 0.05, d * 0.8, STEEL_DARK, s * (w / 2 - 0.08), 0, 0)
    }
    b.part('tube', STEEL, 0, 1.55, 0, 0.03, w - 0.1, 0.03, 0, 0, Math.PI / 2)
    row(b, w - 0.3, 0.17, 0.88, (x) => {
      const isTop = b.rnd() < 0.7
      const { tone, trim } = CLOTHES[b.pick(isTop ? TOPS : TROUSERS)]
      const h = isTop ? 0.72 : 0.95
      box(b, 0.02, 0.1, 0.02, STEEL_DARK, x, 1.46, 0)
      b.box(0.1, h, isTop ? 0.44 : 0.3, tone, x, 1.46 - h, 0)
      if (isTop) for (const s of [-1, 1]) b.part('box', tone, x, 1.2, s * 0.27, 0.09, 0.56, 0.12, -s * 0.16)
      box(b, 0.105, 0.06, isTop ? 0.2 : 0.31, trim, x, 1.41, 0)
    })
    row(b, w - 0.4, 0.8, 0.6, (x) => b.in(x, 0, 0.04, 0, () => CLOTHES_MODELS[b.pick(SHOES)](b), 0.9))
  },
  folded: (b, w, d) => {
    box(b, w * 0.92, 0.08, d * 0.92, WOOD, 0, 0.72, 0)
    box(b, w * 0.6, 0.72, d * 0.6, WOOD_DARK, 0, 0, 0)
    for (const x of [-1, 0, 1]) for (const z of [-1, 1]) for (let i = 0, n = 1 + Math.floor(b.rnd() * 4), c = b.pick(CLOTH); i < n; i++) b.box(0.42, 0.08, 0.36, i % 3 ? c : b.pick(CLOTH), x * w * 0.29, 0.8 + i * 0.085, z * d * 0.22)
    b.in(0, 0.8, 0, 0, () => CLOTHES_MODELS[b.pick(HATS)](b), 0.9)
  },
  shoes: (b, w, d) => {
    box(b, w - 0.04, 2, 0.07, '#e6dfd0', 0, 0, -d / 2 + 0.05)
    for (const s of [-1, 1]) box(b, 0.06, 2, d * 0.7, WOOD, s * (w / 2 - 0.03), 0, -d * 0.12)
    for (const y of [0.1, 0.6, 1.1, 1.6]) {
      box(b, w - 0.1, 0.05, d * 0.66, WOOD, 0, y, -d * 0.12)
      row(b, w - 0.2, 0.42, 0.85, (x) => b.in(x, y + 0.05, -0.08, b.span(-0.2, 0.2), () => CLOTHES_MODELS[b.pick(SHOES)](b), 1.05))
    }
  },
  // (Its curtain is half drawn.)
  fitting: (b, w, d) => {
    const H = 2.15
    for (const s of [-1, 1]) box(b, 0.07, H, d - 0.1, '#e6dfd0', s * (w / 2 - 0.04), 0, -0.03)
    box(b, w, H, 0.07, '#e6dfd0', 0, 0, -d / 2 + 0.05)
    b.part('tube', STEEL, 0, H - 0.08, d / 2 - 0.08, 0.03, w - 0.1, 0.03, 0, 0, Math.PI / 2)
    for (let i = 0; i < 7; i++) b.box(0.15, H - 0.3, 0.08, i % 2 ? '#8f3b46' : '#a3485a', -w / 2 + 0.17 + i * 0.15, 0.16, d / 2 - (i % 2 ? 0.1 : 0.06))
    box(b, w * 0.6, 0.08, 0.36, WOOD, w * 0.12, 0.45, -d / 2 + 0.28)
    box(b, 0.5, 1.4, 0.03, '#b9d6e2', w * 0.2, 0.6, -d / 2 + 0.1)
    box(b, w * 0.86, 0.02, d * 0.8, '#6b7a86', 0, 0, 0)
  },
  mirror: (b, w, d) => {
    const z = -d * 0.25
    b.part('box', WOOD, 0, 0.98, z, w * 0.72, 1.86, 0.06, -0.1)
    b.part('box', '#b9d6e2', 0, 0.98, z + 0.03, w * 0.6, 1.72, 0.05, -0.1)
    b.part('box', '#e2f0f5', 0.06, 1.2, z + 0.052, 0.07, 1, 0.02, -0.1, 0, 0.35)
    for (const s of [-1, 1]) b.beam([s * w * 0.3, 0.02, z + 0.3], [s * w * 0.3, 0.6, z], 0.05, WOOD_DARK)
  },
}

/** What the army's tent has of theirs (sites.ts). */
export const reliefFixture = looksOf(RELIEF)
export const isRelief = (kind: string) => kind in RELIEF || kind === 'cooler' || kind === 'crates' || kind === 'pallet'

export const SHOP_LOOKS: Record<'station' | 'guns', RoomLook> = { station: STATION_LOOK, guns: GUNS_LOOK }
