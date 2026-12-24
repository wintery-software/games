// The survival guide's lines in Weat (src/weat/tips.ts), as edited on its admin page: /api/weat/tips (weatEdits.ts).

import { LOCALES, type Locale } from '../src/i18n/locales'
import { type EditedTips, TIPS, tipsOf } from '../src/weat/tips'
import type { AdminEnv } from './admin'
import type { User } from './auth'
import { handleEdited } from './weatEdits'

/** In each language that was edited, how many lines are new, and how many gone (from the page's own list, where none was kept). */
const told = (kept: EditedTips | null, now: EditedTips) =>
  (Object.keys(LOCALES) as Locale[])
    .map((l) => {
      const [was, is] = [kept?.[l] ?? TIPS[l], now[l] ?? TIPS[l]]
      const more = is.filter((t) => !was.includes(t)).length
      const less = was.filter((t) => !is.includes(t)).length
      const parts = [more && `新增 ${more} 条`, less && `删除 ${less} 条`].filter(Boolean)
      return parts.length ? `${LOCALES[l]}：${parts.join('，')}` : ''
    })
    .filter(Boolean)
    .join('；') || '调整顺序'

/** The lines' answer to `request`, or null if it is not theirs. */
export const handleWeatTips = (request: Request, env: AdminEnv, user: User) => handleEdited(request, env, user, { what: 'tips', of: tipsOf, read: tipsOf, told })
