// The errands (差事) there are: what is asked by those who work at the places still open, and what it brings in. Coins come
// from these, from work and from trade alone, never from a zombie (the user, 2026-12-23). The page and the server go by
// the same: what each has for a player is drawn anew every half hour, by whose it is and when, so it need not be
// told. What is done about one is in errandActs.ts, and how it stands on the screen in components/WeatTasks.tsx.
//
// None pays for what is bought: goods asked for bring in less than any shop takes for them. And one player takes no
// more than ERRANDS_MOST in each half hour, from all of them together: what a player can earn so is bounded.

import { said, type Messages, type Said } from '../i18n/keys'
import { nameOf as brandOf } from './brands'
import { isSpoiled, type GearKind, type Pack } from './gear'
import { hash } from './land'
import { placeOfId } from './rooms/all'
import { worthOf } from './shops'
import { zoneAt, zoneOf } from './zones'

type At = { x: number; z: number }
/** Somewhere on the land one is sent to: so far round it (m) one is there. */
export type Spot = At & { name: string; r: number }

/** By its name, as the map or everyone knows it. (Its middle may be in a building: the mark comes to the nearest ground.) */
export const SPOTS = {
  mcdonalds: { name: brandOf("McDonald's"), x: 302, z: 524, r: 40 },
  caltrain: { name: 'Santa Clara Caltrain Station', x: 542.5, z: 848.5, r: 40 },
  bank: { name: brandOf('Bank of America'), x: 598.5, z: 984, r: 40 },
  att: { name: brandOf('AT&T'), x: 81, z: 456, r: 40 },
  costco: { name: brandOf('Costco'), x: 160, z: 588, r: 45 },
  lexus: { name: brandOf('Lexus of Stevens Creek'), x: 215, z: 246, r: 45 },
  police: { name: 'Santa Clara Police Department', x: 323, z: 948, r: 50 },
  postOffice: { name: 'Saint James Park Post Office', x: 4741, z: 163, r: 40 },
  pedro: { name: brandOf('San Pedro Square Market'), x: 4694, z: 440, r: 45 },
  cityHall: { name: 'San José City Hall', x: 5202, z: -92, r: 45 },
  cathedral: { name: 'Cathedral Basilica of Saint Joseph', x: 5104, z: 488, r: 45 },
  deAnza: { name: brandOf('Hotel De Anza'), x: 4740, z: 672, r: 40 },
  plaza: { name: 'Plaza de San José', x: 5292, z: 588, r: 45 },
} satisfies Record<string, Spot>
export type SpotId = keyof typeof SPOTS
export const spotOf = (id: SpotId): Spot => SPOTS[id]

type Goods = readonly (readonly [kind: GearKind, n: number])[]
/** What is lived on, and what is fought with: so many of a thing at once. */
const SUPPLIES: Goods = [['bandage', 3], ['painkiller', 2], ['splint', 2], ['antibiotics', 1], ['water', 6], ['sportsDrink', 3], ['energyBar', 5], ['jerky', 3], ['cannedBeans', 3], ['soupCan', 3], ['tunaCan', 3]]
const ARMS: Goods = [['pistolRounds', 20], ['shells', 10], ['magnumRounds', 12], ['baton', 1], ['bat', 1], ['crowbar', 1], ['wrench', 1]]

const NEAR_GATEWAY: readonly SpotId[] = ['mcdonalds', 'caltrain', 'bank', 'att', 'costco', 'lexus', 'police']
/** Who gives them (rooms.ts `giver`), each by their place (rooms/all.ts): what is asked for there, where one is sent, and to which others things are taken. (Downtown there is no way from to any other: grid.ts `isJoined`.) */
const GIVERS: Record<string, { goods: Goods; spots: readonly SpotId[]; to: readonly string[] }> = {
  aid: { goods: SUPPLIES, spots: NEAR_GATEWAY, to: ['costco-gas', 'reeds'] },
  'costco-gas': { goods: SUPPLIES, spots: NEAR_GATEWAY, to: ['aid', 'reeds'] },
  reeds: { goods: ARMS, spots: [], to: ['aid', 'costco-gas'] },
  'aid-downtown': { goods: SUPPLIES, spots: ['postOffice', 'pedro', 'cityHall', 'cathedral', 'deAnza', 'plaza'], to: [] },
}
export const GIVER_IDS = Object.keys(GIVERS)
export const giverAt = (id: string): At => placeOfId(id)!.doors![0]

/** `gather`: so much of a thing brought; `clear`: so many zombies killed there; `scout`: there and back; `carry`: something taken to another of them, lost with one's life. */
type Task =
  | { is: 'gather'; kind: GearKind; n: number }
  | { is: 'clear'; spot: SpotId; n: number }
  | { is: 'scout'; spot: SpotId; n: 1 }
  | { is: 'carry'; to: string; n: 1 }
/** `giver`: at which place it was asked for; `id`: in which half hour, by whom and which of theirs. */
export type Offer = Task & { id: string; giver: string; pay: number }
/** One taken: how much of it is done. (Of what is gathered, what is in the pack counts: `doneOf`.) */
export type Errand = Offer & { done: number }
/** As it is kept now, of one kept as it was before 2026-12-24. */
export const renewErrand = ({ board, ...e }: Errand & { board?: string }) => (board ? { ...e, giver: board } : e) as Errand
/** Those a player has taken in a half hour. */
export type ErrandsTaken = { round: number; ids: string[] }

export const ERRANDS_EVERY_MS = 30 * 60_000
/** So many a player may take in that time, wherever. */
export const ERRANDS_MOST = 3
const CLEAR_N = 4

