// The survival guide's lines in Weat (src/weat/tips.ts), as edited on its admin page: /api/weat/tips (weatEdits.ts). The
// answer to a GET has them as they are told too: `told`, a list for each language, with those translated by now; and once
// they were edited `grumbles`, the same for whoever mutters some of them.

import { LOCALES } from '../src/i18n/locales'
import { type EditedTips, grumblesOf, OTHER_LOCALES, PAGE_TIPS, readTips, tipEditsOf, tipsOf, toldOf } from '../src/weat/tips'
import type { User } from './auth'
import { handleEdited } from './weatEdits'
import { forget, tipsNow, translationsOf } from './weatTranslation'
import { type TranslatorEnv, translatorOf } from './weatTranslator'

/** What was edited, in words: how many lines are new and how many gone, in each language, and how many are now synced, or no longer. */
function told(kept: EditedTips | null, now: EditedTips) {
  const was = kept ?? PAGE_TIPS
  const changed = (a: readonly string[], b: readonly string[]) => {
    const [more, less] = [b.filter((t) => !a.includes(t)).length, a.filter((t) => !b.includes(t)).length]
    return [more && `新增 ${more} 条`, less && `删除 ${less} 条`]
  }
  const textsOf = (tips: EditedTips) => tips.source.map((tip) => tip.text)
  const wasSynced = new Map(was.source.map((tip) => [tip.text, tip.isSynced]))
  const turned = (isSynced: boolean) => now.source.filter((tip) => tip.isSynced === isSynced && wasSynced.get(tip.text) === !isSynced).length
  const parts: [string, (string | 0)[]][] = [
    [LOCALES['zh-CN'], [...changed(textsOf(was), textsOf(now)), turned(true) && `开启同步 ${turned(true)} 条`, turned(false) && `关闭同步 ${turned(false)} 条`]],
    ...OTHER_LOCALES.map((l): [string, (string | 0)[]] => [LOCALES[l], changed(was.own[l] ?? [], now.own[l] ?? [])]),
  ]
  return parts.flatMap(([language, what]) => (what.some(Boolean) ? `${language}：${what.filter(Boolean).join('，')}` : [])).join('；') || '调整顺序'
}

/** The lines' answer to `request`, or null if it is not theirs. */
export async function handleWeatTips(request: Request, env: TranslatorEnv, user: User): Promise<Response | null> {
  const answer = await handleEdited(request, env, user, { what: 'tips', of: tipsOf, read: readTips, keep: tipEditsOf, told }, async () => {
    await forget(env.DB, await tipsNow(env.DB))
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
