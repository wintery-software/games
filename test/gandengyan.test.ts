import { describe, expect, test } from 'vitest'
import { readFileSync } from 'node:fs'

import { botMove, largestPlay, options, playBot, playsOf } from '../src/cards/gandengyan/bot'
import { type Card, type Rank } from '../src/cards/deck'
import { seeded } from '../src/shared/random'
import { BASE, DECK_SIZE, HAND, Table, turnsLeft, beats, hidden, hiddenEvent, inOrder, isFrozen, isSkill, newDeck, readAs, readings, sortHand, value, type Combo, type Piece, type Rule } from '../src/cards/gandengyan/game'
import { ENERGY_MAX, SKILLS, SKILL_KEYS, isSkillKey, type SkillKey } from '../src/cards/gandengyan/skills'
import { measure } from '../src/cards/gandengyan/balance'
import { ANSWERS, isRule } from '../src/cards/gandengyan/ability'
import { DESIGNS, WEIGHTS, designText, worth } from '../src/cards/gandengyan/design'

let nextId = 1000

/** Cards by their names: 3–10, J, Q, K, A, 2, a joker as W; and skill cards by their keys. */
function cards(names: string): Piece[] {
  const rank: Record<string, Rank> = { J: 11, Q: 12, K: 13, A: 1, W: 14 }
  return names
    .split(' ')
    .filter(Boolean)
    .map((n, i) => {
      const id = nextId++
      if (isSkillKey(n)) return { skill: n, id }
      const r = (rank[n] ?? Number(n)) as Rank
      return { rank: r, suit: (['s', 'h', 'c', 'd'] as const)[i % 4], id }
    })
}

const poker = (names: string) => cards(names) as Card[]
const read = (names: string, against?: Combo | null, rule?: Rule) => readAs(poker(names), against, rule)

/**
 * A table of `hands.length` seats mid-deal, each seat's hand given, seat 0 to move and lead; `deck`: the cards
 * to draw, the first drawn first. Every seat has all the energy it may hold, unless `energy` says how much.
 */
function tableOf(hands: string[], deck = '', energy = ENERGY_MAX) {
  const t = new Table({ rnd: seeded(7) })
  t.setSize(hands.length)
  t.phase = 'play'
  hands.forEach((h, s) => (t.hands[s] = sortHand(cards(h))))
  t.deck = cards(deck).reverse()
  t.turn = 0
  t.first = 0
  t.energy = t.energy.map(() => energy)
  t.drain()
  return t
}

/** The ids of seat s's cards with these names, each card once. */
function ids(t: Table, s: number, names: string) {
  const left = [...t.hands[s]]
  return names
    .split(' ')
    .filter(Boolean)
    .map((n) => {
      const want = cards(n)[0]
      const i = left.findIndex((c) => (isSkill(want) ? isSkill(c) && c.skill === want.skill : !isSkill(c) && c.rank === want.rank))
      if (i < 0) throw new Error(`seat ${s} has no ${n}`)
      return left.splice(i, 1)[0].id
    })
}

const play = (t: Table, s: number, names: string) => t.play(s, ids(t, s, names))
const cast = (t: Table, s: number, skill: SkillKey) => t.cast(s, ids(t, s, skill)[0])
const names = (hand: Piece[]) =>
  hand
    .map((c) => (isSkill(c) ? c.skill : c.rank === 1 ? 'A' : c.rank >= 14 ? 'W' : c.rank === 11 ? 'J' : c.rank === 12 ? 'Q' : c.rank === 13 ? 'K' : String(c.rank)))
    .join(' ')
const kinds = (t: Table) => t.drain().map((e) => e.kind)

describe('the plays', () => {
  test('the order: 3 lowest, then up to K, A and 2; a joker is wild', () => {
    expect(poker('3 K A 2 W').map(value)).toEqual([3, 13, 14, 15, 16])
  })

  test('every kind is read', () => {
    const cases: [string, Partial<Combo>][] = [
      ['5', { kind: 'single', top: 5 }],
      ['9 9', { kind: 'pair', top: 9 }],
      ['3 4 5', { kind: 'straight', top: 5, len: 3 }],
      ['10 J Q K A', { kind: 'straight', top: 14, len: 5 }],
      ['5 5 6 6', { kind: 'pairs', top: 6, len: 2 }],
      ['Q Q Q', { kind: 'bomb', top: 12, size: 3 }],
      ['7 7 7 7 7', { kind: 'bomb', top: 7, size: 5 }],
    ]
    for (const [n, want] of cases) expect(read(n), n).toMatchObject(want)
  })

  test('what is no play', () => {
    for (const n of ['W', 'W W', '5 7', '3 4', 'K A 2', '5 5 6', 'A A 2 2', '5 5 5 6']) expect(read(n), n).toBeNull()
  })

  test('a joker stands for any card', () => {
    expect(read('5 W')).toMatchObject({ kind: 'pair', top: 5 })
    expect(read('5 5 W')).toMatchObject({ kind: 'bomb', top: 5, size: 3 })
    expect(read('5 6 W')).toMatchObject({ kind: 'straight', top: 7 })
    expect(read('5 7 W')).toMatchObject({ kind: 'straight', top: 7 })
    expect(read('K A W')).toMatchObject({ kind: 'straight', top: 14 })
    // Two 5s and two jokers: four 5s when leading; pairs in a row when that is what they answer.
    expect(readings(poker('5 5 W W')).map((c) => `${c.kind}${c.top}`)).toEqual(['bomb5', 'pairs6', 'pairs5'])
    expect(read('5 5 W W', { kind: 'pairs', top: 5, len: 2, size: 4 })).toMatchObject({ kind: 'pairs', top: 6 })
  })

  test('a play is beaten by the next one up only, by a 2, or by a bomb', () => {
    const single = (top: number): Combo => ({ kind: 'single', top, len: 1, size: 1 })
    expect(beats(single(6), single(5))).toBe(true)
    expect(beats(single(7), single(5))).toBe(false)
    expect(beats(single(15), single(5))).toBe(true)
    expect(beats(single(15), single(14))).toBe(true)
    expect(read('2 2', read('8 8'))).toMatchObject({ kind: 'pair', top: 15 })
    expect(read('9 9', read('8 8'))).toMatchObject({ kind: 'pair' })
    expect(read('10 10', read('8 8'))).toBeNull()
    expect(read('4 5 6', read('3 4 5'))).toMatchObject({ kind: 'straight', top: 6 })
    expect(read('5 6 7', read('3 4 5'))).toBeNull()
    expect(read('4 5 6 7', read('3 4 5'))).toBeNull()
    // Bombs: over anything; more cards over fewer, then the higher.
    expect(read('3 3 3', read('2 2'))).toMatchObject({ kind: 'bomb' })
    expect(read('4 4 4', read('3 3 3'))).toMatchObject({ kind: 'bomb' })
    expect(read('3 3 3', read('4 4 4'))).toBeNull()
    expect(read('3 3 3 3', read('A A A'))).toMatchObject({ kind: 'bomb', size: 4 })
    expect(read('2', read('3 3 3'))).toBeNull()
  })

  test('零日漏洞: any higher play of the kind', () => {
    expect(read('9', read('5'), { isLoose: true })).toMatchObject({ kind: 'single', top: 9 })
    expect(read('5', read('9'), { isLoose: true })).toBeNull()
    expect(read('7 8 9', read('3 4 5'), { isLoose: true })).toMatchObject({ kind: 'straight', top: 9 })
  })

  test('a play lies highest first, each joker where its card would be', () => {
    const c = poker('5 6 W')
    expect(names(inOrder(c, readAs(c)!))).toBe('W 6 5')
    const p = poker('5 5 W W')
    expect(names(inOrder(p, readings(p)[1]))).toBe('W W 5 5')
    expect(names(inOrder(p, readings(p)[0]))).toBe('5 5 W W')
  })
})

