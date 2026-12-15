// What a step of gan deng yan's log did to whom, in a word or two, for the page to float over the table where it
// happened (Gandengyan.tsx): the energy a play brought, the cards a skill card had someone draw, hand over or throw
// away, the damage a minion took. What every player sees anyway (a play, a pass, the draw each trick ends with, a
// spell's face) is not told again.

import type { Snap, TableEvent } from './game'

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
      if (n.skill === 'soulSwap' && n.by !== undefined) return [n.by, n.seat].map((seat) => ({ seat, text: '交换手牌', tone: 'gain' as const }))
      if (n.skill === 'chaosVortex') return []
      if (n.by === undefined || !n.n) return []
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
    case 'effect':
      if (n.skill === 'frostNova' || (n.skill === 'rewind' && now.size === 2)) {
        // Whom it makes miss a turn: the next of its caster, the way play went (or its caster, turned back by 镜像反射).
        const to = now.skips.findIndex((k, s) => k > (was.skips[s] ?? 0))
        return to >= 0 ? [{ seat: to, text: '跳过下回合', tone: 'loss' }] : []
      }
      if (n.skill === 'rewind') return [{ seat: n.seat, text: '顺序反转', tone: 'gain' }]
      return []
    default:
      return []
  }
}

