import type { ToTable } from './net'
import { Table, type Snap, type TableEvent } from './game'

// The player's own move shown at once, not after the server's answer has come back (a round trip away):
// the steps it makes as this page can work them out from the table as it last heard it, by the same rules
// as the server's (doudizhu.ts). Only the move itself, and the sweep a pass can bring: what follows it
// (the three turned up, a new deal) needs cards this page does not see, and comes from the server.

const OWN: ReadonlySet<TableEvent['kind']> = new Set(['bid', 'play', 'pass', 'sweep'])

/** The steps seat `me`'s move makes on `snap`, or null if the rules do not allow it now. */
export function predict(snap: Snap, me: number, move: ToTable): TableEvent[] | null {
  if (me < 0 || snap.turn !== me) return null
  const t = new Table({}, {
    phase: snap.phase,
    hands: snap.hands.map((h) => h.map((x) => x.card)),
    bottom: snap.bottom.map((x) => x.card),
    three: snap.shown,
    shown: snap.shown.length > 0,
    played: snap.played,
    pile: snap.pile,
    bids: snap.bids,
    landlord: snap.landlord,
    turn: snap.turn,
    lead: snap.lead,
    times: snap.times,
    chips: snap.chips,
    result: snap.result,
    first: -1,
    plays: [0, 0],
    // The chips of 底分 lie where they are: left out, they would fly home at every move of the player's own,
    // and back at the server's answer.
    pot: snap.pot ?? [],
  })
  const ok = move.t === 'play' ? t.play(me, move.ids) : move.t === 'pass' ? t.pass(me) : move.t === 'bid' ? t.bid(me, move.n) : false
  if (!ok) return null
  const out: TableEvent[] = []
  for (const e of t.drain()) {
    if (!OWN.has(e.kind)) break
    // The others' hands and the three as this page has them (face down), not as the table here made them.
    out.push({ kind: e.kind, snap: { ...e.snap, hands: e.snap.hands.map((h, s) => (s === me ? h : snap.hands[s])), bottom: snap.bottom } })
  }
  return out.length ? out : null
}

/** Whether the server's step is the one shown ahead for it (see predict): nothing on the table to move again. */
export function sameStep(a: TableEvent, b: TableEvent, me: number) {
  const key = (e: TableEvent) =>
    JSON.stringify([e.kind, e.snap.phase, e.snap.hands[me]?.map((t) => t.card.id), e.snap.played, e.snap.pile.length, e.snap.bids, e.snap.turn, e.snap.lead, e.snap.times, e.snap.pot])
  return key(a) === key(b)
}