describe('the deck', () => {
  test('two decks, four jokers and every skill card, each id once', () => {
    const deck = newDeck(seeded(3))
    expect(deck).toHaveLength(DECK_SIZE)
    expect(new Set(deck.map((c) => c.id)).size).toBe(DECK_SIZE)
    expect(deck.filter((c) => !isSkill(c) && c.rank >= 14)).toHaveLength(4)
    for (const k of SKILL_KEYS) expect(deck.filter((c) => isSkill(c) && c.skill === k), k).toHaveLength(SKILLS[k].copies)
  })

  test('five each, and a sixth to whoever leads', () => {
    for (const size of [2, 3, 4]) {
      const t = new Table({ rnd: seeded(size) })
      t.setSize(size)
      expect(t.deal()).toBe(true)
      const lens = t.hands.map((h) => h.length)
      expect(lens.filter((n) => n === HAND + 1)).toHaveLength(1)
      expect(lens.filter((n) => n === HAND)).toHaveLength(size - 1)
      expect(lens[t.turn]).toBe(HAND + 1)
      expect(t.deck).toHaveLength(DECK_SIZE - size * HAND - 1)
    }
  })
})

describe('the classic game', () => {
  test('two decks and four jokers, no skill card', () => {
    const deck = newDeck(seeded(3), true)
    expect(deck).toHaveLength(108)
    expect(deck.some(isSkill)).toBe(false)
    expect(new Set(deck.map((c) => c.id)).size).toBe(108)
  })

  test('dealt and played out by the robots with no skill card, no energy, kept so in its state', () => {
    for (const size of [2, 3, 4]) {
      const t = new Table({ rnd: seeded(40 + size), isClassic: true })
      t.setSize(size)
      for (let deal = 0; deal < 3; deal++) {
        expect(t.deal()).toBe(true)
        expect(t.deck).toHaveLength(108 - size * HAND - 1)
        expect(t.skills).toBeUndefined()
        for (let guard = 0; t.live && guard < 5000; guard++) {
          expect(t.hands.flat().some(isSkill)).toBe(false)
          expect(playBot(t, t.turn)).toBe(true)
        }
        expect(t.phase).toBe('done')
        expect(t.energy.every((e) => e === 0)).toBe(true)
        expect(t.boards.flat()).toHaveLength(0)
        expect(t.recent).toHaveLength(0)
      }
      const again = new Table({ rnd: seeded(1) }, JSON.parse(JSON.stringify(t.state())))
      expect(again.isClassic).toBe(true)
      again.deal()
      expect(again.deck.length + again.hands.flat().length).toBe(108)
    }
  })
})

