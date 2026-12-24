// Errands (errands.ts) on the server: taken, handed in or given up at a board; and what is done about one meanwhile,
// told by the world (game.ts): a zombie killed, a way gone, a life lost.

import { boardAt, doneOf, endOf, isDue, openOffers, roundOf, spotOf, takenNow, type Errand } from './errands'
import type { Player } from './game'
import { isSpoiled, takeOne, type GearKind, type Pack } from './gear'
import type { Act } from './roomActs'

type At = { x: number; z: number }
/** One is where one was sent so near to its middle (m): the mark may be at the nearest ground to it. */
const THERE_R = 25

/** So much of a thing out of a pack, the plainest first. */
function takeOut(pack: Pack, kind: GearKind, n: number, now: number) {
  const at = pack.flatMap((s, i) => (s?.kind === kind && !isSpoiled(s, now) ? [i] : [])).sort((a, b) => (pack[a]!.q ?? 0) - (pack[b]!.q ?? 0))
  for (const i of at) for (; n && pack[i]?.kind === kind; n--) takeOne(pack, i)
}

/** `take`: one of the board's, by its id; `isDone`: theirs handed in; `quits`: given up. */
export const errandAct: Act = (p, { take, isDone, quits }, host) => {
  const board = host.place.id
  const { errand } = p
  if (errand) {
    if (quits === true) p.errand = null
    else if (isDone === true && isDue(errand, board, p.pack, host.now)) {
      if (errand.is === 'gather') takeOut(p.pack, errand.kind, errand.n, host.now), host.packNew()
      p.errand = null
      host.earn(errand.pay)
    } else return
    host.mark(null)
    return host.ownNew()
  }
  if (typeof take !== 'string') return
  const round = roundOf(host.now)
  const offer = openOffers(board, p.id, p.errandsTaken, round).find((o) => o.id === take)
  // (Seen before the half hour was over, and asked for after.)
  if (!offer) return host.no('weat.no.errandNew')
  p.errandsTaken = { round, ids: [...takenNow(p.errandsTaken, round).ids, offer.id] }
  p.errand = { ...offer, done: 0 }
  if (offer.is === 'carry') host.mark(boardAt(offer.to))
  else if (offer.is !== 'gather') host.mark(spotOf(offer.spot))
  host.ownNew()
}

/** One more of it done. */
const step = (e: Errand): Errand => ({ ...e, done: Math.min(e.n, e.done + 1) })
const isAt = (e: Extract<Errand, { spot: unknown }>, at: At, r: number) => Math.hypot(at.x - spotOf(e.spot).x, at.z - spotOf(e.spot).z) < r
/** What a zombie killed is to who killed it, out on the land at `at` (or in a room behind a door there); null: nothing. */
export const afterKill = ({ errand: e }: Player, at: At): Errand | null => (e?.is === 'clear' && e.done < e.n && isAt(e, at, spotOf(e.spot).r) ? step(e) : null)
/** The same of having come there. */
export const afterWay = ({ errand: e }: Player, at: At): Errand | null => (e?.is === 'scout' && e.done < e.n && isAt(e, at, THERE_R) ? step(e) : null)
/** Where one goes with it, all of it done. */
export const wayBack = (e: Errand, pack: Pack, now: number) => (doneOf(e, pack, now) >= e.n ? boardAt(endOf(e)) : null)
