// The numbers the functions of Weat go by (src/weat/numbers.ts), as edited on its admin page: /api/weat/functions
// (weatEdits.ts). Once an edit is kept the world hears of it, and tells every page in it: they are so from then on.

import { editsTold } from '../src/weat/functions'
import { FIRST_AREA } from '../src/weat/grid'
import { type NumberEdits, numberEditsOf } from '../src/weat/numbers'
import type { AdminEnv } from './admin'
import type { User } from './auth'
import type { WeatArea } from './weat'
import { handleEdited, readEdited, type Edited } from './weatEdits'

const FUNCTIONS: Edited<NumberEdits> = { what: 'functions', of: numberEditsOf, read: (v) => numberEditsOf(v, true), told: (was, now) => editsTold(was ?? {}, now) || '无变化' }

export const numberEditsKept = async (db: D1Database): Promise<NumberEdits> => (await readEdited(db, FUNCTIONS)).value ?? {}

/** The functions' answer to `request`, or null if it is not theirs. */
export const handleWeatFunctions = (request: Request, env: AdminEnv & { WEAT_AREAS: DurableObjectNamespace<WeatArea> }, user: User) =>
  handleEdited(request, env, user, FUNCTIONS, () => env.WEAT_AREAS.getByName(FIRST_AREA).functionsEdited())
