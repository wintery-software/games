// What is done in the places left behind (rooms/sites.ts), on the server: a box is searched, for as long as it takes
// (loot.ts), and at the aid station one is treated, or operated on (medical.ts).

import type { Player } from './game'
import { addTo, type GearKind, type Stack } from './gear'
import { otherGender } from './gender'
import type { Quality } from './quality'
import { boxOf, BOXES, lootOf, refillMs, type BoxKind } from './loot'
import { billsOf, isSurgery, treat, TREATMENT, type Treatment } from './medical'
import type { Act } from './roomActs'

/** What is kept of a box once it is opened: what was left in it, and when it is full again (the earth's ms). */
type Opened = { left: Stack[]; until: number }
type Got = { kind: GearKind; n: number; q?: Quality }
/** What the page is told of a search: begun, and how long it takes; over, and what was found; or that there is nothing. `until`: when an empty one is full again (the earth's ms). */
export type SearchShown = { is: 'begun'; s: number } | { is: 'found'; got: Got[]; isLeft: boolean; until?: number } | { is: 'empty'; until: number } | { is: 'stopped' }

/** A page's clock is not the server's: a search may be over so much sooner. */
const EARLY_K = 0.9
/** One searches standing still: moved so far (m), it is over. */
const STILL_R = 0.6
/** Whom is at which box, since when, and how well they were then. */
const searches = new WeakMap<Player, { place: string; fixture: string; since: number; health: number; x: number; z: number }>()

const search: Act = (p, ask, host) => {
  const { fixture, place, state } = host
  if (!Object.hasOwn(BOXES, fixture.kind)) return
  const shows = (what: SearchShown) => host.show(what)
  const kind = fixture.kind as BoxKind
  const was = state[fixture.id] as Opened | undefined
  const opened = was && host.now < was.until ? was : undefined
  if (opened && !opened.left.length) return searches.delete(p), shows({ is: 'empty', until: opened.until })
  if (!ask.isDone) {
    searches.set(p, { place: place.id, fixture: fixture.id, since: host.time, health: p.health, x: p.x, z: p.z })
    return shows({ is: 'begun', s: boxOf(kind).s })
  }
  const begun = searches.get(p)
  searches.delete(p)
  // (Struck, or gone from it meanwhile: it is begun again.)
  if (!begun || begun.place !== place.id || begun.fixture !== fixture.id || host.time - begun.since < boxOf(kind).s * EARLY_K || p.health < begun.health - 1 || Math.hypot(p.x - begun.x, p.z - begun.z) > STILL_R) return shows({ is: 'stopped' })
  const stacks = opened ? opened.left : lootOf(kind, host.now, host.rnd)
  const got: Got[] = []
  const left: Stack[] = []
  for (const s of stacks) {
    const n = addTo(p.pack, s)
    if (n < s.n) got.push({ kind: s.kind, n: s.n - n, q: s.q })
    if (n) left.push({ ...s, n })
  }
  // (Of those full again nothing is kept: there are many in the streets.)
  for (const [id, one] of Object.entries(state)) if ((one as Opened).until <= host.now) delete state[id]
  const until = opened?.until ?? host.now + refillMs(host.rnd)
  state[fixture.id] = { left, until } satisfies Opened
  host.stateNew()
  if (got.length) host.packNew()
  shows({ is: 'found', got, isLeft: left.length > 0, ...(!left.length && { until }) })
}

/** Who is being treated, for what, and since when: done, and paid for, once it is over. */
const treated = new WeakMap<Player, { what: Treatment; since: number }>()
const treatAct: Act = (p, ask, host) => {
  // (Asked for nothing: come to see what there is.)
  if (ask.what === undefined) return
  const bill = billsOf(p).find((b) => b.what === ask.what)
  if (!bill) return
  const { what, coins } = bill
  if (isSurgery(what)) return host.operate(what)
  if (p.coins < coins) return host.no('weat.no.coins')
  if (!ask.isDone) return void treated.set(p, { what, since: host.time })
  const begun = treated.get(p)
  treated.delete(p)
  if (begun?.what !== what || host.time - begun.since < TREATMENT.treatS * EARLY_K || !treat(p, what)) return
  host.spent(coins, { why: 'treatment', what })
  host.ownNew()
}

const surgery: Act = (p, _ask, host) => p.gender && host.operate(otherGender(p.gender))

export const SITE_ACTS: Record<string, Act> = { search, treat: treatAct, surgery }
