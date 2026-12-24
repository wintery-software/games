// The places the army and the city left behind, all where they really are: the aid station in the park, the police
// station, and the shops and yards nobody came back to. Which building each is, and how the room behind its door is laid
// out (rooms.ts). What is found in them: ../loot.ts; what is done in them: ../siteActs.ts.

import { aidDoorOf } from '../aidStation'
import { COMMAND_DOOR } from '../allianceBase'
import { nameOf } from '../brands'
import type { BoxKind } from '../loot'
import { wholeOf, type Fixture, type Place, type RoomPlan, type Side } from '../rooms'
import type { RobotKind } from '../robots'
import { crates, pallet, shelf, thing } from './shops'

/** How many robots are in a room as it fills, from and to; and of which kinds, by shares. */
type Haunt = { n: readonly [number, number]; kinds: Partial<Record<RobotKind, number>> }
export type Site = Place & { haunt?: Haunt }

const USUAL: Haunt['kinds'] = { humanoid: 60, courier: 22, hound: 10, patrol: 3 }
const few: Haunt = { n: [0, 3], kinds: USUAL }
const some: Haunt = { n: [2, 4], kinds: USUAL }
/** Its own people, still in what they wore. */
const officers: Haunt = { n: [7, 9], kinds: { humanoid: 45, riot: 32, hound: 14, courier: 10 } }

export const AID_ID = 'aid'
export const ALLIANCE_ID = 'alliance'
/** One there was, and is no more (the user, 2026-12-24: only the places they name are in the game): a building like any other, without a name or a way in. It keeps its number in the list of places, by which the rooms after it are known. */
const gone = (id: string): Site => ({ id, room: null, isShut: true })
export const SITES: readonly Site[] = [
  { id: AID_ID, room: 'aid', doors: [{ ...aidDoorOf('aid'), faces: 'south', w: 2 }] },
  { id: 'police', room: 'police', name: 'Santa Clara Police Department', area: 'Santa Clara Police Department', haunt: officers },
  { id: 'mcdonalds', room: 'mcdonalds', name: nameOf("McDonald's"), area: "McDonald's", isKnown: true, haunt: some },
  { id: 'fiorillos', room: 'restaurant', name: nameOf('Fiorillo’s'), area: 'Fiorillo’s', haunt: some },
  { id: 'cramers', room: 'restaurant', name: nameOf("Cramer's Bagels"), doors: [{ x: 579, z: 946, faces: 'east', w: 4 }], haunt: few },
  gone('german-auto'),
  gone('collision'),
  gone('lexus'),
  gone('masco'),
  gone('joseph-george'),
  gone('att'),
  gone('city-lights'),
  { id: 'bank', room: 'bank', name: nameOf('Bank of America'), doors: [{ x: 598.27, z: 989, faces: 'north', w: 3.6 }], isKnown: true, haunt: some },
  gone('dental'),
  gone('si-bone'),
  gone('airfield'),
  { id: 'aid-downtown', room: 'aid', doors: [{ ...aidDoorOf('aid-downtown'), faces: 'south', w: 2 }] },
  { id: ALLIANCE_ID, room: 'alliance', doors: [{ ...COMMAND_DOOR, faces: 'east', w: 2 }] },
  // (The first two are where the real one has its branches, 99 East San Fernando and 55 West Santa Clara Street; the third is in a front that was let to nobody.)
  { id: 'escape-san-fernando', room: 'escape', name: nameOf('Chase'), doors: [{ x: 5243.64, z: 173.54, faces: [0.44, -0.9], w: 4.2 }], isKnown: true, haunt: some },
  { id: 'escape-santa-clara', room: 'escape', name: nameOf('Chase'), doors: [{ x: 4920.77, z: 324.11, faces: [0.89, 0.45], w: 3.2 }], isKnown: true, haunt: some },
  { id: 'escape-coleman', room: 'escape', name: nameOf('Chase'), doors: [{ x: 391.49, z: 509.61, faces: 'north', w: 3.6 }], isKnown: true, haunt: few },
]

