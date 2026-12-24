// What an admin decided of the buildings of Weat's map (src/weat/mapChecks.ts): /api/weat/checks (weatEdits.ts). The land
// itself is a file: it has them once it is made anew with them (scripts/weat-verdicts.mjs).

import { type Verdicts, verdictsOf } from '../src/weat/mapChecks'
import type { AdminEnv } from './admin'
import type { User } from './auth'
import { type Edited, handleEdited } from './weatEdits'

const CHECKS: Edited<Verdicts> = { what: 'checks', of: verdictsOf }

/** The map's answer to `request`, or null if it is not its own. */
export const handleWeatChecks = (request: Request, env: AdminEnv, user: User) => handleEdited(request, env, user, CHECKS)
