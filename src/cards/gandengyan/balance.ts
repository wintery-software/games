// Robot play, measured for the card editor (design.ts): how often a play passes each test, how long minions live,
// how long a trap waits, and how often each card's caster went on to win the deal.

import { isAimed, PLAY_TESTS, type Test } from './ability'
import { playBot } from './bot'
import { passes, Table } from './game'
import { SKILLS, type SkillKey } from './skills'
import type { Measures } from './design'
import { seeded } from '@/shared/random'

type Alive = { skill: SkillKey; seat: number; turns: number; tricks: number }

/** Plays `deals` deals at a table of `size` robots; `seed` picks the deals. */
export function measure(size: number, deals: number, seed = 1): Measures {
  const rate: Record<string, number> = {}
  let plays = 0
  let turns = 0
  let passed = 0
  let aimed = 0
  const life: Record<number, { turns: number; tricks: number; dies: number; n: number }> = {}
  let trapTurns = 0
  let traps = 0
  const cards: Measures['cards'] = {}
  const t = new Table({ rnd: seeded(seed * 7919 + size) })
  t.setSize(size)
  t.chips = [1e9, 1e9, 1e9, 1e9].map((c, s) => (s < size ? c : null))
  for (let d = 0; d < deals; d++) {
    t.deal()
    t.drain()
    const alive: Alive[] = []
    const waiting: { seat: number; turns: number }[] = []
    const casts: { skill: SkillKey; seat: number }[] = []
    const end = (a: Alive, dies: number) => {
      const hp = SKILLS[a.skill].hp ?? 1
      const l = (life[hp] ??= { turns: 0, tricks: 0, dies: 0, n: 0 })
      l.turns += a.turns
      l.tricks += a.tricks
      l.dies += dies
      l.n++
    }
    while (t.phase === 'play') {
      playBot(t, t.turn)
      for (const e of t.drain()) {
        const n = e.note
        if (e.kind === 'turn' && n) {
          for (const a of alive) if (a.seat === n.seat) a.turns++
          for (const w of waiting) if (w.seat === n.seat) w.turns++
        }
        if (e.kind === 'sweep') for (const a of alive) a.tricks++
        if (e.kind === 'pass') {
          turns++
          passed++
        }
        if (e.kind === 'play' && n) {
          turns++
          const p = e.snap.played[n.seat]
          if (p && p !== 'pass') {
            plays++
            const act = { seat: n.seat, play: { combo: p.combo, count: p.cards.length, left: e.snap.cardsLeft[n.seat] } }
            for (const test of PLAY_TESTS) if (passes(test, act)) rate[test] = (rate[test] ?? 0) + 1
          }
        }
        if ((e.kind === 'cast' || e.kind === 'hide') && n?.skill) {
          const kind = SKILLS[n.skill].kind
          if (isAimed(SKILLS[n.skill])) aimed++
          casts.push({ skill: n.skill, seat: n.seat })
          if (kind === 'minion') alive.push({ skill: n.skill, seat: n.seat, turns: 0, tricks: 0 })
          if (kind === 'secret') waiting.push({ seat: n.seat, turns: 0 })
        }
        if (e.kind === 'die' && n?.skill) {
          const i = alive.findIndex((a) => a.seat === n.seat && a.skill === n.skill)
          if (i >= 0) end(alive.splice(i, 1)[0], 1)
        }
      }
    }
    for (const a of alive) end(a, 0)
    for (const w of waiting) {
      trapTurns += w.turns
      traps++
    }
    const winner = t.result?.winner
    for (const c of casts) {
      const r = (cards[c.skill] ??= { casts: 0, wins: 0 })
      r.casts++
      if (c.seat === winner) r.wins++
    }
  }
  const out: Measures = {
    size,
    deals,
    rate: Object.fromEntries(Object.entries(rate).map(([k, v]) => [k, v / Math.max(1, plays)])) as Record<Test, number>,
    life: Object.fromEntries(Object.entries(life).map(([hp, l]) => [hp, { turns: l.turns / l.n, tricks: l.tricks / l.n, dies: l.dies / l.n }])),
    trapTurns: trapTurns / Math.max(1, traps),
    cards: Object.fromEntries(Object.entries(cards).map(([k, c]) => [k, { casts: c.casts / deals, wins: c.wins / Math.max(1, c.casts) }])),
  }
  out.rate.pass = passed / Math.max(1, turns)
  // (A spell aimed at one player: how likely a turn holds one, at the player it is aimed at.)
  out.rate.targeted = aimed / Math.max(1, turns)
  for (const test of PLAY_TESTS) out.rate[test] ??= 0
  return out
}