// ── The rooms ──

/** A thing that only stands there. */
const stand = (kind: string, x: number, z: number, w: number, d: number, faces: Side = 'south'): Fixture => ({ id: `${kind}-${x}-${z}`, kind, x, z, w, d, faces })
/** One that is searched. */
const box = (kind: BoxKind, x: number, z: number, w: number, d: number, faces: Side = 'south'): Fixture => ({ ...stand(kind, x, z, w, d, faces), name: `weat.thing.${kind}`, does: 'search' })
/** What is walked over. */
const flat = (kind: string, x: number, z: number, w: number, d: number): Fixture => ({ ...stand(kind, x, z, w, d), isFlat: true })
/** Who is in charge of one of the alliance's works, before what they work with. */
const engineer = (of: NonNullable<Fixture['engineer']>, x: number, z: number, faces: Side = 'south'): Fixture => {
  const name = ({ power: 'weat.thing.engineerPower', comms: 'weat.thing.engineerComms', network: 'weat.thing.engineerNetwork', training: 'weat.thing.engineerTraining' } as const)[of]
  return { id: `engineer-${of}`, kind: `engineer-${of}`, x, z, w: 1, d: 1, faces, name, does: 'talk', giver: name, engineer: of }
}
const wall = (x: number, z: number, w: number, d: number) => ({ x, z, w, d })
const ruin = (plan: Pick<RoomPlan, 'w' | 'd' | 'door' | 'walls' | 'fixtures' | 'look'> & Partial<RoomPlan>): RoomPlan => ({ h: 3, isSafe: false, isPrivate: false, light: 'dim', ...plan })

