// `system`: the site's own account (migrations/0012), for what is done with no person at it. No one signs in as it
// (auth.ts, signIn), and it is no admin: it may do only what has been written for it, each a request of its own that
// asks `isSystem` (weatGifts.ts). What it does is in the audit log (audit.ts).
//
// The server's own code acts as it by its id. A script does by a key, SYSTEM_KEY, sent as `Authorization: Bearer <key>`:
// on a local server only (in .env.local there, never deployed).

import { sha256, type AuthEnv } from './auth'

export const SYSTEM_ID = '5f0c1e52-7d3a-4b8e-9c46-2a1d8e6b7f30'

export interface SystemEnv extends AuthEnv {
  SYSTEM_KEY?: string
}

/** Whether a request comes from a script that acts as `system`. */
export const isSystem = (request: Request, env: SystemEnv) => hasKey(request, env, env.SYSTEM_KEY)
/** Whether it comes with this key, on a local server. */
export async function hasKey(request: Request, env: AuthEnv, is: string | undefined) {
  if (!env.DEV_ORIGINS || !is) return false
  const key = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1]
  // (By their hashes: how long it takes tells nothing of the key.)
  return !!key && (await sha256(key)) === (await sha256(is))
}