describe('a trick', () => {
  test('round the table; once the others pass, the cards are swept and the winner leads; who did not play draws in their next 摸牌阶段', () => {
    const t = tableOf(['5 9 K', '6 J Q', '3 4'], '7 8 10')
    expect(play(t, 0, '5')).toBe(true)
    expect(t.canPass(1)).toBe(true)
    expect(play(t, 1, 'J')).toBe(false)
    expect(play(t, 1, '6')).toBe(true)
    expect(t.pass(2)).toBe(true)
    expect(t.pass(0)).toBe(true)
    // Round to seat 1, who played last: swept, and theirs to lead. Nobody draws at a trick's end.
    const steps = t.drain()
    expect(steps.map((e) => e.kind)).toEqual(['play', 'turn', 'play', 'turn', 'pass', 'turn', 'pass', 'sweep', 'turn'])
    // The last step tells whose move it is: every one before it was taken with the turn still where it was.
    expect(steps.at(-1)!.snap.turn).toBe(1)
    expect(t.turn).toBe(1)
    expect(t.lead).toBe(-1)
    expect(t.pile).toHaveLength(2)
    expect(names(t.hands[1])).toBe('Q J')
    expect(t.canPass(1)).toBe(false)
    // Seats 2 and 0 passed: each draws one in its next 摸牌阶段, before its move.
    expect(play(t, 1, 'J')).toBe(true)
    expect(t.drain().map((e) => e.kind)).toEqual(['play', 'draw', 'turn'])
    expect(names(t.hands[2])).toBe('7 4 3')
    expect(t.pass(2)).toBe(true)
    expect(names(t.hands[0])).toBe('K 9 8')
    // Seat 1 played: nothing for it in its 摸牌阶段.
    expect(t.pass(0)).toBe(true)
    expect(names(t.hands[1])).toBe('Q')
  })

  test('the first out of cards wins; the others pay for each card left, twice over having played none', () => {
    const t = tableOf(['5', '6 6 9', '3 4'])
    t.chips = [1000, 1000, 15, null]
    t.plays = [2, 1, 0, 0]
    expect(play(t, 0, '5')).toBe(true)
    expect(t.phase).toBe('done')
    expect(t.result).toMatchObject({ winner: 0, left: [0, 3, 2, 0], isShutOut: [false, false, true, false] })
    // Seat 1: three cards; seat 2: two cards twice over, but only the 15 chips it has.
    expect(t.result!.deltas).toEqual([3 * BASE + 15, -3 * BASE, -15, 0])
    expect(t.chips).toEqual([1000 + 3 * BASE + 15, 1000 - 3 * BASE, 0, null])
    expect(t.first).toBe(0)
  })

  test('a bomb doubles the stake', () => {
    const t = tableOf(['5 5 5 9', '6 6', '3 4'])
    expect(play(t, 0, '5 5 5')).toBe(true)
    expect(t.times).toBe(2)
    expect(t.stake).toBe(BASE * 2)
  })

  test('nothing to lead with: a card drawn, and the lead handed on', () => {
    const t = tableOf(['W', '6 6', '3 4'], '9')
    expect(t.canPass(0)).toBe(true)
    expect(t.pass(0)).toBe(true)
    expect(names(t.hands[0])).toBe('W 9')
    expect(t.turn).toBe(1)
    expect(t.lead).toBe(-1)
  })

  test('the discards are shuffled to draw from once the deck is out, each card with a new id', () => {
    const t = tableOf(['5 9', '6 J Q', '3 4'], '')
    play(t, 0, '5')
    play(t, 1, '6')
    const played = [...t.pile, ...t.played.flatMap((p) => (p && p !== 'pass' ? p.cards : []))].map((c) => c.id)
    t.pass(2)
    t.pass(0)
    play(t, 1, 'J')
    expect(kinds(t)).toContain('shuffle')
    // The trick's 5 and 6 went to the discards as it was swept; seat 2, owed a card for its pass, drew one of
    // them back shuffled, with an id nobody saw.
    expect(t.hands.slice(0, 3).map((h) => h.length)).toEqual([1, 1, 3])
    for (const h of t.hands) for (const c of h) expect(played).not.toContain(c.id)
  })
})

