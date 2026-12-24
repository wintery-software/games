// What an admin decided of the buildings of Weat's map (src/weat/mapChecks.ts): /api/weat/checks (weatEdits.ts). The land
// itself is a file: it has them once it is made anew with them (scripts/weat-verdicts.mjs).

import { type Verdicts, verdictsOf } from '../src/weat/mapChecks'
import type { AdminEnv } from './admin'
import type { User } from './auth'
import { type Edited, handleEdited } from './weatEdits'

const told = (was: Verdicts | null, now: Verdicts) => {
  const changed = [...new Set([...Object.keys(was ?? {}), ...Object.keys(now)])].filter((id) => was?.[id] !== now[id])
  const count = (name: string, is: (id: string) => boolean) => {
    const n = changed.filter(is).length
    return n ? [`${name} ${n} 处`] : []
  }
  return [...count('采纳', (id) => id in now && now[id] !== false), ...count('不采纳', (id) => now[id] === false), ...count('撤回判定', (id) => !(id in now))].join('，') || '无变化'
}
const CHECKS: Edited<Verdicts> = { what: 'checks', of: verdictsOf, told }

/** The map's answer to `request`, or null if it is not its own. */
export const handleWeatChecks = (request: Request, env: AdminEnv, user: User) => handleEdited(request, env, user, CHECKS)
