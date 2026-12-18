import { describe, expect, test } from 'vitest'

import { botMove } from '../src/cards/ddzBot'
import type { ToDdz } from '../src/cards/ddzNet'
import { predict, sameStep } from '../src/cards/ddzPredict'
import { seeded } from '../src/cards/deck'
import { hidden, Table } from '../src/cards/doudizhu'

describe('the own move shown ahead', () => {
  test('is the step the server makes, for every move of many deals', () => {
    let moves = 0
    for (let seed = 1; seed <= 40; seed++) {
      const t = new Table({ rnd: seeded(seed) })
      for (const chip of [100, 25, 5]) t.throwChip(chip)
      t.deal()
      t.drain()
      for (let n = 0; n < 200 && t.phase !== 'done' && t.phase !== 'wait'; n++) {
        const s = t.turn
        const seen = hidden(t.snap(), s)
        const m = botMove(t, s)
        const move: ToDdz = 'bid' in m ? { t: 'bid', n: m.bid } : 'pass' in m ? { t: 'pass' } : { t: 'play', ids: m.play }
        const ahead = predict(seen, s, move)
        expect(ahead).not.toBeNull()
        if ('bid' in m) t.bid(s, m.bid)
        else if ('pass' in m) t.pass(s)
        else t.play(s, m.play)
        const told = t.drain().map((e) => ({ kind: e.kind, snap: hidden(e.snap, s) }))
        ahead!.forEach((e, i) => expect(sameStep(e, told[i], s)).toBe(true))
        // 底分 stays as it was: its chips never move for a move.
        for (const e of ahead!) expect([e.snap.pot, e.snap.base]).toEqual([[100, 25, 5], 130])
        moves++
      }
    }
    expect(moves).toBeGreaterThan(500)
  })

  test('nothing for a move the rules do not allow, or out of turn', () => {
    const t = new Table({ rnd: seeded(3) })
    t.deal()
    const s = t.turn
    expect(predict(hidden(t.snap(), s), s, { t: 'pass' })).toBeNull()
    expect(predict(hidden(t.snap(), (s + 1) % 3), (s + 1) % 3, { t: 'bid', n: 3 })).toBeNull()
    expect(predict(hidden(t.snap(), s), s, { t: 'play', ids: [t.hands[s][0].id] })).toBeNull()
  })

  test('keeps the others’ hands face down', () => {
    const t = new Table({ rnd: seeded(5) })
    t.deal()
    const s = t.turn
    const ahead = predict(hidden(t.snap(), s), s, { t: 'bid', n: 0 })!
    for (let o = 0; o < 3; o++) if (o !== s) expect(ahead[0].snap.hands[o].every((c) => !c.up)).toBe(true)
  })
})
