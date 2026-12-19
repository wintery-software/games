// What the room plays as one: the steps of gan deng yan's log (game.ts) that belong together, and when in it each
// changes the table. A skill card's doing is one act from the card being shown to the last card coming to rest: it
// flies out of whoever's it is to the middle of the screen, is read there, and goes (see Show); then its effect (vfx.ts)
// rises, the steps it makes follow one another inside it, and it dies away over what comes next. So is a bomb: its
// landing, and the minions its shock wave reaches. Any other step is an act of its own. No drawing here: the server counts with it how long the players are shown a move (see shownIn).

import type { Verb } from './ability'
import type { TableEvent } from './game'
import { SKILLS, type SkillKey } from './skills'
import { SUMMON_LEAD_MS, type Summon, type Vfx } from './vfx'

/** How long an effect takes by its strength (ms), from its first step till what it moves has come to rest. */
export const VFX_MS: Record<Vfx['power'], number> = { 1: 600, 2: 1000, 3: 1800 }
/** A card thrown away burns where it is (burn.ts): nothing is left of it after `gone`, and what comes next may start after `all`, its last ash still in the air (ms). */
export const BURN_MS = { gone: 1200, all: 1750 }
/** A skill card shown to all (ms): out of its player's hand or place to the middle of the screen, and read there. */
export const SHOW_MS = { out: 1000, read: 1000 }
/** A trap laid is not shown: a stone flashes where its player's are counted, this long after the card leaves their hand, and for so long (ms). */
export const LAID_MS = { pop: 240, all: 820 }
/**
 * How it goes then, and how long that takes (ms): a minion lands among its player's; a spell shrinks away; a trap
 * sprung falls to ash; a spell about to be turned back by a trap hangs in the air till that has had its say.
 */
export type Leave = 'land' | 'vanish' | 'ash' | 'hang'
export const LEAVE_MS: Record<Leave, number> = { land: 480, vanish: 260, ash: 1200, hang: 420 }
/** A play that springs a trap: out of the hand and up in the air half way, slower and slower, before the trap is announced (ms). */
export const THROW_MS = 620
/** It comes down on the table this long after the trap's card starts to go (ms). */
const DOWN_MS = 160
/** Its effect starts to rise as it is nearly gone, this long before its first step (ms). */
const RISE_MS = 300
/**
 * A trap sprung is announced first (ms): the alarm comes up out of the middle of the screen, stays, and goes back into
 * it; then the trap's card is shown, as any other (SHOW_MS).
 */
export const ALARM_MS = { grow: 380, hold: 1000, shrink: 360 }
const ALARM_ALL_MS = ALARM_MS.grow + ALARM_MS.hold + ALARM_MS.shrink
/**
 * A paradox's book (film.ts), from its start (ms): shut, it has fallen in into a star, which sets out; that lands so much
 * later. Of more than one, they part first, and go one after another.
 */
export const STAR_MS = { born: 2460, flight: 780, part: 420, apart: 210 }
/** With no motion wanted (prefers-reduced-motion): the alarm just there, then the card. */
export const ALARM_PLAIN_MS = 700
const SHOW_PLAIN_MS = 1200
/** A bomb's cards come down on the baize this long after they leave the hand (ms); its shock wave crosses this many mm a ms. */
export const BOMB_LAND_MS = 460
export const WAVE_SPEED = 1.15

/**
 * What an effect does: `carry`, cards go through it; `burn`, cards burn away where they are; `strike`, it reaches minions; `mark`, a rule, a turn missed, a
 * trap answering, or nothing at all.
 */
export type Doing = 'carry' | 'burn' | 'strike' | 'mark'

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
  /** The minion seen coming up out of its token at the act's start, before the effect (vfx.ts, summon). */
  summon?: Summon
}

/** A card shown large: whose, how it goes, and when in the act it sets out, is there, leaves, and is gone (ms). */
export type Show = { seat: number; id: number; skill: SkillKey; leave: Leave; from: number; there: number; leaves: number; gone: number }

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
  /** A trap laid (see LAID_MS). */
  isLaid?: boolean
  /** A bomb, landing at BOMB_LAND_MS. */
  isBomb?: boolean
  /** How strong it is (see bombPower). */
  power?: number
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
  throw: THROW_MS,
  seat: 0,
  size: 0,
  turn: 0,
  expire: 0,
  other: 450,
}

/** A minion going (`die`) this long after the strike that did it. */
const DIE_MS = 200