describe('the skill cards', () => {
  test('each costs energy, one for each play made and each card drawn; as many a turn as the energy goes', () => {
    const t = tableOf(['5 5 9 overload oddCurse frostNova', '6 6 7 8', '3 4 K'], '10 J Q K', 1)
    expect(t.canCast(0, ids(t, 0, 'overload')[0])).toBe(false)
    expect(cast(t, 0, 'oddCurse')).toBe(true)
    expect(t.energy[0]).toBe(0)
    expect(t.hasCast).toBe(true)
    expect(t.canCast(0, ids(t, 0, 'frostNova')[0])).toBe(false)
    expect(t.canCast(1, t.hands[1][0].id)).toBe(false)
    expect(play(t, 0, '5 5')).toBe(true)
    // (One for the play, however many cards.)
    expect(t.energy[0]).toBe(1)
    expect(t.hasCast).toBe(false)
    expect(play(t, 1, '6 6')).toBe(true)
    expect(t.energy[1]).toBe(2)
    // Made to draw: one for each card drawn.
    t.turn = 0
    t.energy[0] = 2
    expect(cast(t, 0, 'overload')).toBe(true)
    expect(t.energy[1]).toBe(4)
  })

  test('energy is kept up to ENERGY_MAX, and starts again at none each deal', () => {
    const t = tableOf(['3 4 5 6 7 8 9 10 J Q K 9', '6', '3'], '', ENERGY_MAX)
    expect(play(t, 0, '3 4 5 6 7 8 9 10 J Q K')).toBe(true)
    expect(t.energy[0]).toBe(ENERGY_MAX)
    const fresh = new Table({ rnd: seeded(3) })
    fresh.deal()
    expect(fresh.energy).toEqual([0, 0, 0, 0])
  })

  test('the dear ones: 死刑宣告, 献祭, 移形换位, 深渊领主', () => {
    const t = tableOf(['5 6 9 K doomsday sacrifice soulSwap abyssLord', '6 7', '3'], '8 9 10 J Q K A')
    t.boards[1] = [
      { id: 900, skill: 'ironGuard', hp: 3 },
      { id: 901, skill: 'wraith', hp: 1 },
    ]
    expect(cast(t, 0, 'doomsday')).toBe(true)
    expect(t.boards[1]).toHaveLength(0)
    // The wraith's 遗言: every player drew one.
    expect(t.hands[0]).toHaveLength(8)
    // (Its cost, less the card drawn.)
    expect(t.energy[0]).toBe(ENERGY_MAX - 5 + 1)
    t.energy[0] = 3
    expect(t.canCast(0, ids(t, 0, 'sacrifice')[0])).toBe(false)
    t.energy[0] = ENERGY_MAX
    expect(cast(t, 0, 'sacrifice')).toBe(true)
    expect(t.hands[0].filter((c) => !isSkill(c)).map((c) => (c as { rank: number }).rank)).not.toContain(5)
    expect(t.energy[0]).toBe(ENERGY_MAX - 4)
    t.energy[0] = ENERGY_MAX
    expect(cast(t, 0, 'abyssLord')).toBe(true)
    t.energy[0] = ENERGY_MAX
    const mine = t.hands[0].length - 1
    const theirs = t.hands[1].length
    expect(cast(t, 0, 'soulSwap')).toBe(true)
    expect([t.hands[0].length, t.hands[1].length]).toEqual([theirs, mine])
  })

  test('the last playing card played wins; skill cards left in hand do not count', () => {
    const t = tableOf(['5 overload', '6 7 8', '3 9'], '7 8')
    t.chips = [1000, 1000, 1000, null]
    expect(play(t, 0, '5')).toBe(true)
    expect(t.result?.winner).toBe(0)
    expect(t.result?.deltas.slice(0, 3)).toEqual([10 * BASE, -6 * BASE, -4 * BASE])
  })

  test('throwing away the last playing cards wins too', () => {
    const t = tableOf(['5 6 sacrifice', '6 7 8', '3 9'], '7 8')
    expect(cast(t, 0, 'sacrifice')).toBe(true)
    expect(t.result?.winner).toBe(0)
  })

  test('a hand is frozen over while a turn of its player is to be missed for a card of ice, and for no other', () => {
    const frozen = (t: Table) => Array.from({ length: t.size }, (_, s) => isFrozen(t.snap(), s))
    const n = tableOf(['5 9 frostNova', '6 8', '3 4'], '4 4 4')
    expect(frozen(n)).toEqual([false, false, false])
    cast(n, 0, 'frostNova')
    expect(frozen(n)).toEqual([false, true, false])
    // (As another player sees it, and kept and taken up again.)
    expect(isFrozen(hidden(n.snap(), 2), 1)).toBe(true)
    expect(frozen(new Table({}, n.state()))).toEqual([false, true, false])
    play(n, 0, '5')
    expect(frozen(n)).toEqual([false, false, false])

    // Two at the table: the other misses a turn for a card turned back, with no ice; then for both, till the one of ice is gone by.
    const two = tableOf(['5 9 rewind', '6'], '4 4')
    cast(two, 0, 'rewind')
    expect(two.skips[1]).toBe(1)
    expect(frozen(two)).toEqual([false, false])
    const both = tableOf(['5 9 10 rewind', '6 frostNova'], '4 4')
    cast(both, 0, 'rewind')
    both.skips[1]++
    both.skippedBy[1].push('frostNova')
    expect(frozen(both)).toEqual([false, true])
    play(both, 0, '5')
    expect(both.skippedBy[1]).toEqual(['frostNova'])
    expect(frozen(both)).toEqual([false, true])
  })

  test('转发 hands a card on; 急速冷冻 and 时光倒流 (two players) miss a turn; 时光倒流 turns the table', () => {
    const t = tableOf(['5 shadowShift', '6', '3'])
    cast(t, 0, 'shadowShift')
    expect(t.hands[0]).toHaveLength(0)
    expect(t.result?.winner).toBe(0)

    const n = tableOf(['5 9 frostNova', '6', '3'], '4 4 4')
    cast(n, 0, 'frostNova')
    play(n, 0, '5')
    expect(n.turn).toBe(2)
    expect(n.played[1]).toBe('pass')

    // Only the 出牌阶段 is skipped: what comes before the 摸牌阶段 is done as in any turn.
    const m = tableOf(['5 9 frostNova', '6', '3'], '4 4 4')
    m.boards[1].push({ id: 999, skill: 'abyssLord', hp: 4 })
    cast(m, 0, 'frostNova')
    play(m, 0, '5')
    expect(m.turn).toBe(2)
    expect(m.hands[0]).toHaveLength(2)
    expect(m.hands[2]).toHaveLength(2)

    const two = tableOf(['5 9 rewind', '6'], '4 4')
    cast(two, 0, 'rewind')
    play(two, 0, '5')
    // The other misses their turn: the trick is seat 0's.
    expect(two.turn).toBe(0)
    expect(two.lead).toBe(-1)

    const r = tableOf(['5 9 rewind', '6', '3'])
    cast(r, 0, 'rewind')
    expect(r.dir).toBe(-1)
    play(r, 0, '5')
    expect(r.turn).toBe(2)
    expect(r.snap().inForce).toEqual(['rewind'])
    // Till the trick is swept: then the usual way round again, and told.
    r.drain()
    r.pass(2)
    r.pass(1)
    expect(r.dir).toBe(1)
    expect(r.snap().inForce).toEqual([])
    expect(r.drain().some((e) => e.kind === 'expire' && e.note?.skill === 'rewind')).toBe(true)
  })

  test('零日漏洞 lasts the turn', () => {
    const t = tableOf(['5 8', '9 K lawBreak', '3 3'])
    play(t, 0, '5')
    expect(play(t, 1, '9')).toBe(false)
    cast(t, 1, 'lawBreak')
    expect(play(t, 1, '9')).toBe(true)
    expect(t.rule.isLoose).toBeFalsy()
    expect(t.snap().inForce).toEqual([])
  })

  test('混沌漩涡 hands every hand to the next player', () => {
    const t = tableOf(['5 chaosVortex', '6 6', '3 4 4'])
    cast(t, 0, 'chaosVortex')
    expect(t.hands.slice(0, 3).map(names)).toEqual(['4 4 3', '5', '6 6'])
  })

  test('a minion stays; the trick\'s winner strikes one of each other player\'s, and a bomb strikes them all', () => {
    const t = tableOf(['5 9 ironGuard stalker', '6 8 J', '3 3 3 4'], '10 10 10 10 10 10')
    cast(t, 0, 'ironGuard')
    expect(t.boards[0]).toMatchObject([{ skill: 'ironGuard', hp: 3 }])
    play(t, 0, '5')
    play(t, 1, '6')
    t.pass(2)
    t.pass(0)
    // Seat 1 won the trick: the ironGuard is struck.
    expect(t.boards[0]).toMatchObject([{ skill: 'ironGuard', hp: 2 }])
    t.pass(1) || play(t, 1, '8')
    expect(play(t, 2, '3 3 3')).toBe(true)
    expect(t.boards[0]).toMatchObject([{ skill: 'ironGuard', hp: 1 }])
  })

  test('at most three minions, two secrets, no two secrets the same', () => {
    const t = tableOf(['5 ironGuard wraith shadowWalker selfDestructMech oddCurse oddCurse mirror absoluteDefense', '6', '3'])
    t.boards[0] = [
      { id: 1, skill: 'ironGuard', hp: 3 },
      { id: 2, skill: 'ironGuard', hp: 3 },
      { id: 3, skill: 'ironGuard', hp: 3 },
    ]
    expect(t.canCast(0, ids(t, 0, 'wraith')[0])).toBe(false)
    expect(cast(t, 0, 'oddCurse')).toBe(true)
    expect(t.canCast(0, ids(t, 0, 'oddCurse')[0])).toBe(false)
    expect(cast(t, 0, 'mirror')).toBe(true)
    expect(t.canCast(0, ids(t, 0, 'absoluteDefense')[0])).toBe(false)
  })

  test('清道夫 throws away its player\'s lowest card after each of its turns; 深渊领主 has the others draw before each of its own', () => {
    const t = tableOf(['5 9 K', '6 7 8 9', '3 4'], '10 J Q K A 2')
    t.boards[1] = [{ id: 900, skill: 'scavenger', hp: 3 }]
    t.boards[0] = [{ id: 901, skill: 'abyssLord', hp: 4 }]
    play(t, 0, '5')
    // Seat 1 plays its 6; after its turn, its 清道夫 throws away its 7.
    play(t, 1, '6')
    expect(names(t.hands[1])).toBe('9 8')
    t.pass(2)
    // Seat 0's turn begins: its 深渊领主 has seats 1 and 2 draw one each.
    expect([t.hands[1].length, t.hands[2].length]).toEqual([3, 3])
    t.pass(0)
    // Seat 1 won the trick and leads; after that turn its 清道夫 throws away its lowest again.
    play(t, 1, '9')
    expect(t.cardsLeft(1)).toBe(1)
  })

  test('遗言', () => {

    // 怨灵 goes: everyone draws. 自爆卡车 goes: every minion is struck. 诅咒傀儡 goes: a card to the next player.
    const d = tableOf(['5 9 arcaneBlast', '6 7', '3 4'], '10 J Q K')
    d.boards[1] = [
      { id: 1, skill: 'wraith', hp: 1 },
      { id: 2, skill: 'selfDestructMech', hp: 1 },
    ]
    d.boards[2] = [{ id: 3, skill: 'cursedPuppet', hp: 1 }]
    d.boards[0] = [{ id: 4, skill: 'ironGuard', hp: 3 }]
    cast(d, 0, 'arcaneBlast')
    expect(d.boards.map((b) => b.length)).toEqual([1, 0, 0, 0])
    // The selfDestructMech struck the ironGuard too.
    expect(d.boards[0][0].hp).toBe(2)
    // The wraith: seats 1, 2 and 0 drew one each; the cursedPuppet's player (seat 2) then handed one of its three to seat 0.
    expect(d.hands.slice(0, 3).map((h) => h.length)).toEqual([4, 3, 2])
    expect(d.pile.filter(isSkill).map((c) => c.skill).sort()).toEqual(['arcaneBlast', 'cursedPuppet', 'selfDestructMech', 'wraith'])
  })

  test('传销组织, 回声魔像 and 幽影行者', () => {
    const t = tableOf(['5 5 9 K', '6 8', '3 4'], '10 J Q K A')
    t.boards[0] = [
      { id: 1, skill: 'stalker', hp: 2 },
      { id: 2, skill: 'echoGolem', hp: 2 },
    ]
    t.boards[2] = [{ id: 3, skill: 'shadowWalker', hp: 2 }]
    play(t, 0, '5 5')
    // The echoGolem: seat 1 draws.
    expect(names(t.hands[1])).toBe('10 8 6')
    t.pass(1)
    // The stalker: seat 1 draws again (its pass's card is for its next 摸牌阶段).
    expect(names(t.hands[1])).toBe('J 10 8 6')
    t.pass(2)
    // The trick is seat 0's: nobody draws at its end.
    expect(t.hands.slice(0, 3).map((h) => h.length)).toEqual([2, 4, 2])
    play(t, 0, '9')
    // Seat 1's 摸牌阶段: the card owed for its pass.
    expect(t.hands[1]).toHaveLength(5)
    t.pass(1)
    // The shadowWalker's player draws nothing in its 摸牌阶段 for its pass.
    expect(t.hands[2]).toHaveLength(2)
  })
})

