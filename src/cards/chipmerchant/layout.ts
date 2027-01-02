// Where everything lies on the chip merchant's screen (CSS px), worked out in one place for both the page, which
// takes the touches and writes the words, and the 3D table, which lays the cards and chips there. Measured in a unit
// that makes the whole as large as the screen allows: on a phone held upright all in one column, held sideways (and
// on a computer) the same parts side by side. Nothing scrolls.

import { CARD_H, CARD_W } from '../art'
import { KEPT_MAX, ROW } from './game'
import { TIERS } from './deck'

export type Rect = { x: number; y: number; w: number; h: number }
export type Insets = { top: number; right: number; bottom: number; left: number }

export type SeatLayout = {
  plate: Rect
  /** Cards bought, counted by colour; chips held (their number under each), the five colours then gold. */
  counts: Rect[]
  chips: Rect[]
  kept: Rect[]
  nobles: Rect[]
}

export type Layout = {
  unit: number
  isWide: boolean
  nobles: Rect[]
  /** By tier, the lowest first. */
  packs: Rect[]
  cards: Rect[][]
  bank: Rect[]
  /** The player's own, then the others in turn. */
  seats: SeatLayout[]
  /** Where the player's buttons go. */
  actions: Rect
  /** Where a card looked at is held up, and where its buttons go under it. */
  held: Rect
  heldActions: Rect
  /** The middle of the cards for sale: what has happened is said here. */
  middle: { x: number; y: number }
  /** What the table's baize must take in. */
  all: Rect
}

const TALL = CARD_H / CARD_W
/** The buttons' height: one that a finger finds, and the kit has. */
const BUTTON = 48

/** What a seat holds: for each colour the cards over the chips, `w` wide each, all six side by side or in rows of `across`. */
function ownings(x: number, y: number, w: number, card: number, chip: number, gap: number, text: number, across = 6) {
  const column = (i: number) => x + ((i % across) + 0.5) * w
  const h = card * TALL
  const row = (i: number) => y + Math.floor(i / across) * (h + gap + chip + text + 2 * gap)
  return {
    counts: Array.from({ length: 5 }, (_, i) => ({ x: column(i) - card / 2, y: row(i), w: card, h })),
    chips: Array.from({ length: 6 }, (_, i) => ({ x: column(i) - chip / 2, y: row(i) + h + gap, w: chip, h: chip })),
    /** The nobles over the gold: the one column with no cards to count, a little over one another. */
    noblesAt: (n: number) => Array.from({ length: n }, (_, i) => ({ x: column(5) - card / 2 + i * card * 0.22, y: row(5) + i * card * 0.1, w: card, h })),
    bottom: y + h + gap + chip + text,
  }
}

export function layoutFor(w: number, h: number, inset: Insets, players: number, nobles = players + 1): Layout {
  const isWide = w > h
  const others = players - 1
  const most = 3
  const left = inset.left
  const across = w - inset.left - inset.right
  const down = h - inset.top - inset.bottom

  if (!isWide) {
    const u = Math.min(across / 390, (down - BUTTON) / 692)
    const x0 = left + (across - 374 * u) / 2
    const parts = [69 * u, 113 * u, 401 * u, BUTTON + 82 * u]
    const space = Math.max(4, (down - parts.reduce((a, b) => a + b, 0)) / 3)
    const ys = parts.map((_, i) => inset.top + parts.slice(0, i).reduce((a, b) => a + b, 0) + i * space)
    const seatX = (i: number) => left + across / 2 + (i - (others - 1) / 2) * 127 * u - 60 * u
    const cardW = 77 * u
    const { packs, cards } = sale(x0, ys[2], cardW, 46 * u, 5 * u)
    const meY = ys[3] + BUTTON + 6 * u
    const mine = ownings(x0, meY, 34 * u, 23 * u, 26 * u, 3 * u, 14 * u)
    const keptX = x0 + 374 * u - (KEPT_MAX * 50 + (KEPT_MAX - 1) * 4) * u
    return done(
      {
        unit: u,
        isWide,
        nobles: Array.from({ length: nobles }, (_, i) => ({ x: left + across / 2 + (i - nobles / 2) * 49.5 * u + 1.75 * u, y: ys[0], w: 46 * u, h: 46 * u * TALL })),
        packs,
        cards,
        bank: bankAt(x0, ys[2] + 3 * cardW * TALL + 2 * 5 * u + 6 * u, 374 * u, 62 * u),
        seats: [
          { plate: { x: x0, y: ys[3] + (BUTTON - 38 * u) / 2, w: 374 * u, h: 38 * u }, counts: mine.counts, chips: mine.chips, kept: kept(keptX, meY, 50 * u, 4 * u), nobles: mine.noblesAt(most) },
          ...Array.from({ length: others }, (_, i) => other(seatX(i), ys[1], 120 * u, u)),
        ],
        actions: { x: x0 + 374 * u, y: ys[3], w: 0, h: BUTTON },
      },
      150 * u,
    )
  }

  const u = Math.min(across / 704, down / 361)
  const x0 = left + (across - 704 * u) / 2
  const y0 = inset.top + (down - 361 * u) / 2
  // What is left of the width, shared between the four parts.
  const cardsX = x0 + (118 + 49 + 21) * u
  const cardW = 69.5 * u
  const saleH = (3 * 69.5 * TALL + 2 * 5) * u
  const { packs, cards } = sale(cardsX, y0, cardW, 46 * u, 5 * u)
  const meX = x0 + 704 * u - 150 * u
  const mine = ownings(meX, y0 + 48 * u, 50 * u, 27 * u, 31 * u, 3 * u, 14 * u, 3)
  const seatH = 113 * u
  const step = others > 1 ? (361 * u - seatH) / (most - 1) : 0
  const firstY = y0 + (361 * u - seatH - step * (others - 1)) / 2
  const nobleH = 49 * u * TALL
  const nobleStep = (361 * u - nobleH) / 4
  const nobleY = y0 + (361 * u - nobleH - nobleStep * (nobles - 1)) / 2
  const keptY = y0 + 361 * u - BUTTON - 12 * u - 47 * u * TALL
  return done(
    {
      unit: u,
      isWide,
      nobles: Array.from({ length: nobles }, (_, i) => ({ x: x0 + 128 * u, y: nobleY + i * nobleStep, w: 49 * u, h: nobleH })),
      packs,
      cards,
      bank: bankAt(cardsX, y0 + saleH + 5 * u, 46 * u + 4 * cardW + 4 * 5 * u, 361 * u - saleH - 5 * u),
      seats: [
        { plate: { x: meX, y: y0, w: 150 * u, h: 36 * u }, counts: mine.counts, chips: mine.chips, kept: kept(meX, keptY, 47 * u, 4.5 * u), nobles: mine.noblesAt(most) },
        ...Array.from({ length: others }, (_, i) => other(x0, firstY + i * step, 118 * u, u)),
      ],
      actions: { x: meX + 150 * u, y: y0 + 361 * u - BUTTON, w: 0, h: BUTTON },
    },
    118 * u,
  )
}

