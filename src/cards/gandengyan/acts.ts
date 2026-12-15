// What the room plays as one: the steps of gan deng yan's log (game.ts) that belong together, and when in it each
// changes the table. A skill card's doing is one act from the card being shown to the last card coming to rest: it
// flies out of whoever's it is to the middle of the screen, is read there, and goes (see Show); then its effect (vfx.ts)
// rises, the steps it makes follow one another inside it, and it dies away over what comes next. So is a bomb: its
// landing, and the minions its shock wave reaches. Any other step is an act of its own. No drawing here: the server counts with it how long the players are shown a move (see shownIn).

import type { Verb } from './ability'
import type { TableEvent } from './game'
import { SKILLS, type SkillKey } from './skills'
import type { Vfx } from './vfx'

/** How long an effect takes by its strength (ms), from its first step till what it moves has come to rest. */
export const VFX_MS: Record<Vfx['power'], number> = { 1: 600, 2: 1000, 3: 1800 }
/** A skill card shown to all (ms): out of its player's hand or place to the middle of the screen, and read there. */
export const SHOW_MS = { out: 1000, read: 1000 }
/** A trap laid is shown only this long (ms): to the others it is a back. */
const LAID_READ_MS = 500
/**
 * How it goes then, and how long that takes (ms): a minion lands among its player's; a spell shrinks away; a trap laid
 * snaps back to its player's count of them; one sprung falls to ash.
 */
export type Leave = 'land' | 'vanish' | 'snap' | 'ash'
export const LEAVE_MS: Record<Leave, number> = { land: 520, vanish: 260, snap: 250, ash: 1200 }
/** Its effect starts to rise as it is nearly gone, this long before its first step (ms). */
const RISE_MS = 300
/**
 * A trap sprung is announced first (ms): the alarm comes up out of the middle of the screen, stays, and goes back into
 * it; then the trap's card is shown, as any other (SHOW_MS).
 */
export const ALARM_MS = { grow: 380, hold: 1000, shrink: 360 }
const ALARM_ALL_MS = ALARM_MS.grow + ALARM_MS.hold + ALARM_MS.shrink
/** With no motion wanted (prefers-reduced-motion): the alarm just there, then the card. */
export const ALARM_PLAIN_MS = 700
const SHOW_PLAIN_MS = 1200
/** A bomb's cards come down on the baize this long after they leave the hand (ms); its shock wave crosses this many mm a ms. */
export const BOMB_LAND_MS = 460
export const WAVE_SPEED = 1.15

/**
 * What an effect does: `carry`, cards go through it; `strike`, it reaches minions; `mark`, a rule, a turn missed, a
 * trap answering, or nothing at all.
 */
export type Doing = 'carry' | 'strike' | 'mark'

export type Look = {
  vfx: Vfx
  skill: SkillKey
  verb: Verb
  doing: Doing
  /** When in the act (ms) it starts to rise, when its first step comes, and when it starts to die away. */
  from: number
  first: number
  end: number
  /** How long a card it carries is on its way (ms). */
  flight: number
}

/** A card shown large (`skill` null: its back, another's trap): whose, how it goes, and when in the act it sets out, is there, leaves, and is gone (ms). */
export type Show = { seat: number; id: number; skill: SkillKey | null; leave: Leave; from: number; there: number; leaves: number; gone: number }

/** A step, and when in its act the table changes (ms). */
export type Step = { e: TableEvent; at: number }

export type Act = {
  steps: Step[]
  /** How long before the next act may start (ms; null: as long as its cards take to come to rest). */
  ms: number | null
  look?: Look
  /** The card it is about, shown to all first, with its first step. */
  show?: Show
  /** A trap sprung: announced as the act starts, before its card is shown. */
  isTrap?: boolean
  /** A bomb, landing at BOMB_LAND_MS. */
  isBomb?: boolean
}

/** How long each other kind of step takes to be shown, about (ms). */
const STEP_MS: Partial<Record<TableEvent['kind'], number>> & { other: number } = {
  deal: 2400,
  settle: 1600,
  clear: 700,
  shuffle: 700,
  sweep: 400,
  effect: 500,
  give: 700,
  hit: 400,
  die: 500,
  skip: 500,
  seat: 0,
  size: 0,
  turn: 0,
  other: 450,
}

/** A minion going (`die`) this long after the strike that did it. */
const DIE_MS = 200

const isBombPlay = (e: TableEvent) => {
  const p = e.kind === 'play' && e.note ? e.snap.played[e.note.seat] : null
  return !!p && p !== 'pass' && p.combo.kind === 'bomb'
}

/** The card a step shows to all: a spell cast, a minion as it comes, a trap laid or sprung; not a trap turned up by another's card. */
function shownBy(e: TableEvent): Pick<Show, 'id' | 'skill' | 'leave'> | null {
  const { note, snap } = e
  if (!note) return null
  if (e.kind === 'hide') {
    const t = snap.secrets[note.seat]?.at(-1)
    return t ? { id: t.card.id, skill: note.skill ?? null, leave: 'snap' } : null
  }
  if (!note.skill || (e.kind !== 'cast' && (e.kind !== 'reveal' || note.by !== undefined))) return null
  if (snap.shown) return { id: snap.shown.card.id, skill: note.skill, leave: e.kind === 'cast' ? 'vanish' : 'ash' }
  const m = e.kind === 'cast' ? snap.boards[note.seat]?.at(-1) : null
  return m ? { id: m.id, skill: m.skill, leave: 'land' } : null
}

