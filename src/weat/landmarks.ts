// What the player's map names: the buildings there is something to do in, those of a name anyone knows (rooms/all.ts), and
// what else one looks for in the town. A small business no one has heard of is not on it, though there is a room in it.

import { FACES } from './doors'
import { middleOfArea } from './places'
import type { Place } from './rooms'
import { PLACES } from './rooms/all'

/** What sort of place it is: each has an icon of its own (components/mapIcons.ts). */
export type LandmarkKind = 'home' | 'flats' | 'fuel' | 'guns' | 'alliance' | 'aid' | 'police' | 'station' | 'underpass' | 'food' | 'garage' | 'warehouse' | 'office' | 'bank' | 'clinic' | 'store' | 'shut'
/** `x`, `z`: where it is shown; `to`: where one who goes there is sent (in a building, the world finds its door: rising.ts); `rank`: the less, the sooner it is shown; `name`: its own; none where it has none, or one that differs by the language (say.ts `placeName`). */
export type Landmark = { id: string; kind: LandmarkKind; name?: string; x: number; z: number; to: { x: number; z: number }; rank: number }

/** By the room behind its door: what it is, and its rank. One of a room not told here is a shop to search. */
const KINDS: Record<string, [LandmarkKind, number]> = {
  home: ['flats', 2],
  station: ['fuel', 1],
  guns: ['guns', 1],
  alliance: ['alliance', 1],
  aid: ['aid', 1],
  police: ['police', 1],
  restaurant: ['food', 3],
  mcdonalds: ['food', 3],
  garage: ['garage', 3],
  warehouse: ['warehouse', 3],
  office: ['office', 3],
  bank: ['bank', 3],
  escape: ['bank', 3],
  clinic: ['clinic', 3],
}
/** Of these there is always a mark: one lives there, buys, is treated or finds the best there is. */
const USED: ReadonlySet<string | null> = new Set(['home', 'station', 'guns', 'alliance', 'aid', 'police'])
/** The flats' own way in, where it is not simply the door nearest to their middle: the leasing office's, on the street. */
const WAYS_IN: Record<string, { x: number; z: number }> = { orlo: { x: 542.4, z: 503 } }

/** A place told by its door alone is shown so far in from it (m): over the building, clear of a mark at the door. */
const IN = 9
function behind({ x, z, faces }: NonNullable<Place['doors']>[number]) {
  const [nx, nz] = typeof faces === 'string' ? FACES[faces] : faces
  return { x: x - nx * IN, z: z - nz * IN }
}
function landmarkOf({ id, room, name, area, doors, isShut }: Place): Landmark {
  const [kind, rank]: [LandmarkKind, number] = isShut ? ['shut', 2] : (KINDS[room ?? ''] ?? ['store', 3])
  const at = (area && middleOfArea(area)) || behind(doors![0])
  const { x, z } = WAYS_IN[id] ?? doors?.[0] ?? at
  return { id, kind, name, rank, x: at.x, z: at.z, to: { x, z } }
}
const landmark = (id: string, kind: LandmarkKind, rank: number, x: number, z: number, name?: string, to = { x, z }): Landmark => ({ id, kind, rank, x, z, to, name })

/** The first ones are shown first, where there is no room for all. */
export const LANDMARKS: readonly Landmark[] = [
  ...PLACES.flatMap((p) => (p.isKnown || USED.has(p.room) ? [landmarkOf(p)] : [])),
  // (Its house, and the platform before that.)
  landmark('station', 'station', 1, 549, 857, 'Santa Clara Caltrain Station', { x: 542.5, z: 848.5 }),
  // (The way on foot under the railway, at both its ends: scripts/weat_under.py.)
  landmark('underpass-east', 'underpass', 2, 423, 798.5),
  landmark('underpass-west', 'underpass', 2, 456.5, 852.5),
].sort((a, b) => a.rank - b.rank)

const FREE_HOMES: readonly Landmark[] = LANDMARKS.map((l): Landmark => (l.kind === 'flats' ? { ...l, kind: 'home', rank: 0 } : l)).sort((a, b) => a.rank - b.rank)
/** As one player has them: the building they live in is their home, and comes before all; who has none yet sees a home wherever they may have one. */
export const landmarksOf = (flat: string | null): readonly Landmark[] => {
  if (!flat) return FREE_HOMES
  const home = LANDMARKS.find((l) => l.id === flat)
  return home ? [{ ...home, kind: 'home', rank: 0 }, ...LANDMARKS.filter((l) => l !== home)] : LANDMARKS
}
