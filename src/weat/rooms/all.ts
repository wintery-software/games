// Every room there is behind a door of the map, and the buildings they are in. A kind of room is laid out in a file of
// its own beside this one; its look is in roomModel.ts.

import type { Place, RoomPlan } from '../rooms'
import { HOME, HOMES } from './home'
import { SHOP_PLACES, SHOP_ROOMS } from './shops'

export const ROOMS: Record<string, RoomPlan> = {
  home: HOME,
  ...SHOP_ROOMS,
}

/** (Each is known by its place in this list, too: a new one goes at the end.) */
export const PLACES: readonly Place[] = [...HOMES, ...SHOP_PLACES]

export const placeOfId = (id: string) => PLACES.find((p) => p.id === id)
export const planOf = (place: string) => ROOMS[placeOfId(place)?.room ?? '']
