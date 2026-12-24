// The survival guide's lines in Weat (src/weat/tips.ts), as edited on its admin page: /api/weat/tips (weatEdits.ts).

import { tipsOf } from '../src/weat/tips'
import type { AdminEnv } from './admin'
import type { User } from './auth'
import { handleEdited } from './weatEdits'

/** The lines' answer to `request`, or null if it is not theirs. */
export const handleWeatTips = (request: Request, env: AdminEnv, user: User) => handleEdited(request, env, user, { what: 'tips', of: tipsOf, read: tipsOf })
