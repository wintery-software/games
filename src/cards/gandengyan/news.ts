// What a step of gan deng yan's log did to whom, in a word or two, for the page to float over the table where it
// happened (Gandengyan.tsx): the energy a play brought, the cards a skill card had someone draw, hand over or throw
// away, the damage a minion took. What every player sees anyway (a play, a pass, the draw each trick ends with, a
// spell's face) is not told again.

import type { Snap, TableEvent } from './game'
import { SKILLS, type SkillKey } from './skills'

/** Good for the seat it happened to (`gain`), bad (`loss`), the energy a play brought (`energy`), a minion struck (`hit`). */
export type NewsTone = 'gain' | 'loss' | 'energy' | 'hit'

/** A word over a seat (`seat`), or over one of its minions (`minion`, its id). */
export type News = { seat: number; minion?: number; text: string; tone: NewsTone }

/** The news of step `e`, the table having been `was` before it. */
export function newsOf(was: Snap | null, e: TableEvent): News[] {
  const n = e.note
  const now = e.snap
  if (!was || !n) return []
  switch (e.kind) {
    case 'play': {
      const gained = (now.energy?.[n.seat] ?? 0) - (was.energy?.[n.seat] ?? 0)
      return gained > 0 ? [{ seat: n.seat, text: `+${gained}`, tone: 'energy' }] : []
    }
    case 'draw':
      // (The draw each trick ends with, and a card drawn for want of one to lead with, are no news.)
      return n.skill && n.n ? [{ seat: n.seat, text: `摸 ${n.n} 张`, tone: 'loss' }] : []
    case 'give': {
      // (By what the card does, never which card it is: every card is its parts, see ability.ts.)
      const verb = n.skill ? SKILLS[n.skill].verb : null
      if (verb === 'swapHands' && n.by !== undefined) return [n.by, n.seat].map((seat) => ({ seat, text: '交换手牌', tone: 'gain' as const }))
      if (verb === 'passHands' || n.by === undefined || !n.n) return []
      return [
        { seat: n.by, text: `交出 ${n.n} 张`, tone: 'gain' },
        { seat: n.seat, text: `获得 ${n.n} 张`, tone: 'loss' },
      ]
    }
    case 'discard':
      return n.n ? [{ seat: n.seat, text: `弃置 ${n.n} 张`, tone: 'gain' }] : []
    case 'hit': {
      // The minion whose health fell (or which is gone, its health out).
      const after = new Map((now.boards[n.seat] ?? []).map((m) => [m.id, m.hp]))
      return (was.boards[n.seat] ?? []).flatMap((m) => {
        const lost = m.hp - (after.get(m.id) ?? 0)
        return lost > 0 ? [{ seat: n.seat, minion: m.id, text: `−${lost}`, tone: 'hit' as const }] : []
      })
    }
    case 'effect': {
      // Whom it makes miss turns (whoever's count of turns to miss rose), or the order of play turned round.
      const to = now.skips.findIndex((k, s) => k > (was.skips[s] ?? 0))
      if (to >= 0) {
        const turns = now.skips[to] - (was.skips[to] ?? 0)
        return [{ seat: to, text: turns > 1 ? `跳过 ${turns} 回合` : '跳过下回合', tone: 'loss' }]
      }
      if (n.skill && SKILLS[n.skill].verb === 'reverse') return [{ seat: n.seat, text: '顺序反转', tone: 'gain' }]
      return []
    }
    default:
      return []
  }
}


/** Where a link starts or ends: a seat's hand, or one of its minions (`minion`, its id). */
export type LinkEnd = { seat: number; minion?: number }

/**
 * Where a skill card's doing came from and whom it reached, for the page to draw a line from one to the other: the
 * card (`card`, its id: a minion on the table, else its player's) of seat `from`, its kind for the colour, and the
 * hands or minions it reached (none: a rule now in force, the order turned round). A trick's winner striking a
 * minion is one too, from no card (`why`: a bomb, or the trick won).
 */
export type SkillLink = { from: LinkEnd; card?: number; skill?: SkillKey; to: LinkEnd[]; why?: string }

/** The link of step `e`, the table having been `was` before it (null: none). */
export function linkOf(was: Snap | null, e: TableEvent): SkillLink | null {
  const n = e.note
  if (!was || !n) return null
  const minionOf = (id?: number) => (id === undefined ? undefined : [...was.boards, ...e.snap.boards].flat().some((m) => m.id === id) ? id : undefined)
  // From the card, on the table if it is a minion still there, else from its player.
  const from = (seat: number): LinkEnd => ({ seat, minion: minionOf(n.card) })
  const link = (seat: number, to: LinkEnd[]): SkillLink => ({ from: from(seat), card: n.card, skill: n.skill, to })
  switch (e.kind) {
    case 'hit': {
      if (n.by === undefined) return null
      const after = new Map((e.snap.boards[n.seat] ?? []).map((m) => [m.id, m.hp]))
      const struck = (was.boards[n.seat] ?? []).filter((m) => m.hp > (after.get(m.id) ?? 0)).map((m) => ({ seat: n.seat, minion: m.id }))
      // (A trick's winner's strike is no skill card's: from the winner, as their play.)
      if (n.card !== undefined) return link(n.by, struck)
      const p = e.snap.played[n.by]
      return { from: { seat: n.by }, to: struck, why: p && p !== 'pass' && p.combo.kind === 'bomb' ? '炸弹' : '赢下本轮' }
    }
    case 'draw':
    case 'discard':
    case 'give':
      if (!n.skill || n.card === undefined) return null
      if (n.by === undefined) return link(n.seat, [])
      return link(n.by, [{ seat: n.seat }])
    case 'effect':
      if (!n.skill) return null
      return n.by === undefined ? link(n.seat, []) : link(n.by, [{ seat: n.seat }])
    case 'reveal':
      // A trap sprung (from its player), or turned up by another's card (from theirs, to the trap's player).
      return n.by === undefined ? { from: { seat: n.seat }, card: n.card, skill: n.skill, to: [] } : { from: { seat: n.by }, skill: undefined, to: [{ seat: n.seat }] }
    default:
      return null
  }
}
