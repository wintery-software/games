// The survival guide's lines in Weat (src/weat/tips.ts), as edited on its admin page: /api/weat/tips (weatEdits.ts). The
// answer to a GET has them as they are told too: `told`, a list for each language, with those translated by now; and once
// they were edited `grumbles`, the same for whoever mutters some of them.

import { type EditedTips, grumblesOf, PAGE_TIPS, readTips, tipEditsOf, tipsOf, toldOf } from '../src/weat/tips'
import type { User } from './auth'
import { handleEdited } from './weatEdits'
import { forget, tipsNow, translationsOf } from './weatTranslation'
import { type TranslatorEnv, translatorOf } from './weatTranslator'

/** The lines' answer to `request`, or null if it is not theirs. */
export async function handleWeatTips(request: Request, env: TranslatorEnv, user: User): Promise<Response | null> {
  const answer = await handleEdited(request, env, user, { what: 'tips', of: tipsOf, read: readTips, keep: tipEditsOf, defaults: PAGE_TIPS }, async (act) => {
    await forget(env.DB, act, await tipsNow(env.DB))
    // (Whatever is new waits for the next time, which there is from now on.)
    await translatorOf(env).schedule()
  })
  if (!answer || request.method !== 'GET') return answer
  const edited = (await answer.json()) as { tips: EditedTips | null; version: number; canEdit: boolean }
  const tips = edited.tips ?? PAGE_TIPS
  const { said } = await translationsOf(env.DB, tips)
  const saidOf = (text: string) => said.get(text)
  return Response.json({ ...edited, told: toldOf(tips, saidOf), ...(edited.tips && { grumbles: grumblesOf(tips, saidOf) }) })
}