describe('the secrets', () => {
  const withSecret = (t: Table, s: number, skill: SkillKey) => t.secrets[s].push({ skill, id: nextId++ })

  test('face down: the others are not told which', () => {
    const t = tableOf(['5 oddCurse', '6', '3'])
    cast(t, 0, 'oddCurse')
    const e = t.drain()[0]
    expect(e).toMatchObject({ kind: 'hide', note: { seat: 0, skill: 'oddCurse' } })
    expect(hiddenEvent(e, 0).note).toEqual({ seat: 0, skill: 'oddCurse' })
    expect(hiddenEvent(e, 1).note).toEqual({ seat: 0 })
    expect(hiddenEvent(e, 1).snap.secrets[0][0].card).not.toHaveProperty('skill')
    expect(hiddenEvent(e, 0).snap.secrets[0][0].card).toMatchObject({ skill: 'oddCurse' })
  })

  test('奇数诅咒: the next player plays an odd card; 致命狙击: a single', () => {
    const t = tableOf(['4 9', '5 6 7 8', '3'], '10 J Q K')
    withSecret(t, 0, 'oddCurse')
    withSecret(t, 0, 'snipe')
    play(t, 0, '4')
    play(t, 1, '5')
    // A single, and odd: two cards and one more, both secrets gone.
    expect(t.hands[1]).toHaveLength(6)
    expect(t.secrets[0]).toHaveLength(0)
    expect(kinds(t)).toEqual(['play', 'turn', 'throw', 'reveal', 'reveal', 'play', 'draw', 'draw', 'turn'])
  })

  test('奇数诅咒 waits for an odd card', () => {
    const t = tableOf(['5 9', '6 7', '3'], '10')
    withSecret(t, 0, 'oddCurse')
    play(t, 0, '5')
    play(t, 1, '6')
    expect(t.secrets[0]).toHaveLength(1)
  })

  test('the curses on points: 偶数, 质数, 合数; A is 1, neither prime nor composite', () => {
    const t = tableOf(['4 9', '5 6 7 8 A', '3'], '10 J Q K 10 J Q K')
    withSecret(t, 0, 'evenCurse')
    withSecret(t, 0, 'primeCurse')
    play(t, 0, '4')
    play(t, 1, '5')
    // 5: prime, not even.
    expect(t.hands[1]).toHaveLength(4 + 2)
    expect(t.secrets[0].map((c) => c.skill)).toEqual(['evenCurse'])
    const a = tableOf(['K 9', 'A 7 8', '3'], '10 J Q')
    withSecret(a, 0, 'compositeCurse')
    withSecret(a, 0, 'primeCurse')
    play(a, 0, 'K')
    play(a, 1, 'A')
    expect(a.secrets[0]).toHaveLength(2)
  })

  test('the curses on the number of cards: 单数, 双数', () => {
    const t = tableOf(['4 4 9', '5 5 7 8', '3'], '10 J Q K')
    withSecret(t, 0, 'singleCurse')
    withSecret(t, 0, 'doubleCurse')
    play(t, 0, '4 4')
    play(t, 1, '5 5')
    expect(t.hands[1]).toHaveLength(2 + 2)
    expect(t.secrets[0].map((c) => c.skill)).toEqual(['singleCurse'])
  })

  test('人脸识别 and 连号钞票: on any other player', () => {
    const t = tableOf(['3 4 5 9', '6 7', '8'], '10 J Q K 10 J')
    withSecret(t, 2, 'runCurse')
    play(t, 0, '3 4 5')
    expect(t.hands[0]).toHaveLength(1 + 3)
    const r = tableOf(['Q 9', '6 7', '8'], '10 J')
    withSecret(r, 2, 'royalCurse')
    play(r, 0, 'Q')
    expect(r.hands[0]).toHaveLength(1 + 2)
  })

  test("奇偶悖论 and 单双悖论 turn the curses round till their caster's next turn", () => {
    const t = tableOf(['4 9 parityParadox countParadox', '5 6 7 8', '3'], '10 J Q K 10 J')
    withSecret(t, 0, 'evenCurse')
    withSecret(t, 0, 'doubleCurse')
    cast(t, 0, 'parityParadox')
    cast(t, 0, 'countParadox')
    expect(t.snap().inForce).toEqual(['parityParadox', 'countParadox'])
    play(t, 0, '4')
    play(t, 1, '5')
    // 5 counts as even, one card as an even number of cards: 1 + 2.
    expect(t.hands[1]).toHaveLength(3 + 3)
    expect(t.snap().inForce).toHaveLength(2)
    t.pass(2)
    expect(t.snap().inForce).toEqual([])
  })

  test('大小悖论: to follow, the same kind one lower', () => {
    const t = tableOf(['9 K orderParadox', '8 10 2', '3'], '10 J Q K')
    cast(t, 0, 'orderParadox')
    play(t, 0, '9')
    expect(t.canPlay(1, ids(t, 1, '10'))).toBe(false)
    expect(t.canPlay(1, ids(t, 1, '2'))).toBe(false)
    expect(play(t, 1, '8')).toBe(true)
  })

  test('因果悖论: the winner draws two, the rest none; 天地大同: every paradox', () => {
    const t = tableOf(['9 K causeParadox', '5 6', '3 4'], 'J Q A')
    cast(t, 0, 'causeParadox')
    play(t, 0, 'K')
    t.pass(1)
    t.pass(2)
    expect([t.hands[0].length, t.hands[1].length, t.hands[2].length]).toEqual([1 + 2, 2, 2])
    const all = tableOf(['9 K allParadox', '8 10', '3'], '')
    cast(all, 0, 'allParadox')
    expect(all.rule.isInverted).toBe(true)
  })

  test('防爆装甲: the bomb comes to nothing and is a pass', () => {
    const t = tableOf(['5 9', '6 6 6 7', '3'], '10 J Q')
    withSecret(t, 2, 'absoluteDefense')
    play(t, 0, '5')
    expect(play(t, 1, '6 6 6')).toBe(true)
    // Its cards kept (a card for the pass comes in its next 摸牌阶段).
    expect(t.hands[1]).toHaveLength(4)
    expect(t.owed[1]).toBe(1)
    expect(t.played[1]).toBe('pass')
    expect(t.times).toBe(1)
    expect(t.turn).toBe(2)
    expect(t.secrets[2]).toHaveLength(0)
  })

  test('镜像: a skill card aimed at its player turns on its caster', () => {
    const t = tableOf(['5 9 overload', '6', '3'], '10 J')
    withSecret(t, 1, 'mirror')
    cast(t, 0, 'overload')
    expect(t.hands[0]).toHaveLength(4)
    expect(t.hands[1]).toHaveLength(1)
  })

  test('绝命追击: a play that leaves one card', () => {
    const t = tableOf(['5 9', '6 7', '3'], '10 J')
    withSecret(t, 2, 'deathTrap')
    play(t, 0, '5')
    expect(t.hands[0]).toHaveLength(3)
    expect(t.secrets[2]).toHaveLength(0)
  })

  test('X光机 takes the others\' secrets away', () => {
    const t = tableOf(['5 9 trueSight', '6', '3'])
    withSecret(t, 1, 'deathTrap')
    withSecret(t, 2, 'mirror')
    cast(t, 0, 'trueSight')
    expect(t.secrets.map((s) => s.length)).toEqual([0, 0, 0, 0])
  })
})

