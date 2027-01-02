// Where the chip merchant's table lies on each screen (cards/chipmerchant/layout.ts): all of it on the screen, no two
// things over one another, and whatever is touched large enough for a finger.

import { expect, test } from 'vitest'

import { type Insets, type Rect, layoutFor, reach } from '@/cards/chipmerchant/layout'

const SCREENS: [string, number, number, Insets][] = [
  ['a phone held upright', 390, 844, { top: 12, right: 0, bottom: 8, left: 0 }],
  ['one with a notch', 393, 852, { top: 59, right: 0, bottom: 34, left: 0 }],
  ['a small one', 375, 667, { top: 12, right: 0, bottom: 8, left: 0 }],
  ['a phone held sideways', 844, 390, { top: 8, right: 47, bottom: 21, left: 99 }],
  ['a small one sideways', 667, 375, { top: 8, right: 12, bottom: 8, left: 64 }],
  ['a tablet', 820, 1180, { top: 20, right: 0, bottom: 20, left: 0 }],
  ['a computer', 1440, 900, { top: 96, right: 72, bottom: 72, left: 72 }],
  ['a wide one', 2560, 1080, { top: 96, right: 72, bottom: 72, left: 72 }],
]

const isOver = (a: Rect, b: Rect) => a.x < b.x + b.w - 0.1 && b.x < a.x + a.w - 0.1 && a.y < b.y + b.h - 0.1 && b.y < a.y + a.h - 0.1

for (const [name, w, h, inset] of SCREENS)
  for (const players of [2, 3, 4])
    test(`${name} (${w} by ${h}), ${players} players`, () => {
      const l = layoutFor(w, h, inset, players)
      const things: [string, Rect][] = [
        ...l.nobles.map((r, i): [string, Rect] => [`noble ${i}`, r]),
        ...l.packs.map((r, i): [string, Rect] => [`pack ${i}`, r]),
        ...l.cards.flatMap((row, tier) => row.map((r, i): [string, Rect] => [`card ${tier} ${i}`, r])),
        ...l.bank.map((r, i): [string, Rect] => [`bank ${i}`, r]),
        ...l.seats.flatMap((s, seat) =>
          [s.plate, ...s.counts, ...s.chips, ...s.kept].map((r, i): [string, Rect] => [`seat ${seat} ${i}`, r]),
        ),
      ]
      for (const [what, r] of things) {
        expect(r.x >= inset.left - 0.1 && r.x + r.w <= w - inset.right + 0.1, `${what} across`).toBe(true)
        expect(r.y >= inset.top - 0.1 && r.y + r.h <= h - inset.bottom + 0.1, `${what} down`).toBe(true)
      }
      things.forEach(([a, p], i) => things.slice(i + 1).forEach(([b, q]) => expect(isOver(p, q), `${a} over ${b}`).toBe(false)))

      const touched = [...l.cards.flat(), ...l.packs, ...l.bank, ...l.seats[0].kept]
      for (const r of touched.map((t) => reach(t))) expect(Math.min(r.w, r.h)).toBeGreaterThanOrEqual(44)
      // (The buttons of a card held up lie on the screen too.)
      expect(l.heldActions.y + l.heldActions.h).toBeLessThanOrEqual(h)
      expect(l.held.y).toBeGreaterThanOrEqual(0)
    })