/** The three packs and their cards for sale, the dearest tier at the top. */
function sale(x: number, y: number, card: number, pack: number, gap: number) {
  const h = card * TALL
  const row = (tier: number) => y + (TIERS - 1 - tier) * (h + gap)
  return {
    packs: Array.from({ length: TIERS }, (_, tier) => ({ x, y: row(tier) + (h - pack * TALL) / 2, w: pack, h: pack * TALL })),
    cards: Array.from({ length: TIERS }, (_, tier) => Array.from({ length: ROW }, (_, i) => ({ x: x + pack + gap + i * (card + gap), y: row(tier), w: card, h }))),
  }
}

const bankAt = (x: number, y: number, w: number, h: number): Rect[] => Array.from({ length: 6 }, (_, i) => ({ x: x + (i * w) / 6, y, w: w / 6, h }))

const kept = (x: number, y: number, w: number, gap: number): Rect[] => Array.from({ length: KEPT_MAX }, (_, i) => ({ x: x + i * (w + gap), y, w, h: w * TALL }))

/** Another player: the plate, what they hold right under it, and at the foot the cards they keep and their nobles. */
function other(x: number, y: number, w: number, u: number): SeatLayout {
  const { counts, chips, bottom } = ownings(x, y + 30 * u, w / 6, 17 * u, 18 * u, 3 * u, 12 * u)
  const size = 15.5 * u
  const at = bottom + 4 * u
  return {
    plate: { x, y, w, h: 26 * u },
    counts,
    chips,
    kept: Array.from({ length: KEPT_MAX }, (_, i) => ({ x: x + 1.5 * u + i * (size + 3 * u), y: at, w: size, h: size * TALL })),
    nobles: Array.from({ length: 3 }, (_, i) => ({ x: x + w - 1.5 * u - size - i * (size + 2 * u), y: at, w: size, h: size * TALL })),
  }
}

/** The rest, which follows from where the cards for sale lie. */
function done(l: Omit<Layout, 'held' | 'heldActions' | 'middle' | 'all'>, heldW: number): Layout {
  const top = l.cards[TIERS - 1][0]
  const foot = l.cards[0][ROW - 1]
  const x = (l.packs[0].x + foot.x + foot.w) / 2
  const y = (top.y + foot.y + foot.h) / 2
  const h = heldW * TALL
  const under = 12
  const heldY = y - (h + under + BUTTON) / 2
  const rects = [...l.nobles, ...l.packs, ...l.cards.flat(), ...l.bank, ...l.seats.flatMap((s) => [s.plate, ...s.counts, ...s.chips, ...s.kept]), { ...l.actions, x: l.actions.x - 1, w: 1 }]
  const x0 = Math.min(...rects.map((r) => r.x))
  const y0 = Math.min(...rects.map((r) => r.y))
  return {
    ...l,
    middle: { x, y },
    held: { x: x - heldW / 2, y: heldY, w: heldW, h },
    heldActions: { x, y: heldY + h + under, w: 0, h: BUTTON },
    all: { x: x0, y: y0, w: Math.max(...rects.map((r) => r.x + r.w)) - x0, h: Math.max(...rects.map((r) => r.y + r.h)) - y0 },
  }
}

/** A touch's rectangle round something drawn smaller than a finger: `r`, at least `least` each way. */
export function reach(r: Rect, least = 44): Rect {
  const w = Math.max(r.w, least)
  const h = Math.max(r.h, least)
  return { x: r.x - (w - r.w) / 2, y: r.y - (h - r.h) / 2, w, h }
}