describe('what a player is shown', () => {
  test('the other hands face down, in an order of their own; every hand at the end', () => {
    const t = new Table({ rnd: seeded(11) })
    t.deal()
    const mine = hidden(t.snap(), 0)
    expect(mine.hands[0].every((c) => c.up)).toBe(true)
    expect(mine.hands[1].every((c) => !c.up && !isSkill(c.card) && c.card.rank === 1 && c.card.suit === 's')).toBe(true)
    const order = mine.hands[1].map((c) => c.card.id)
    expect(order).toEqual([...order].sort((a, b) => a - b))
  })

  test('a table kept and brought back plays on the same', () => {
    const a = new Table({ rnd: seeded(5) })
    a.deal()
    const b = new Table({ rnd: seeded(5) }, a.state())
    expect(b.snap()).toEqual(a.snap())
  })
})

describe('the skill cards played last', () => {
  const told = (t: Table) => t.snap().recent.map((r) => `${r.skill} ${r.seat}`)
  test('spells, minions and traps sprung, the newest first; a trap laid is not told', () => {
    const t = tableOf(['overload mirror 3', 'ironGuard 4 5', '6 7'], '8 9 10 J Q K')
    expect(cast(t, 0, 'mirror')).toBe(true)
    expect(told(t)).toEqual([])
    t.hasCast = false
    expect(cast(t, 0, 'overload')).toBe(true)
    t.turn = 1
    t.hasCast = false
    expect(cast(t, 1, 'ironGuard')).toBe(true)
    expect(told(t)).toEqual(['ironGuard 1', 'overload 0'])
  })
  test('five at the most, each with a number of its own, and none once a new deal is dealt', () => {
    const t = tableOf([Array(7).fill('overload').join(' ') + ' 3', '4', '5'], Array(20).fill('6').join(' '))
    for (let i = 0; i < 7; i++) {
      t.hasCast = false
      t.energy[0] = ENERGY_MAX
      expect(cast(t, 0, 'overload')).toBe(true)
    }
    expect(t.snap().recent.map((r) => r.n)).toEqual([7, 6, 5, 4, 3])
    t.phase = 'done'
    t.clear()
    expect(t.snap().recent).toEqual([])
  })
  test('a trap that springs is told, its player and all', () => {
    const t = tableOf(['overload 3', '4 mirror', '5'], '8 9 10 J Q K')
    const [id] = ids(t, 1, 'mirror')
    const trap = t.hands[1].find((c) => c.id === id)!
    t.hands[1] = t.hands[1].filter((c) => c !== trap)
    if (isSkill(trap)) t.secrets[1].push(trap)
    expect(cast(t, 0, 'overload')).toBe(true)
    expect(told(t)).toEqual(['mirror 1', 'overload 0'])
    // (What another player is shown says no more than that.)
    expect(hidden(t.snap(), 2).recent.map((r) => r.skill)).toEqual(['mirror', 'overload'])
  })
})

