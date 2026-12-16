import { describe, expect, test } from 'vitest'

import { seeded } from '../src/shared/random'
import { ALARM_MS, BOMB_LAND_MS, LAID_MS, THROW_MS, SHOW_MS, bombPower, nextAct, shownIn, type Act } from '../src/cards/gandengyan/acts'
import { Table, hiddenEvent, sortHand, type Piece, type TableEvent } from '../src/cards/gandengyan/game'
import { ENERGY_MAX, isSkillKey, type SkillKey } from '../src/cards/gandengyan/skills'
import type { Rank } from '../src/cards/deck'

let nextId = 9000
const cards = (names: string): Piece[] =>
  names
    .split(' ')
    .filter(Boolean)
    .map((n, i) => (isSkillKey(n) ? { skill: n, id: nextId++ } : { rank: Number(n) as Rank, suit: (['s', 'h', 'c', 'd'] as const)[i % 4], id: nextId++ }))

function tableOf(hands: string[], traps: string[] = []) {
  const t = new Table({ rnd: seeded(3) })
  t.setSize(hands.length)
  t.phase = 'play'
  hands.forEach((h, s) => (t.hands[s] = sortHand(cards(h))))
  traps.forEach((h, s) => (t.secrets[s] = cards(h) as Table['secrets'][number]))
  t.deck = cards('3 4 5 6 7 8 9 10')
  t.turn = 0
  t.first = 0
  t.energy = t.energy.map(() => ENERGY_MAX)
  t.drain()
  return t
}

const cast = (t: Table, skill: SkillKey) => t.cast(0, t.hands[0].find((c) => 'skill' in c && c.skill === skill)!.id)

function actsOf(events: TableEvent[], isPlain = false) {
  const queue = [...events]
  const out: Act[] = []
  for (let a = nextAct(queue, isPlain); a; a = nextAct(queue, isPlain)) out.push(a)
  return out
}

