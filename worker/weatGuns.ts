// The guns' numbers in Weat (src/weat/gunEdits.ts), as edited on its admin page: /api/weat/guns (weatEdits.ts). Once an
// edit is kept the world hears of it, and tells every page in it: they are so from then on.

import { FIRST_AREA } from '../src/weat/grid'
import { GUN_DEFAULTS, gunEditsOf, type GunEdits } from '../src/weat/gunEdits'
import type { AdminEnv } from './admin'
import type { User } from './auth'
import type { WeatArea } from './weat'
import { handleEdited, readEdited, type Edited } from './weatEdits'

const GUNS: Edited<GunEdits> = { what: 'guns', of: gunEditsOf, read: (v) => gunEditsOf(v, true), defaults: GUN_DEFAULTS }

export const gunEditsKept = async (db: D1Database): Promise<GunEdits> => (await readEdited(db, GUNS)).value ?? {}

/** The guns' answer to `request`, or null if it is not theirs. */
export const handleWeatGuns = (request: Request, env: AdminEnv & { WEAT_AREAS: DurableObjectNamespace<WeatArea> }, user: User) =>
  handleEdited(request, env, user, GUNS, () => env.WEAT_AREAS.getByName(FIRST_AREA).gunsEdited())
