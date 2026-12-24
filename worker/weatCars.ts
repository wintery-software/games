// What the cars of Weat are called (src/weat/carNames.ts), as edited on its admin page: /api/weat/cars (weatEdits.ts).
// Once an edit is kept the world hears of it, and tells every page in it: they are called so from then on.

import { CAR_NAME_DEFAULTS, type CarNameEdits, carNameEditsOf } from '../src/weat/carNames'
import { FIRST_AREA } from '../src/weat/grid'
import type { AdminEnv } from './admin'
import type { User } from './auth'
import type { WeatArea } from './weat'
import { handleEdited, readEdited, type Edited } from './weatEdits'

const CARS: Edited<CarNameEdits> = { what: 'cars', of: carNameEditsOf, read: (v) => carNameEditsOf(v, true), defaults: CAR_NAME_DEFAULTS }

export const carNameEditsKept = async (db: D1Database): Promise<CarNameEdits> => (await readEdited(db, CARS)).value ?? {}

/** The cars' answer to `request`, or null if it is not theirs. */
export const handleWeatCars = (request: Request, env: AdminEnv & { WEAT_AREAS: DurableObjectNamespace<WeatArea> }, user: User) =>
  handleEdited(request, env, user, CARS, () => env.WEAT_AREAS.getByName(FIRST_AREA).carsEdited())