describe('the steps the room plays as one', () => {
  test('a spell is shown, goes, and only then does what it does', () => {
    const t = tableOf(['overload 3 4', '5 6', '7 8'])
    cast(t, 'overload')
    const [a, ...rest] = actsOf(t.drain())
    expect(rest).toEqual([])
    expect(a.show).toMatchObject({ seat: 0, from: 0, there: SHOW_MS.out, leaves: SHOW_MS.out + SHOW_MS.read })
    expect(a.isTrap).toBe(false)
    expect(a.look).toMatchObject({ skill: 'overload', doing: 'carry' })
    for (const s of a.steps.slice(1)) expect(s.at).toBeGreaterThan(a.show!.gone)
    expect(a.ms).toBeGreaterThan(a.steps.at(-1)!.at)
  })

  test('a minion is shown, and lands on its own', () => {
    const t = tableOf(['ironGuard 3 4', '5 6', '7 8'])
    cast(t, 'ironGuard')
    const [a] = actsOf(t.drain())
    expect(a.show).toMatchObject({ seat: 0, skill: 'ironGuard', leave: 'land' })
    expect(a.look).toBeUndefined()
    expect(a.ms).toBe(a.show!.gone)
  })

  test('a trap laid is shown to nobody, only counted', () => {
    const t = tableOf(['snipe 3 4', '5 6', '7 8'])
    cast(t, 'snipe')
    const events = t.drain()
    for (const log of [events, events.map((e) => hiddenEvent(e, 1))]) {
      const [a] = actsOf(log)
      expect(a).toMatchObject({ isLaid: true, ms: LAID_MS.pop + LAID_MS.all })
      expect(a.show).toBeUndefined()
      expect(a.look).toBeUndefined()
    }
  })

  test('a trap sprung is announced before its card comes, with motion or none', () => {
    const t = tableOf(['5 4', '5 6', '7 8'], ['', '', 'oddCurse'])
    t.play(0, [t.hands[0].find((c) => 'rank' in c && c.rank === 5)!.id])
    const events = t.drain()
    const a = actsOf(events).find((x) => x.isTrap)!
    const alarm = ALARM_MS.grow + ALARM_MS.hold + ALARM_MS.shrink
    expect(ALARM_MS.hold).toBe(1000)
    expect(a.show).toMatchObject({ seat: 2, skill: 'oddCurse', leave: 'ash', from: alarm, there: alarm + SHOW_MS.out })
    expect(a.steps[0].at).toBe(alarm)
    const plain = actsOf(events, true).find((x) => x.isTrap)!
    expect(plain.look).toBeUndefined()
    expect(plain.show!.from).toBeLessThan(alarm)
  })

  test('a play that springs a trap is in the air till the trap has had its say: on the table then, or back in the hand', () => {
    const curse = tableOf(['5 4', '5 6', '7 8'], ['', '', 'oddCurse'])
    curse.play(0, [curse.hands[0].find((c) => 'rank' in c && c.rank === 5)!.id])
    const log = curse.drain()
    expect(log.slice(0, 4).map((e) => e.kind)).toEqual(['throw', 'reveal', 'play', 'draw'])
    expect(log[1].snap.thrown?.cards).toHaveLength(1)
    expect(log[2].snap.thrown).toBeNull()
    const [up, trap, after] = actsOf(log)
    expect(up).toMatchObject({ ms: THROW_MS })
    expect(trap.steps.map((s) => s.e.kind)).toEqual(['reveal', 'play'])
    expect(trap.steps[1].at).toBeGreaterThan(trap.show!.leaves)
    expect(trap.steps[1].at).toBeLessThan(trap.show!.gone)
    expect(after).toMatchObject({ look: { skill: 'oddCurse', doing: 'carry' } })

    const stopped = tableOf(['4 4 4 9', '5 6', '7 8'], ['', '', 'absoluteDefense'])
    const hand = stopped.hands[0]
    stopped.play(0, hand.filter((c) => 'rank' in c && c.rank === 4).map((c) => c.id))
    const back = stopped.drain()
    expect(back.slice(0, 3).map((e) => e.kind)).toEqual(['throw', 'reveal', 'pass'])
    expect(back[1].snap.hands[0]).toHaveLength(1)
    expect(back[2].snap.hands[0].map((h) => h.card.id)).toEqual(hand.map((c) => c.id))
    const [, shield] = actsOf(back)
    expect(shield.steps.map((s) => s.e.kind)).toEqual(['reveal', 'pass'])
    expect(shield.look).toMatchObject({ skill: 'absoluteDefense' })
  })

  test('a spell turned back hangs in the air till the trap has had its say', () => {
    const t = tableOf(['overload 3 4', '5 6', '7 8'], ['', 'mirror', ''])
    cast(t, 'overload')
    const [spell, trap, after] = actsOf(t.drain())
    expect(spell.show).toMatchObject({ skill: 'overload', leave: 'hang' })
    expect(trap).toMatchObject({ isTrap: true, look: { skill: 'mirror' } })
    expect(after.look).toMatchObject({ skill: 'overload' })
  })

  test('a bomb is the stronger the more cards it is of', () => {
    const power = (names: string) => {
      const t = tableOf([`${names} 9`, '5 6', '7 8'])
      t.play(0, t.hands[0].filter((c) => 'rank' in c && c.rank !== 9).map((c) => c.id))
      return actsOf(t.drain())[0].power
    }
    expect(power('4 4 4')).toBe(1)
    expect(power('4 4 4 4')).toBeCloseTo(1.35)
    expect(power('4 4 4 4 14')).toBeCloseTo(1.7)
    expect(bombPower(2)).toBe(1)
    expect(bombPower(12)).toBe(2.4)
  })

  test("a bomb's strikes come after it has landed, in the one act", () => {
    const t = tableOf(['4 4 4 9', '5 6', '7 8'])
    t.boards[1] = [{ id: nextId++, skill: 'stalker', hp: 2 }]
    t.play(0, t.hands[0].filter((c) => 'rank' in c && c.rank === 4).map((c) => c.id))
    const a = actsOf(t.drain())[0]
    expect(a.isBomb).toBe(true)
    expect(a.steps.length).toBeGreaterThan(1)
    for (const s of a.steps.slice(1)) expect(s.at).toBeGreaterThan(BOMB_LAND_MS)
  })

  test('no step is lost, and the table waits at least as long as the acts take', () => {
    const t = tableOf(['chaosVortex 3 4', '5 6', '7 8'])
    cast(t, 'chaosVortex')
    const events = t.drain()
    const acts = actsOf(events)
    expect(acts.flatMap((a) => a.steps.map((s) => s.e))).toEqual(events)
    expect(shownIn(events)).toBeGreaterThanOrEqual(acts.reduce((n, a) => n + (a.ms ?? 0), 0))
  })
})