describe('the robots', () => {
  test('every play a hand has', () => {
    const t = tableOf(['3 4 5 5 9 W', '6', '3'])
    const all = options(t, 0).map((c) => names(c))
    expect(all).toContain('5 4 3')
    expect(all).toContain('5 5')
    expect(all).toContain('5 5 W')
    expect(all).toContain('9 W')
    expect(all).not.toContain('W')
    for (const c of options(t, 0)) expect(readAs(c), names(c)).not.toBeNull()
  })

  test('beating a play: the next one up, a 2, or a bomb', () => {
    const hand = cards('6 6 7 9 2 2 4 4 4')
    const single = playsOf(hand, read('5')).map(names)
    expect(single).toEqual(['6', '2', '4 4 4'])
    const pair = playsOf(hand, read('5 5')).map(names)
    expect(pair).toEqual(['6 6', '2 2', '4 4 4'])
    expect(playsOf(hand, read('8'), { isLoose: true }).map(names)).toEqual(['9', '2', '4 4 4'])
  })

  test('the largest play among some cards', () => {
    const hand = cards('3 4 5 6 9 9') as Card[]
    expect(names(largestPlay(hand, null)!)).toBe('6 5 4 3')
    expect(names(largestPlay(hand, read('8 8'))!)).toBe('9 9')
    expect(largestPlay(hand, read('K K'))).toBeNull()
  })

  test('it goes out when it can, and beats as cheaply as it can', () => {
    const t = tableOf(['3 4 5', '6', '3'])
    expect(names(botMove(t, 0)!)).toBe('5 4 3')
    const f = tableOf(['5 9', '6 2 4 4 4 K', '3 3 3 3'])
    play(f, 0, '5')
    expect(names(botMove(f, 1)!)).toBe('6')
  })

  test('robots play deals out to the end, at every size', { timeout: 30_000 }, () => {
    for (const size of [2, 3, 4]) {
      for (let seed = 1; seed <= 40; seed++) {
        const t = new Table({ rnd: seeded(seed * 31 + size) })
        t.setSize(size)
        t.chips = [1000, 1000, 1000, 1000].map((c, s) => (s < size ? c : null))
        for (let deal = 0; deal < 3; deal++) {
          t.deal()
          let moves = 0
          while (t.phase === 'play') {
            expect(playBot(t, t.turn), `size ${size} seed ${seed}`).toBe(true)
            if (++moves > 3000) throw new Error(`size ${size} seed ${seed}: the deal never ends`)
            // Every card is somewhere, once.
            const all = [...t.hands.flat(), ...t.deck, ...t.pile, ...t.played.flatMap((p) => (p && p !== 'pass' ? p.cards : [])), ...t.boards.flat(), ...t.secrets.flat()]
            expect(all).toHaveLength(DECK_SIZE)
            expect(new Set(all.map((c) => c.id)).size).toBe(DECK_SIZE)
          }
          const r = t.result!
          expect(r.deltas.reduce((a, b) => a + b, 0)).toBe(0)
          expect(t.cardsLeft(r.winner)).toBe(0)
          for (const c of t.chips) expect(c === null || c >= 0).toBe(true)
        }
      }
    }
  })
})