/** (The garage, the warehouse, the office, the clinic and the store are nowhere now: kept for a place the user names.) */
export const SITE_ROOMS: Record<string, RoomPlan> = {
  aid: {
    look: 'aid', w: 25, d: 8, h: 2.8, isSafe: true, isPrivate: false, light: 'bright',
    door: { side: 'south', at: 6, w: 2 },
    walls: [wall(14, 0, 1, 5)],
    fixtures: [
      { ...stand('doctor', 5, 2, 4, 1), name: 'weat.thing.doctor', does: 'treat', giver: 'weat.thing.doctor' },
      stand('supplies', 5, 0, 4, 1),
      { ...stand('surgery', 11, 0, 1, 2), name: 'weat.thing.surgery', does: 'surgery' },
      ...[0, 3, 13].map((x) => stand('cot', x, 0, 1, 2)),
      ...[0, 2, 11, 13].map((x) => stand('cot', x, 5, 1, 2, 'north')),
      stand('drip', 1, 0, 1, 1), stand('drip', 12, 0, 1, 1), crates(9, 7, 2, 1, 'north'),
      // Past the partition: what the army took over from the stores that shut, given out for coins.
      wholeOf('stores', 'weat.thing.shelf', [shelf('stores', 'food', 'one', 15, 0, 3, 1, 'south'), shelf('stores', 'medicine', 'one', 18, 0, 2, 1, 'south'), shelf('stores', 'drink', 'one', 20, 0, 2, 1, 'south'), shelf('cooler', 'fresh', 'one', 22, 0, 3, 1, 'south')]),
      wholeOf('clothing-all', 'weat.kind.clothing', [shelf('rail', 'clothing', 'one', 16, 3, 3, 1, 'south'), shelf('folded', 'clothing', 'two', 20, 3, 2, 1, 'south'), shelf('shoes', 'clothing', 'three', 24, 2, 1, 3, 'west')]),
      { ...thing('issue', 'one', 16, 6, 4, 1, 'south'), name: 'weat.thing.supplies', does: 'shop' },
      { ...thing('fitting', 'one', 23, 6, 2, 2, 'west'), name: 'weat.thing.fittingRoom', does: 'dress' }, thing('mirror', 'one', 24, 5, 1, 1, 'west'), pallet(21, 7, 1, 1, 'north'),
    ],
  },
  // The alliance's command tent: the map they plan by in the middle; along the back what feeds the camp, what it is heard
  // by, and what the model is trained on, and in the east what links it to the network, each with its engineer.
  alliance: {
    look: 'alliance', w: 26, d: 12, h: 3, isSafe: true, isPrivate: false, light: 'bright',
    door: { side: 'south', at: 12, w: 2 },
    walls: [],
    fixtures: [
      stand('switchboard', 1, 0, 5, 1), engineer('power', 3, 2), stand('batteries', 0, 3, 1, 3, 'east'),
      stand('radios', 10, 0, 6, 1), engineer('comms', 13, 2),
      stand('racks', 19, 0, 6, 1), engineer('training', 22, 2), stand('trainingDesk', 25, 3, 1, 3, 'west'),
      stand('uplink', 25, 7, 1, 3, 'west'), engineer('network', 23, 8, 'west'),
      stand('warTable', 10, 5, 6, 3), stand('fieldDesk', 1, 9, 3, 1, 'north'), stand('fieldDesk', 5, 9, 3, 1, 'north'), stand('mapBoard', 18, 9, 3, 1, 'north'),
      stand('ammoCrates', 22, 11, 3, 1, 'north'), stand('flagStand', 9, 11, 1, 1, 'north'), stand('flagStand', 16, 11, 1, 1, 'north'), stand('stove', 0, 11, 1, 1, 'east'),
    ],
  },
  // After its own tour: the lobby with the desk in its arch and the stairs; behind the desk the records, and dispatch. To the
  // west of them the briefing room, the room reports are written in, and the cells; to the east the gym, evidence, and the
  // motor officers' garage with what they are armed with.
  police: ruin({
    look: 'police', w: 44, d: 28,
    door: { side: 'south', at: 21, w: 2 },
    walls: [
      ...[12, 31].flatMap((x) => [wall(x, 0, 1, 7), wall(x, 9, 1, 5), wall(x, 16, 1, 7), wall(x, 25, 1, 3)]),
      wall(0, 10, 5, 1), wall(7, 10, 5, 1), wall(13, 10, 8, 1), wall(23, 10, 8, 1), wall(32, 10, 5, 1), wall(39, 10, 5, 1),
      wall(0, 18, 5, 1), wall(7, 18, 5, 1), wall(13, 18, 2, 1), wall(23, 18, 3, 1), wall(28, 18, 3, 1), wall(32, 18, 5, 1), wall(39, 18, 5, 1),
      wall(3, 0, 1, 5), wall(7, 0, 1, 5), wall(11, 0, 1, 5),
    ],
    fixtures: [
      // The lobby.
      stand('reception', 15, 18, 8, 1), stand('stairs', 28, 19, 3, 4), stand('flags', 13, 20, 2, 1), stand('stanchions', 17, 21, 5, 1), stand('pillar', 15, 23, 1, 1), stand('pillar', 27, 24, 1, 1),
      stand('bench', 14, 27, 4, 1, 'north'), stand('bench', 26, 27, 4, 1, 'north'), stand('barrier', 18, 25, 2, 1), flat('papers', 24, 21, 1, 1), flat('stain', 20, 23, 2, 1),
      // Records.
      box('desk', 17, 16, 2, 1, 'north'), box('desk', 24, 14, 2, 1), stand('cabinets', 13, 11, 7, 1), stand('cabinets', 24, 11, 6, 1), stand('copier', 30, 17, 1, 1, 'west'), stand('chairDown', 20, 14, 1, 1), flat('papers', 21, 13, 1, 1), flat('papers', 27, 15, 1, 1),
      // Dispatch.
      ...[14, 18, 23, 27].map((x) => stand('console', x, 1, 3, 2)), stand('console', 15, 5, 3, 2), stand('console', 26, 5, 3, 2), stand('island', 20, 5, 4, 1), box('desk', 14, 9, 2, 1, 'north'), flat('stain', 23, 8, 2, 1), flat('papers', 19, 7, 1, 1),
      // The cells, one of them open.
      ...[0, 4, 8].flatMap((x) => [stand('cellBunk', x, 0, 3, 1), stand('cellSink', x, 3, 1, 1, 'east')]), stand('cellFront', 0, 4, 3, 1), stand('cellFront', 8, 4, 3, 1), stand('cellFront', 4, 4, 2, 1),
      stand('booking', 0, 7, 3, 1, 'north'), stand('cuffBench', 1, 9, 3, 1, 'north'), box('desk', 9, 9, 2, 1, 'north'), flat('stain', 5, 2, 1, 1),
      // Reports.
      box('desk', 1, 12, 2, 1), box('desk', 8, 12, 2, 1), stand('chargers', 8, 17, 3, 1, 'north'), stand('copier', 0, 17, 1, 1, 'north'), stand('chairDown', 4, 15, 1, 1), flat('papers', 7, 15, 1, 1),
      // Briefing.
      ...[2, 5, 8].flatMap((x) => [stand('briefTable', x, 20, 1, 3, 'west'), stand('briefTable', x, 24, 1, 3, 'west')]), stand('chairDown', 10, 26, 1, 1), flat('papers', 4, 23, 1, 1),
      // The garage and the armoury.
      box('equipment', 33, 0, 2, 1), box('equipment', 36, 0, 2, 1), box('equipment', 39, 0, 2, 1), box('locker', 43, 2, 1, 2, 'west'), box('locker', 43, 5, 1, 2, 'west'),
      ...[34, 36, 40].map((x) => stand('policeBike', x, 3, 1, 3)), stand('bikeBench', 40, 9, 3, 1, 'north'), flat('stain', 34, 8, 2, 1),
      // Evidence.
      box('evidence', 33, 11, 2, 1), box('evidence', 40, 11, 2, 1), box('evidence', 34, 17, 2, 1, 'north'), stand('evidenceTable', 40, 14, 2, 1), flat('papers', 35, 14, 1, 1),
      // The gym.
      stand('dumbbells', 43, 20, 1, 5, 'west'), stand('squatRack', 33, 19, 3, 2), stand('punchBag', 41, 26, 1, 1), stand('weightBench', 39, 21, 1, 2), stand('weightBench', 41, 21, 1, 2), box('locker', 33, 27, 2, 1, 'north'), box('locker', 36, 27, 2, 1, 'north'), box('medicine', 39, 27, 1, 1, 'north'),
    ],
  }),
  // As the chain builds them now, in the long house it has here: tables, booths and screens to order at along the
  // windows, the counter under its boards, and behind it the line, the fryers, and the window cars drive up to.
  mcdonalds: ruin({
    look: 'mcdonalds', w: 28, d: 14,
    door: { side: 'south', at: 13, w: 2 },
    walls: [wall(5, 0, 1, 6), wall(0, 6, 2, 1), wall(4, 6, 4, 1), wall(20, 6, 8, 1), wall(23, 0, 1, 3), wall(23, 5, 1, 1)],
    fixtures: [
      // The kitchen.
      box('kitchen', 7, 0, 3, 1), box('kitchen', 11, 0, 3, 1), stand('shakes', 15, 0, 1, 1), stand('drinkTower', 16, 0, 2, 1), stand('driveCounter', 19, 0, 3, 1), stand('bunRack', 6, 3, 1, 1), stand('prepLine', 9, 3, 7, 1),
      stand('orderCounter', 8, 6, 8, 1), box('till', 16, 6, 2, 1), flat('menuBoards', 9, 5, 7, 1), flat('stain', 18, 3, 2, 1),
      // The store and the cold room.
      box('coldRoom', 24, 0, 3, 1), box('shelf', 27, 2, 1, 2, 'west'), stand('cartons', 24, 5, 3, 1, 'north'),
      stand('stall', 0, 0, 2, 2), stand('stall', 2, 0, 2, 2), stand('basins', 4, 3, 1, 2, 'west'),
      // Where one eats.
      ...[7, 9, 11].map((z) => stand('booth', 0, z, 2, 2, 'east')), ...[9, 11].map((z) => stand('booth', 26, z, 2, 2, 'west')), stand('highTable', 5, 9, 4, 2),
      ...[4, 8, 18, 22].map((x) => stand('cafeTable', x, 13, 2, 1)), stand('kiosks', 16, 9, 4, 1), stand('beverages', 21, 7, 4, 1), stand('bins', 26, 7, 1, 1), stand('cafeTable', 22, 10, 2, 1), stand('tableDown', 10, 11, 2, 1), stand('chairDown', 20, 11, 1, 1),
      flat('papers', 12, 8, 1, 1), flat('stain', 3, 12, 2, 1), flat('spill', 23, 8, 2, 1),
    ],
  }),
  restaurant: ruin({
    look: 'restaurant', w: 15, d: 12,
    door: { side: 'south', at: 6, w: 2 },
    walls: [wall(0, 4, 3, 1), wall(5, 4, 10, 1)],
    fixtures: [
      box('kitchen', 5, 0, 3, 1), box('kitchen', 9, 0, 3, 1), box('coldRoom', 13, 0, 2, 1), box('shelf', 0, 0, 1, 2, 'east'),
      stand('counter', 6, 6, 5, 1), box('till', 11, 6, 1, 1),
      stand('table', 1, 8, 2, 1), stand('table', 11, 9, 2, 1), stand('tableDown', 3, 10, 2, 1), stand('chairDown', 10, 10, 1, 1),
      flat('papers', 6, 8, 1, 1), flat('stain', 8, 2, 1, 1),
    ],
  }),
  garage: ruin({
    look: 'garage', w: 18, d: 13,
    door: { side: 'south', at: 8, w: 3 },
    walls: [wall(13, 0, 1, 2), wall(13, 4, 1, 1), wall(13, 5, 5, 1)],
    fixtures: [
      stand('lift', 1, 4, 3, 5), stand('lift', 6, 3, 3, 5),
      box('tools', 1, 0, 2, 1), box('tools', 5, 0, 2, 1), box('tools', 9, 0, 2, 1), box('crate', 15, 8, 2, 2, 'west'),
      box('desk', 15, 0, 2, 1), box('locker', 17, 3, 1, 1, 'west'),
      stand('tyres', 0, 11, 2, 2), stand('tyres', 16, 12, 2, 1), flat('stain', 11, 6, 2, 2), flat('papers', 14, 3, 1, 1),
    ],
  }),
  warehouse: ruin({
    look: 'warehouse', w: 24, d: 16, h: 4,
    door: { side: 'south', at: 10, w: 3 },
    walls: [],
    fixtures: [
      ...[2, 6, 14, 18].flatMap((x) => [stand('rack', x, 2, 2, 5), stand('rack', x, 9, 2, 4)]),
      box('crate', 0, 0, 2, 2), box('crate', 10, 0, 2, 2), box('crate', 21, 0, 2, 2), box('crate', 0, 12, 2, 2, 'east'), box('crate', 22, 9, 2, 2, 'west'), box('crate', 10, 7, 2, 1),
      box('desk', 21, 14, 2, 1, 'north'), box('tools', 4, 15, 2, 1, 'north'), flat('stain', 12, 4, 2, 1),
    ],
  }),
  office: ruin({
    look: 'office', w: 16, d: 11,
    door: { side: 'south', at: 7, w: 2 },
    walls: [wall(10, 0, 1, 2), wall(10, 4, 1, 1), wall(10, 5, 6, 1)],
    fixtures: [
      box('desk', 1, 1, 2, 1), box('desk', 5, 1, 2, 1), box('desk', 1, 5, 2, 1), box('desk', 5, 5, 2, 1), box('desk', 13, 1, 2, 1),
      box('locker', 11, 0, 1, 1), stand('counter', 10, 8, 4, 1), stand('chairDown', 3, 3, 1, 1), stand('plant', 15, 10, 1, 1), stand('plant', 0, 10, 1, 1),
      box('shelf', 15, 7, 1, 2, 'west'), flat('papers', 8, 3, 1, 1), flat('papers', 4, 8, 1, 1),
    ],
  }),
  // As such a bank is fitted out now: the counter behind its clear plates right across from the way in, a high table to
  // write at, machines and armchairs to one side, rooms of glass to the other. Behind the counter, the manager and the vault.
  bank: ruin({
    look: 'bank', w: 30, d: 16,
    door: { side: 'south', at: 14, w: 2 },
    walls: [wall(7, 0, 1, 2), wall(7, 4, 1, 2), wall(6, 6, 2, 1), wall(21, 0, 1, 2), wall(21, 4, 1, 3), wall(20, 4, 1, 1), wall(22, 6, 8, 1), wall(21, 11, 1, 1)],
    fixtures: [
      // The counter, and behind it.
      box('till', 8, 4, 2, 1), stand('tellerShut', 10, 4, 2, 1), box('till', 12, 4, 2, 1), stand('tellerShut', 14, 4, 2, 1), box('till', 16, 4, 2, 1), flat('gate', 18, 4, 2, 1),
      stand('backCounter', 9, 0, 6, 1), box('locker', 16, 0, 2, 1), flat('notes', 14, 2, 2, 1),
      // The vault.
      stand('vaultDoor', 19, 1, 2, 1), box('deposit', 23, 0, 4, 1), box('deposit', 29, 1, 1, 4, 'west'), box('safe', 27, 0, 2, 1), stand('vaultTable', 24, 3, 3, 1), stand('cart', 23, 5, 2, 1, 'north'), flat('notes', 26, 4, 2, 2), flat('notes', 22, 2, 1, 2),
      // The manager's.
      stand('glassFront', 0, 6, 4, 1), stand('credenza', 0, 0, 4, 1), stand('deskChair', 3, 1, 1, 1), box('desk', 2, 2, 3, 1), stand('guestChair', 2, 4, 1, 1, 'north'), stand('chairDown', 5, 4, 1, 1), stand('pot', 6, 0, 1, 1), flat('papers', 5, 2, 1, 1),
      // The hall.
      stand('rails', 8, 7, 7, 1), stand('railDown', 16, 7, 1, 1), stand('highTable', 10, 9, 4, 2),
      stand('machines', 7, 12, 5, 1), flat('notes', 9, 13, 2, 2), stand('welcome', 17, 11, 2, 1), stand('bags', 17, 15, 3, 1, 'north'), stand('barrier', 11, 15, 2, 1),
      flat('rug', 1, 9, 5, 4), stand('armchair', 1, 9, 1, 1, 'east'), stand('armchair', 1, 11, 1, 1, 'east'), stand('armchair', 5, 9, 1, 1, 'west'), stand('loungeTable', 3, 10, 1, 1), stand('armchair', 4, 12, 1, 1, 'north'), stand('pot', 0, 7, 1, 1), stand('pot', 20, 15, 1, 1), flat('papers', 16, 9, 1, 1), flat('stain', 18, 13, 2, 1),
      // The rooms of glass.
      stand('glassFront', 21, 7, 1, 2, 'west'), stand('meeting', 23, 8, 4, 2), stand('pot', 29, 7, 1, 1), flat('papers', 28, 9, 1, 1),
      stand('glassFront', 22, 11, 8, 1), stand('glassFront', 21, 14, 1, 2, 'west'), box('desk', 26, 12, 1, 3, 'west'), stand('deskChair', 27, 13, 1, 1, 'west'), stand('guestChair', 24, 13, 1, 1, 'east'), stand('guestChair', 24, 15, 1, 1, 'north'), stand('credenza', 29, 12, 1, 4, 'west'),
    ],
  }),
  // Three of these, all alike, as such branches are: machines at one's elbow come in, bankers in their stalls past them,
  // the round door of the vault right ahead, the counter under its blue band, and armchairs before it.
  escape: ruin({
    look: 'escape', w: 25, d: 14,
    door: { side: 'south', at: 5, w: 2 },
    walls: [wall(7, 0, 1, 4), wall(8, 3, 2, 1), wall(13, 3, 2, 1), wall(15, 0, 1, 4)],
    fixtures: [
      // The counter, and behind it.
      box('till', 18, 4, 2, 1), stand('tellerShut', 20, 4, 2, 1), box('till', 22, 4, 2, 1), stand('counterEnd', 24, 4, 1, 1), flat('band', 18, 4, 7, 1), stand('backCounter', 17, 0, 5, 1), stand('cart', 23, 0, 2, 1), flat('notes', 20, 2, 2, 1),
      // The vault.
      flat('vaultRing', 10, 3, 3, 1), stand('vaultDoor', 13, 4, 2, 2), box('deposit', 8, 0, 5, 1), box('safe', 13, 0, 2, 1), flat('notes', 10, 1, 3, 2), flat('notes', 11, 5, 1, 1),
      // The bankers' stalls.
      box('desk', 1, 1, 2, 1), stand('deskChair', 1, 0, 1, 1), stand('guestChair', 1, 2, 1, 1, 'north'), stand('podWall', 0, 3, 4, 1), box('desk', 1, 5, 2, 1), stand('deskChair', 2, 4, 1, 1), stand('chairDown', 3, 6, 1, 1), stand('podWall', 0, 7, 4, 1), flat('papers', 3, 1, 1, 1), flat('papers', 4, 5, 1, 1),
      // The hall.
      stand('machines', 0, 9, 1, 4, 'east'), flat('notes', 1, 11, 2, 2), stand('greeter', 9, 9, 3, 2), stand('slipDesk', 8, 6, 2, 1), stand('rates', 14, 8, 1, 1), stand('rails', 17, 6, 5, 1), stand('railDown', 23, 6, 1, 1),
      flat('rug', 16, 8, 7, 5), stand('ovalTable', 18, 10, 3, 1), stand('clubChair', 17, 9, 1, 1, 'east'), stand('clubChair', 19, 8, 1, 1), stand('clubChair', 21, 9, 1, 1, 'west'), stand('clubChair', 18, 12, 1, 1, 'north'), stand('chairOver', 21, 12, 1, 1),
      stand('planter', 24, 8, 1, 3, 'west'), stand('planter', 13, 13, 3, 1, 'north'), stand('barrier', 8, 13, 2, 1, 'north'), flat('stain', 12, 7, 2, 1), flat('papers', 15, 11, 1, 1),
    ],
  }),
  clinic: ruin({
    look: 'clinic', w: 14, d: 10,
    door: { side: 'south', at: 6, w: 2 },
    walls: [wall(0, 4, 2, 1), wall(4, 4, 6, 1), wall(12, 4, 2, 1), wall(6, 0, 1, 4)],
    fixtures: [
      box('medicine', 1, 0, 2, 1), box('medicine', 12, 0, 2, 1), box('medicine', 8, 0, 2, 1), stand('examBed', 4, 1, 1, 2), stand('examBed', 11, 1, 1, 2),
      box('desk', 5, 6, 2, 1), stand('counter', 7, 6, 3, 1), stand('bench', 0, 8, 1, 2, 'east'), stand('bench', 13, 7, 1, 2, 'west'), stand('chairDown', 10, 8, 1, 1), flat('papers', 3, 7, 1, 1), flat('stain', 8, 2, 1, 1),
    ],
  }),
  store: ruin({
    look: 'store', w: 16, d: 12,
    door: { side: 'south', at: 7, w: 2 },
    walls: [wall(0, 2, 6, 1), wall(8, 2, 8, 1)],
    fixtures: [
      box('crate', 0, 0, 2, 1), box('locker', 13, 0, 2, 1),
      box('shelf', 2, 4, 1, 4, 'east'), box('shelf', 5, 4, 1, 4, 'west'), stand('shelfDown', 10, 4, 1, 4), box('shelf', 13, 4, 1, 4, 'west'),
      stand('counter', 11, 10, 3, 1), box('till', 14, 10, 1, 1), box('medicine', 8, 3, 1, 1), flat('papers', 7, 7, 1, 1), flat('stain', 8, 6, 1, 1),
    ],
  }),
}
