import { describe, expect, test } from 'vitest'

import { seeded } from '../src/shared/random'
import { Table, sortHand, type Piece, type Snap, type TableEvent } from '../src/cards/gandengyan/game'
import { linkOf, newsOf, type News } from '../src/cards/gandengyan/news'
import { ENERGY_MAX, isSkillKey, type SkillKey } from '../src/cards/gandengyan/skills'
import { skillSamples, SKILL_SOUNDS } from '../src/cards/sound'
import type { Rank } from '../src/cards/deck'

let nextId = 5000

function cards(names: string): Piece[] {
  const rank: Record<string, Rank> = { J: 11, Q: 12, K: 13, A: 1, W: 14 }
  return names
    .split(' ')
    .filter(Boolean)
    .map((n, i) => {
      const id = nextId++
      if (isSkillKey(n)) return { skill: n, id }
      return { rank: (rank[n] ?? Number(n)) as Rank, suit: (['s', 'h', 'c', 'd'] as const)[i % 4], id }
    })
}

/** A table mid-deal, seat 0 to lead, every seat at full energy; and the news of each step it takes from there. */
function tableOf(hands: string[], deck = '') {
  const t = new Table({ rnd: seeded(3) })
  t.setSize(hands.length)
  t.phase = 'play'
  hands.forEach((h, s) => (t.hands[s] = sortHand(cards(h))))
  t.deck = cards(deck).reverse()
  t.turn = 0
  t.first = 0
  t.energy = t.energy.map(() => ENERGY_MAX)
  t.drain()
  let was: Snap = t.snap()
  const news = (): News[] =>
    t.drain().flatMap((e: TableEvent) => {
      const out = newsOf(was, e)
      was = e.snap
      return out
    })
  return { t, news }
}

const idOf = (t: Table, s: number, skill: SkillKey) => t.hands[s].find((c) => 'skill' in c && c.skill === skill)!.id

describe('news over the table', () => {
  test('a spell that has the next player draw: they draw, in so many words', () => {
    const { t, news } = tableOf(['overload 3 4', '5 6', '7 8'], '9 10 J Q')
    t.cast(0, idOf(t, 0, 'overload'))
    expect(news()).toEqual([{ seat: 1, text: '摸 2 张', tone: 'loss' }])
  })

  test('a card handed on: one gives, the other gets', () => {
    const { t, news } = tableOf(['shadowShift 3', '5 6', '7 8'])
    t.cast(0, idOf(t, 0, 'shadowShift'))
    expect(news()).toEqual([
      { seat: 0, text: '交出 1 张', tone: 'gain' },
      { seat: 1, text: '获得 1 张', tone: 'loss' },
    ])
  })

  test('a minion struck, by its id; a play, the energy it brought', () => {
    const { t, news } = tableOf(['arcaneBlast 3 4', 'ironGuard 5 6', '7 8'])
    t.turn = 1
    t.cast(1, idOf(t, 1, 'ironGuard'))
    news()
    const guard = t.boards[1][0].id
    t.turn = 0
    t.cast(0, idOf(t, 0, 'arcaneBlast'))
    expect(news()).toEqual([{ seat: 1, minion: guard, text: '−1', tone: 'hit' }])
    t.play(0, [t.hands[0].find((c) => 'rank' in c && c.rank === 3)!.id])
    expect(news()).toContainEqual({ seat: 0, text: '+1', tone: 'energy' })
  })

  test('the draw a trick ends with is no news', () => {
    const { t, news } = tableOf(['3 4', '5 6'], '9 10 J Q')
    t.play(0, [t.hands[0][1].id])
    t.pass(1)
    expect(news().filter((n) => n.tone === 'loss')).toEqual([])
  })
})

test('every skill sound is made, its peak 1, and short', () => {
  for (const d of SKILL_SOUNDS.map((k) => skillSamples(48000, k))) {
    let peak = 0
    for (const x of d) peak = Math.max(peak, Math.abs(x))
    expect(peak).toBeCloseTo(1, 5)
    expect(d.length / 48000).toBeLessThan(0.8)
  }
})

describe('links', () => {
  /** Every link the steps from here make. */
  function linksOf(t: Table) {
    let was: Snap = t.snap()
    return t.drain().flatMap((e: TableEvent) => {
      const l = linkOf(was, e)
      was = e.snap
      return l ? [l] : []
    })
  }

  test('a spell: from its caster to whom it reached', () => {
    const { t } = tableOf(['overload 3 4', '5 6', '7 8'], '9 10 J Q')
    t.drain()
    const id = t.hands[0].find((c) => 'skill' in c)!.id
    t.cast(0, id)
    expect(linksOf(t)).toEqual([{ from: { seat: 0 }, card: id, skill: 'overload', to: [{ seat: 1 }] }])
  })

  test('a minion acting: from the minion on the table', () => {
    const { t } = tableOf(['echoGolem 3 3 4', '5 6', '7 8'], '9 10 J Q')
    t.drain()
    const id = t.hands[0].find((c) => 'skill' in c)!.id
    t.cast(0, id)
    t.drain()
    t.play(0, t.hands[0].filter((c) => 'rank' in c && c.rank === 3).map((c) => c.id))
    expect(linksOf(t)).toContainEqual({ from: { seat: 0, minion: id }, card: id, skill: 'echoGolem', to: [{ seat: 1 }] })
  })
})
