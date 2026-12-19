// Dou dizhu's robots at their levels, playing deals out against each other (test/doudizhuAi.test.ts).
import { playAt } from '../src/cards/doudizhu/ai'
import type { Level } from '../src/shared/levels'
import { playBot } from '../src/cards/doudizhu/bot'
import { seeded } from '../src/shared/random'
import { Table } from '../src/cards/doudizhu/game'

/**
 * Deals played out, `a` in one side's seats and `b` in the other's, each deal both ways round (`a` the landlord, then
 * `b`), the bidding by the plain robot so the two get the same hands: the games each side won, as the landlord and as
 * the farmers. Seeded: the same code always finds the same.
 */
export function match(a: Level, b: Level, deals: number, seed = 500) {
  const won = { a: { landlord: 0, farmers: 0 }, b: { landlord: 0, farmers: 0 } }
  for (let d = 0; d < deals; d++) {
    const base = new Table({ rnd: seeded(seed + d) })
    base.deal()
    while (base.phase === 'bid') playBot(base, base.turn)
    for (const aLandlord of [true, false]) {
      const t = new Table({ rnd: seeded(d) }, base.state())
      const rnd = seeded(d * 7 + (aLandlord ? 1 : 2))
      for (let moves = 0; t.phase === 'play'; moves++) {
        const s = t.turn
        if (!playAt(t, s, (s === t.landlord) === aLandlord ? a : b, rnd) || moves > 400) throw new Error(`deal ${d}: no move`)
      }
      const landlordWon = t.result!.landlordWins
      if (aLandlord) landlordWon ? won.a.landlord++ : won.b.farmers++
      else landlordWon ? won.b.landlord++ : won.a.farmers++
    }
  }
  return { games: deals * 2, a: won.a.landlord + won.a.farmers, b: won.b.landlord + won.b.farmers, won }
}