describe('the card editor', () => {
  test("every card's parts write its text", () => {
    for (const k of SKILL_KEYS) expect([k, designText(DESIGNS[k])]).toEqual([k, SKILLS[k].text])
  })

  test('the table and the robots name no card: every card is data', () => {
    for (const file of ['game.ts', 'bot.ts']) {
      const code = readFileSync(`src/cards/gandengyan/${file}`, 'utf8')
      for (const k of SKILL_KEYS) expect([file, k, code.includes(`'${k}'`)]).toEqual([file, k, false])
    }
  })

  test("every card's parts fit together", () => {
    for (const k of SKILL_KEYS) {
      const c = SKILLS[k]
      if (c.who === 'them') expect([k, !!c.condition]).toEqual([k, true])
      if (c.timing === 'when') expect([k, !!c.condition]).toEqual([k, true])
      if (c.condition) expect([k, c.timing]).toEqual([k, 'when'])
      if (ANSWERS.includes(c.verb)) expect([k, c.kind]).toEqual([k, 'secret'])
      if (isRule(c.verb)) expect([k, c.kind, c.timing]).toEqual([k, 'spell', 'cast'])
      if (c.timing === 'cast') expect([k, c.kind]).toEqual([k, 'spell'])
      if (c.kind === 'minion') expect([k, c.hp! > 0]).toEqual([k, true])
    }
  })

  test('robot play measures, and a worth for every card', () => {
    const m = measure(3, 40)
    expect(m.rate.pass).toBeGreaterThan(0)
    expect(m.rate.single).toBeGreaterThan(m.rate.bomb)
    for (const k of SKILL_KEYS) {
      const w = worth(DESIGNS[k], WEIGHTS, m)
      expect(w.cost).toBeGreaterThanOrEqual(0)
      expect(w.cost).toBeLessThanOrEqual(10)
    }
  })
})

test('only playing cards are dealt; the skill cards met are shuffled back to be drawn', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const t = new Table({ rnd: seeded(seed) })
    t.setSize(4)
    t.deal()
    for (const h of t.hands) expect(h.filter(isSkill)).toEqual([])
    expect(t.hands.flat().length + t.deck.length).toBe(DECK_SIZE)
  }
})

describe('the rules in force', () => {
  test('a paradox counts its turns left down, the caster\'s own counted, till it ends as the caster\'s turn comes round', () => {
    const t = tableOf(['5 9 K parityParadox', '6 J Q', '7 8 A'], '10 10 10 10')
    cast(t, 0, 'parityParadox')
    const left = () => turnsLeft(t.snap(), t.snap().inForce.indexOf('parityParadox'))
    expect(left()).toBe(3)
    play(t, 0, '5')
    expect(left()).toBe(2)
    play(t, 1, '6')
    expect(left()).toBe(1)
    play(t, 2, '7')
    expect(t.snap().inForce).not.toContain('parityParadox')
  })

  test('a paradox whose caster wins the trick has no turn left as the trick is swept, not all of them again', () => {
    const t = tableOf(['5 9 K parityParadox', '6 J Q', '7 8 A'], '10 10 10 10')
    cast(t, 0, 'parityParadox')
    play(t, 0, '5')
    t.pass(1)
    t.drain()
    t.pass(2)
    const swept = t.drain().find((e) => e.kind === 'sweep')!.snap
    expect(swept.inForce).toContain('parityParadox')
    expect(turnsLeft(swept, swept.inForce.indexOf('parityParadox'))).toBe(0)
  })

  test('所有悖论 puts each paradox in force by itself, and one already in force lasts from this casting', () => {
    const t = tableOf(['5 9 K parityParadox', '6 J Q allParadox', '7 8 A'], '10 10 10 10')
    cast(t, 0, 'parityParadox')
    play(t, 0, '5')
    cast(t, 1, 'allParadox')
    const s = t.snap()
    expect([...s.inForce].sort()).toEqual(['causeParadox', 'countParadox', 'orderParadox', 'parityParadox'])
    expect(new Set(s.inForceCasters)).toEqual(new Set([1]))
    expect(turnsLeft(s, s.inForce.indexOf('parityParadox'))).toBe(3)
  })
})


describe('a deal\'s cards', () => {
  test('a deal plays its cards as they stood at its deal, kept with the table; the next deal as they stand then', () => {
    const was = SKILLS.stalker
    try {
      const t = new Table({ rnd: seeded(5) })
      t.setSize(3)
      t.deal()
      SKILLS.stalker = { ...was, cost: 9 }
      expect(t.card('stalker').cost).toBe(was.cost)
      // Kept so, the table brought back (as its room does after a restart).
      expect(new Table({}, t.state()).card('stalker').cost).toBe(was.cost)
      for (let i = 0; i < 2000 && t.phase === 'play'; i++) playBot(t, t.turn)
      t.deal()
      expect(t.card('stalker').cost).toBe(9)
    } finally {
      SKILLS.stalker = was
    }
  })
})