/** What is gathered brings in so much of what it is worth: more than it is sold for (shops.ts `offerFor`), less than it is bought for. */
const GATHER_K = 0.7
/** So much for each killed; and for a way, so much and so much more for each metre there. */
const PAY_KILL = 8
const PAY_SCOUT = [10, 0.04] as const
const PAY_CARRY = [14, 0.01] as const

export const roundOf = (now: number) => Math.floor(now / ERRANDS_EVERY_MS)
export const nextRoundAt = (now: number) => (roundOf(now) + 1) * ERRANDS_EVERY_MS

/** So many times the pay, by how strong the zombies there are as their zone begins: so much more for each level. (Not by how far it has risen since: the pay is one for the whole half hour.) */
const PAY_LEVEL = 0.1
function hardAt({ x, z }: At) {
  const id = zoneAt(x, z)
  return id ? 1 + PAY_LEVEL * ((zoneOf(id).from + zoneOf(id).to) / 2 - 1) : 1
}
const farBetween = (a: At, b: At) => Math.hypot(a.x - b.x, a.z - b.z)
function payOf(giver: string, task: Task) {
  if (task.is === 'gather') return Math.floor(worthOf(task.kind) * task.n * GATHER_K)
  if (task.is === 'clear') return Math.round(PAY_KILL * task.n * hardAt(spotOf(task.spot)))
  if (task.is === 'scout') return Math.round((PAY_SCOUT[0] + PAY_SCOUT[1] * farBetween(giverAt(giver), spotOf(task.spot))) * hardAt(spotOf(task.spot)))
  const [from, to] = [giverAt(giver), giverAt(task.to)]
  return Math.round((PAY_CARRY[0] + PAY_CARRY[1] * farBetween(from, to)) * Math.max(hardAt(from), hardAt(to)))
}
const seedOf = (text: string) => [...text].reduce((h, c) => (Math.imul(h, 31) + c.charCodeAt(0)) | 0, 11)

/** What is asked of a player at a place in a half hour: something to gather, somewhere to go, something to take elsewhere; or, with nowhere to take it, somewhere else to go. */
export function offersOf(giver: string, player: string, round: number): Offer[] {
  const { goods, spots, to } = GIVERS[giver]
  const seed = seedOf(`${giver}/${player}`)
  const draw = <T,>(all: readonly T[], i: number) => all[Math.min(all.length - 1, Math.floor(hash(seed + i, round) * all.length))]
  const [kind, n] = draw(goods, 1)
  const spot = spots.length ? draw(spots, 2) : null
  const isClear = hash(seed + 3, round) < 0.5
  const sent = (spot: SpotId, isClear: boolean): Task => (isClear ? { is: 'clear', spot, n: CLEAR_N } : { is: 'scout', spot, n: 1 })
  const tasks: Task[] = [
    { is: 'gather', kind, n },
    ...(spot ? [sent(spot, isClear)] : []),
    to.length ? { is: 'carry', to: draw(to, 4), n: 1 } : sent(draw(spots.filter((s) => s !== spot), 4), !isClear),
  ]
  return tasks.map((task, i) => ({ ...task, id: `${round}/${giver}/${i}`, giver, pay: payOf(giver, task) }))
}
/** Those a player has taken in the half hour that is now. */
export const takenNow = (taken: ErrandsTaken | undefined, round: number): ErrandsTaken => (taken?.round === round ? taken : { round, ids: [] })
/** Of what is asked there, what is still to be taken by them. */
export function openOffers(giver: string, player: string, taken: ErrandsTaken | undefined, round: number): Offer[] {
  const { ids } = takenNow(taken, round)
  return ids.length >= ERRANDS_MOST ? [] : offersOf(giver, player, round).filter((o) => !ids.includes(o.id))
}

/** How much of one is done. */
export const doneOf = (e: Errand, pack: Pack, now: number) =>
  e.is === 'gather' ? Math.min(e.n, pack.reduce((n, s) => n + (s?.kind === e.kind && !isSpoiled(s, now) ? s.n : 0), 0)) : e.done
/** Where it is handed in: what is carried, where it is taken; all else, where it was asked for. */
export const endOf = (e: Offer) => (e.is === 'carry' ? e.to : e.giver)
/** Whether it can be handed in there. (What is carried is done by being there.) */
export const isDue = (e: Errand, place: string, pack: Pack, now: number) => place === endOf(e) && (e.is === 'carry' || doneOf(e, pack, now) >= e.n)

/** A place's name: its own, or what it is called here. */
const placeSaid = (id: string): string | Said => placeOfId(id)!.name ?? said(`weat.place.${id as keyof Messages['weat']['place']}`)
/** What it is, and about what: the thing, or the place. */
export function errandSaid(e: Offer): Said {
  if (e.is === 'gather') return said('weat.errand.gather', { thing: said(`weat.gear.${e.kind}`), n: e.n })
  return said(`weat.errand.${e.is}`, { place: e.is === 'carry' ? placeSaid(e.to) : spotOf(e.spot).name })
}
/** Where one goes with it once it is done. */
export const backSaid = (e: Offer): Said => said('weat.errand.back', { place: placeSaid(endOf(e)) })
/** The place one is to go to now, by its name: what is gathered is taken back. */
export const goalSaid = (e: Errand, pack: Pack, now: number): string | Said => (e.is === 'gather' || e.is === 'carry' || doneOf(e, pack, now) >= e.n ? placeSaid(endOf(e)) : spotOf(e.spot).name)
/** Where one goes with it now, all of it done or not; null: wherever it is to be found. */
export function wayOf(e: Errand, pack: Pack, now: number): At | null {
  if (e.is === 'carry' || doneOf(e, pack, now) >= e.n) return giverAt(endOf(e))
  return e.is === 'gather' ? null : spotOf(e.spot)
}