/** How strong a bomb of so many cards is: one of three 1, and each card more the stronger. */
export const bombPower = (cards: number) => Math.min(2.4, Math.max(1, 1 + 0.35 * (cards - 3)))

/** How strong the bomb a step plays is (0: it plays none). */
export function bombIn(e: TableEvent) {
  const p = e.kind === 'play' && e.note ? e.snap.played[e.note.seat] : null
  return p && p !== 'pass' && p.combo.kind === 'bomb' ? bombPower(p.cards.length) : 0
}

/** The card a step shows to all: a spell cast, a minion as it comes, a trap sprung; not a trap laid, nor one turned up by another's card. */
function shownBy(e: TableEvent): Pick<Show, 'id' | 'skill' | 'leave'> | null {
  const { note, snap } = e
  if (!note?.skill || (e.kind !== 'cast' && (e.kind !== 'reveal' || note.by !== undefined))) return null
  if (snap.shown) return { id: snap.shown.card.id, skill: note.skill, leave: e.kind === 'cast' ? 'vanish' : 'ash' }
  const m = e.kind === 'cast' ? snap.boards[note.seat]?.at(-1) : null
  return m ? { id: m.id, skill: m.skill, leave: 'land' } : null
}

/** A step a skill card made (`card`: its id; a rule's draw as a turn starts has none). */
const isMade = (e: TableEvent) => !!e.note?.skill && (e.kind === 'effect' || e.kind === 'give' || e.kind === 'draw' || e.kind === 'discard' || (e.kind === 'hit' && e.note.card !== undefined))

/** A strike that a minion takes for the others of its side (守卫). */
const isGuarded = (e: TableEvent) => e.kind === 'hit' && !!e.note?.skill && e.note.card === undefined && SKILLS[e.note.skill].verb === 'guard' && e.snap.boards[e.note.seat].some((m) => SKILLS[m.skill].verb !== 'guard')

