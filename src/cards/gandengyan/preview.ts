// A skill card seen at work, for the card manager (dev server only): a deal at a table of robots, the card given to
// whoever leads first, cast at once, and the robots playing on till it has done what it does. Nothing here names a
// card: what the table needs for a card to have something to act on comes from its parts (its kind, verb and
// timing), and the deal is played out again with other cards till the card acts soon.

import { seeded } from '@/shared/random'
import { playBot } from './bot'
import { hidden, hiddenEvent, isSkill, Table, type Snap, type TableEvent } from './game'
import { ENERGY_MAX, SKILLS, type SkillCard, type SkillInfo, type SkillKey } from './skills'

export type Preview = {
  /** The table as it stands before the card is cast, as the caster sees it. */
  start: Snap
  /** What happens from the cast till the card has acted and the next turn has come, as the caster sees it. */
  events: TableEvent[]
  /** The seat that casts it. */
  caster: number
  /** Whether the card did act (a trap that never came to be sprung did not). */
  hasActed: boolean
  /** The minion put down for the card to strike, or to guard: a dummy that does nothing (dummyOf), if any: to be shown so (as dummyInfo). */
  dummy: SkillKey | null
}

/** Moves the robots may make after the cast, at the most, waiting for the card to act. */
const MOVES = 40
/** Deals tried, keeping the one where the card acts soonest. */
const TRIES = 24

/**
 * The minion put down for a card to strike: a dummy, with health and nothing it does (no last words, nothing
 * each turn). Its timing, always, is one the table asks of no such verb: it never acts.
 */
export const dummyOf = (key: SkillKey): SkillCard => ({ kind: 'minion', name: '假人', cost: 0, rarity: 'common', copies: 0, hp: 2, timing: 'always', verb: 'removeTraps', who: 'you', n: 0, vfx: SKILLS[key].vfx })
/** The dummy as the page shows it: a face with no text. */
export const dummyInfo = (key: SkillKey): SkillInfo => ({ ...dummyOf(key), text: '' })

/** The card the dummy stands in for at the table (its key, and its picture): a minion other than the card seen. */
function standIn(skill: SkillKey): SkillKey | null {
  return (Object.keys(SKILLS) as SkillKey[]).find((k) => k !== skill && SKILLS[k].kind === 'minion') ?? null
}

/** A spell aimed at one player (at the next, or the one before), for a seat to cast at the caster: for a trap sprung when its player is aimed at. */
function aimedStandIn(at: 'next' | 'prev'): SkillKey | null {
  return (Object.keys(SKILLS) as SkillKey[]).filter((k) => SKILLS[k].kind === 'spell' && SKILLS[k].who === at).sort((a, b) => SKILLS[a].cost - SKILLS[b].cost)[0] ?? null
}

/** The trap put down for a card to take away, when a card takes traps away. */
function trapStandIn(): SkillKey | null {
  return (Object.keys(SKILLS) as SkillKey[]).find((k) => SKILLS[k].kind === 'secret') ?? null
}

function once(skill: SkillKey, size: number, seed: number): (Preview & { moves: number }) | null {
  const t = new Table({ rnd: seeded(seed) })
  t.setSize(size)
  if (!t.deal()) return null
  t.drain()
  // Only playing cards to draw: no robot casts a card of its own in the way of this one.
  t.deck = t.deck.filter((c) => !isSkill(c))
  const caster = t.turn
  const info = SKILLS[skill]
  t.energy = t.energy.map(() => ENERGY_MAX)
  const id = 900_000
  t.hands[caster] = [...t.hands[caster], { skill, id }]
  // Something on the others' side for the card to act on.
  const others = Array.from({ length: size }, (_, s) => s).filter((s) => s !== caster)
  // (For one that takes the blows for others, one of its own side to take them for.)
  const isGuard = info.verb === 'guard'
  const dummy = info.verb === 'damage' || info.verb === 'destroy' || isGuard ? standIn(skill) : null
  if (dummy) {
    t.setSkills({ ...t.skills!, [dummy]: dummyOf(dummy) })
    const sides = isGuard ? [caster] : others
    sides.forEach((s, i) => t.boards[s].push({ id: id + 1 + i, skill: dummy, hp: dummyOf(dummy).hp! }))
  }
  if (info.verb === 'removeTraps') {
    const k = trapStandIn()
    if (k) others.forEach((s, i) => t.secrets[s].push({ skill: k, id: id + 10 + i }))
  }
  // A trap sprung when its player is aimed at: the seat it watches is handed a spell aimed at them, cast on its turn.
  const forced = new Map<number, number>()
  const condition = info.condition
  if (condition?.test === 'targeted') {
    const watched = condition.who === 'next' ? [t.next(caster)] : condition.who === 'prev' ? [t.prev(caster)] : others
    watched.forEach((s, i) => {
      const aimed = aimedStandIn(t.next(s) === caster ? 'next' : 'prev')
      if (!aimed) return
      const cardId = id + 20 + i
      t.hands[s] = [...t.hands[s], { skill: aimed, id: cardId }]
      forced.set(s, cardId)
    })
  }
  const start = hidden(t.snap(), caster)
  if (!t.cast(caster, id)) return null
  const events: TableEvent[] = []
  let acted = -1
  // Its own doing: not it struck, or gone (which name it too), but for one whose doing is to be struck for the others (守卫):
  // by the winner of a trick, that is; a bomb strikes every one of them.
  const isForOthers = () => info.verb === 'guard' && events.findLast((e) => e.kind === 'play' || e.kind === 'sweep')?.kind === 'sweep'
  const isMine = (e: TableEvent) =>
    e.note?.card === id || (e.note?.skill === skill && e.kind !== 'cast' && e.kind !== 'hide' && e.kind !== 'die' && (e.kind !== 'hit' || isForOthers()))
  const take = () => {
    for (const e of t.drain()) {
      events.push(e)
      if (acted < 0 && isMine(e) && events.length > 1) acted = events.length - 1
    }
  }
  take()
  // A spell does what it does as it is cast.
  if (info.kind === 'spell') acted = 0
  let moves = 0
  // On till the card has acted and the turn has moved on after it.
  while (t.phase === 'play' && moves < MOVES) {
    if (acted >= 0 && events.slice(acted).some((e) => e.kind === 'turn')) break
    const s = t.turn
    const aimed = forced.get(s)
    if (aimed !== undefined && t.canCast(s, aimed)) {
      forced.delete(s)
      t.cast(s, aimed)
      take()
      if (t.phase !== 'play' || t.turn !== s) continue
    }
    if (!playBot(t, s)) break
    moves++
    take()
  }
  if (acted >= 0) {
    const end = events.findIndex((e, i) => i > acted && e.kind === 'turn')
    if (end >= 0) events.length = end + 1
  }
  return { start, events: events.map((e) => hiddenEvent(e, caster)), caster, hasActed: acted >= 0, dummy, moves: acted >= 0 ? moves : Infinity }
}

/** The card `skill` at work at a table of `size`: of a few deals, the one where it acts soonest. */
export function preview(skill: SkillKey, size = 3): Preview {
  let best: (Preview & { moves: number }) | null = null
  for (let seed = 1; seed <= TRIES; seed++) {
    const p = once(skill, size, seed)
    if (p && (!best || p.moves < best.moves)) best = p
    if (best && best.moves <= 1) break
  }
  if (!best) throw new Error(`no deal to show ${skill} in`)
  const { moves: _, ...out } = best
  return out
}
