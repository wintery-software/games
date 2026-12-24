// The survival guide's lines in Weat (src/weat/tips.ts), as edited on its admin page: /api/weat/tips (weatEdits.ts).

import { TIPS, tipsOf } from '../src/weat/tips'
import type { AdminEnv } from './admin'
import type { User } from './auth'
import { handleEdited } from './weatEdits'

/** How many lines are new, and how many gone (`null`: never edited, the page's own list). */
const told = (kept: string[] | null, now: string[]) => {
  const was: readonly string[] = kept ?? TIPS
  const more = now.filter((t) => !was.includes(t)).length
  const less = was.filter((t) => !now.includes(t)).length
  return [more && `新增 ${more} 条`, less && `删除 ${less} 条`].filter(Boolean).join('，') || '调整顺序'
}

/** The lines' answer to `request`, or null if it is not theirs. */
export const handleWeatTips = (request: Request, env: AdminEnv, user: User) => handleEdited(request, env, user, { what: 'tips', of: tipsOf, told })