/** The next act of `queue`, taken off its front (null: nothing left). `isPlain`: no effects, each step an act of its own. */
export function nextAct(queue: TableEvent[], isPlain = false): Act | null {
  const e = queue.shift()
  if (!e) return null
  if (e.kind === 'expire') return { steps: [{ e, at: 0 }], ms: 0 }
  const power = bombIn(e)
  if (power) {
    const steps: Step[] = [{ e, at: 0 }]
    let at = BOMB_LAND_MS + 90
    while (queue[0] && ((queue[0].kind === 'hit' && queue[0].note?.by === e.note!.seat && queue[0].note.card === undefined) || (queue[0].kind === 'die' && steps.at(-1)!.e.kind === 'hit'))) {
      const s = queue.shift()!
      steps.push({ e: s, at: s.kind === 'die' ? steps.at(-1)!.at + DIE_MS : at })
      if (s.kind === 'hit') at += 60
    }
    return { steps, ms: Math.max(BOMB_LAND_MS + 800 + 220 * (power - 1), steps.at(-1)!.at + 420), isBomb: true, power }
  }
  if (e.kind === 'hide' && !isPlain) return { steps: [{ e, at: 0 }], ms: LAID_MS.pop + LAID_MS.all, isLaid: true }
  if (e.kind === 'throw' && !isPlain) return { steps: [{ e, at: 0 }], ms: THROW_MS }
  const card = shownBy(e)
  // (A spell turned back by a trap: what it does comes after that trap's own act, as an act of its own.)
  const isTurnedBack = e.kind === 'cast' && queue[0]?.kind === 'reveal' && queue[0].note?.by === undefined && SKILLS[queue[0].note!.skill!].verb === 'reflect'
  if (card && isTurnedBack && !isPlain) card.leave = 'hang'
  const isTrap = e.kind === 'reveal' && !!card
  const ms = isPlain ? { alarm: ALARM_PLAIN_MS, out: 0, read: SHOW_PLAIN_MS } : { alarm: ALARM_ALL_MS, out: SHOW_MS.out, read: SHOW_MS.read }
  const at0 = isTrap ? ms.alarm : 0
  const there = at0 + ms.out
  const leaves = there + ms.read
  const gone = leaves + (card && !isPlain ? LEAVE_MS[card.leave] : 0)
  const show: Show | undefined = card ? { seat: e.note!.seat, ...card, from: at0, there, leaves, gone } : undefined
  if (isPlain || (!card && !isMade(e) && !isGuarded(e))) return { steps: [{ e, at: at0 }], ms: show ? gone : null, show, isTrap }
  const skill = e.note!.skill!
  const { vfx, verb } = SKILLS[skill]
  const D = VFX_MS[vfx.power]
  // The steps the card makes: the table changes as the effect reaches its strength.
  const id = card ? card.id : e.note!.card
  const made: TableEvent[] = card ? [] : [e]
  // A trap sprung by a play in the air: one that stops it sends its cards back as it strikes; else they come down as the
  // trap's card goes (a bomb as an act of its own), and what it does comes after.
  const isStopped = isTrap && !!e.snap.thrown && verb === 'cancelPlay'
  if (isTrap && e.snap.thrown && !isStopped) {
    const steps: Step[] = [{ e, at: at0 }]
    if (queue[0]?.kind === 'play' && !bombIn(queue[0])) steps.push({ e: queue.shift()!, at: leaves + DOWN_MS })
    return { steps, ms: gone, show, isTrap }
  }
  const isNext = (n: TableEvent | undefined) => {
    if (!n) return false
    if (n.kind === 'pass') return isStopped && !made.length
    if (n.kind === 'die') return made.at(-1)?.kind === 'hit'
    if (n.kind === 'reveal') return verb === 'removeTraps' && n.note?.by !== undefined
    return isMade(n) && n.note!.skill === skill && n.note!.card === id && id !== undefined
  }
  while (isNext(queue[0])) made.push(queue.shift()!)
  const steps: Step[] = show ? [{ e, at: at0 }] : []
  // A minion come with nothing to do yet; a spell turned back.
  if (!made.length && (SKILLS[skill].kind === 'minion' || isTurnedBack)) return { steps, ms: gone, show, isTrap }
  // (A minion on the table that is seen coming up first: its effect once it goes back down.)
  const summon = !show && vfx.summon ? vfx.summon : undefined
  const lead = summon ? SUMMON_LEAD_MS[summon] : 0
  const from = show ? gone - 140 : lead
  // (A card on the table already: its effect is seen to rise from it first.)
  const first = show ? from + RISE_MS : lead + RISE_MS + D * 0.2
  const flight = D * 0.8
  let end = first + D * 0.6
  let doing: Doing = 'mark'
  let k = 0
  // (Each star lands with its step.)
  const stars = vfx.kind === 'paradox' ? made.length : 0
  // Cards to one player follow close on one another; to several, each player's is seen on its way.
  const apart = D * (new Set(made.filter((s) => s.kind === 'draw').map((s) => s.note!.seat)).size > 1 ? 0.32 : 0.14)
  for (const s of made) {
    let at: number
    if (s.kind === 'die') at = steps.at(-1)!.at + DIE_MS
    else if (stars) {
      doing = s.kind === 'hit' ? 'strike' : s.kind === 'effect' || s.kind === 'reveal' || s.kind === 'pass' ? 'mark' : s.kind === 'discard' ? 'burn' : 'carry'
      at = from + STAR_MS.born + (stars > 1 ? STAR_MS.part : 0) + k++ * STAR_MS.apart + STAR_MS.flight
      end = at + (doing === 'carry' ? flight : doing === 'burn' ? BURN_MS.all : 0)
    } else if (s.kind === 'hit') {
      doing = 'strike'
      at = first + D * 0.3 + k++ * Math.min(170, D * 0.14)
      end = at + D * 0.25
    } else if (s.kind === 'reveal') {
      // (Each trap's face shown long enough to be read.)
      at = first + D * 0.25 + k++ * 700
      end = at + 700
    } else if (s.kind === 'effect' || s.kind === 'pass') {
      at = first + D * 0.2
      end = at + D * 0.6
    } else if (s.kind === 'discard') {
      // (All that burns, at once.)
      if (doing !== 'carry') doing = 'burn'
      at = first
      end = Math.max(end, at + BURN_MS.all)
    } else {
      doing = 'carry'
      at = first + k++ * apart
      end = at + flight
    }
    steps.push({ e: s, at })
  }
  return { steps, ms: Math.max(end, steps.at(-1)!.at + 300), show, isTrap, look: { vfx, skill, verb, doing, from, first, end, flight, summon } }
}

/** About how long the room takes to show these steps (ms): the table's clocks start once they have all been shown. */
export function shownIn(events: readonly TableEvent[]) {
  const queue = [...events]
  let ms = 0
  for (let a = nextAct(queue); a; a = nextAct(queue)) ms += a.ms === 0 ? 0 : a.ms !== null ? a.ms + 60 : a.steps.reduce((t, s) => t + (STEP_MS[s.e.kind] ?? STEP_MS.other), 0)
  return ms
}