/** A step a skill card made (`card`: its id; a rule's draw at a trick's end has none). */
const isMade = (e: TableEvent) => !!e.note?.skill && (e.kind === 'effect' || e.kind === 'give' || e.kind === 'draw' || e.kind === 'discard' || (e.kind === 'hit' && e.note.card !== undefined))

/** A strike that a minion takes for the others of its side (守卫). */
const isGuarded = (e: TableEvent) => e.kind === 'hit' && !!e.note?.skill && e.note.card === undefined && SKILLS[e.note.skill].verb === 'guard' && e.snap.boards[e.note.seat].some((m) => SKILLS[m.skill].verb !== 'guard')

/** The next act of `queue`, taken off its front (null: nothing left). `isPlain`: no effects, each step an act of its own. */
export function nextAct(queue: TableEvent[], isPlain = false): Act | null {
  const e = queue.shift()
  if (!e) return null
  if (isBombPlay(e)) {
    const steps: Step[] = [{ e, at: 0 }]
    let at = BOMB_LAND_MS + 90
    while (queue[0] && ((queue[0].kind === 'hit' && queue[0].note?.by === e.note!.seat && queue[0].note.card === undefined) || (queue[0].kind === 'die' && steps.at(-1)!.e.kind === 'hit'))) {
      const s = queue.shift()!
      steps.push({ e: s, at: s.kind === 'die' ? steps.at(-1)!.at + DIE_MS : at })
      if (s.kind === 'hit') at += 60
    }
    return { steps, ms: Math.max(BOMB_LAND_MS + 800, steps.at(-1)!.at + 420), isBomb: true }
  }
  // (With no motion wanted, a trap laid is only counted.)
  const card = isPlain && e.kind === 'hide' ? null : shownBy(e)
  const isTrap = e.kind === 'reveal' && !!card
  const ms = isPlain ? { alarm: ALARM_PLAIN_MS, out: 0, read: SHOW_PLAIN_MS } : { alarm: ALARM_ALL_MS, out: SHOW_MS.out, read: e.kind === 'hide' ? LAID_READ_MS : SHOW_MS.read }
  const at0 = isTrap ? ms.alarm : 0
  const there = at0 + ms.out
  const leaves = there + ms.read
  const gone = leaves + (card && !isPlain ? LEAVE_MS[card.leave] : 0)
  const show: Show | undefined = card ? { seat: e.note!.seat, ...card, from: at0, there, leaves, gone } : undefined
  if (isPlain || e.kind === 'hide' || (!card && !isMade(e) && !isGuarded(e))) return { steps: [{ e, at: at0 }], ms: show ? gone : null, show, isTrap }
  const skill = e.note!.skill!
  const { vfx, verb } = SKILLS[skill]
  const D = VFX_MS[vfx.power]
  // The steps the card makes: the table changes as the effect reaches its strength.
  const id = card ? card.id : e.note!.card
  const made: TableEvent[] = card ? [] : [e]
  const isNext = (n: TableEvent | undefined) => {
    if (!n) return false
    if (n.kind === 'die') return made.at(-1)?.kind === 'hit'
    if (n.kind === 'reveal') return verb === 'removeTraps' && n.note?.by !== undefined
    return isMade(n) && n.note!.skill === skill && n.note!.card === id && id !== undefined
  }
  while (isNext(queue[0])) made.push(queue.shift()!)
  const steps: Step[] = show ? [{ e, at: at0 }] : []
  // A minion come with nothing to do yet; a spell turned back by a trap: what it does comes after that trap's own act, as an act of its own.
  const next = queue[0]
  const isTurnedBack = !!next && !!shownBy(next) && next.kind === 'reveal' && SKILLS[next.note!.skill!].verb === 'reflect'
  if (!made.length && (SKILLS[skill].kind === 'minion' || isTurnedBack)) return { steps, ms: gone, show, isTrap }
  const from = show ? gone - 140 : 0
  const first = show ? from + RISE_MS : D * 0.22
  const flight = D * 0.8
  let end = first + D * 0.6
  let doing: Doing = 'mark'
  let k = 0
  for (const s of made) {
    let at: number
    if (s.kind === 'die') at = steps.at(-1)!.at + DIE_MS
    else if (s.kind === 'hit') {
      doing = 'strike'
      at = first + D * 0.3 + k++ * Math.min(170, D * 0.14)
      end = at + D * 0.25
    } else if (s.kind === 'reveal') {
      // (Each trap's face shown long enough to be read.)
      at = first + D * 0.25 + k++ * 700
      end = at + 700
    } else if (s.kind === 'effect') {
      at = first + D * 0.2
      end = at + D * 0.6
    } else {
      doing = 'carry'
      at = first + k++ * D * 0.14
      end = at + flight
    }
    steps.push({ e: s, at })
  }
  return { steps, ms: Math.max(end, steps.at(-1)!.at + 300), show, isTrap, look: { vfx, skill, verb, doing, from, first, end, flight } }
}

/** About how long the room takes to show these steps (ms): the table's clocks start once they have all been shown. */
export function shownIn(events: readonly TableEvent[]) {
  const queue = [...events]
  let ms = 0
  for (let a = nextAct(queue); a; a = nextAct(queue)) ms += a.ms !== null ? a.ms + 60 : a.steps.reduce((t, s) => t + (STEP_MS[s.e.kind] ?? STEP_MS.other), 0)
  return ms
}
