// How what sounds in one part of a room is heard in another (rooms.ts, `zones`): through the doors between, as far as
// each is open. Shut, one takes most of a sound, and its highs above all; two of them leave a dull thud. Worked out
// here, for the sounds to go through (sound.ts).

import type { RoomPlan, RoomZoneId } from './rooms'

/** How loud, of what it was; and dull above so much (Hz). */
export type Heard = { gain: number; hz: number }
/** What a sound in each zone is to who listens now. */
export type Acoustics = ReadonlyMap<RoomZoneId, Heard>

/** Nothing between. */
export const PLAIN: Heard = { gain: 1, hz: 9000 }
/** Through one door, shut and wide open. */
const SHUT: Heard = { gain: 0.3, hz: 620 }
const OPEN: Heard = { gain: 0.92, hz: 6000 }
/** A gap lets through more than its share of the opening. */
const GAP = 0.6

const between = (a: number, b: number, k: number) => a * (b / a) ** k
/** Through a door open so far, 0 to 1. */
export function throughDoor(open: number): Heard {
  const k = Math.max(0, Math.min(1, open)) ** GAP
  return { gain: between(SHUT.gain, OPEN.gain, k), hz: between(SHUT.hz, OPEN.hz, k) }
}
/** One after the other. */
const then = (a: Heard, b: Heard): Heard => ({ gain: a.gain * b.gain, hz: (a.hz ** -2 + b.hz ** -2) ** -0.5 })

/** How each zone of a room is heard from one of them, with its doors open so far (by their ids). */
export function acousticsOf(plan: RoomPlan, from: RoomZoneId, open: ReadonlyMap<string, number>): Acoustics {
  const heard = new Map<RoomZoneId, Heard>([[from, PLAIN]])
  // (The best way there is to each: there are few of either.)
  for (const zone of heard.keys())
    for (const s of plan.swings ?? []) {
      const to = s.joins[0] === zone ? s.joins[1] : s.joins[1] === zone ? s.joins[0] : null
      if (!to) continue
      const by = then(heard.get(zone)!, throughDoor(open.get(s.id) ?? 0))
      if (by.gain > (heard.get(to)?.gain ?? 0)) heard.set(to, by)
    }
  return heard
}
