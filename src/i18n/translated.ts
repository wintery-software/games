// What the languages that follow (index.ts) lack, for scripts/translations.mjs and test/i18n.test.ts: nothing of the page.

import marks from './translated.json'

export type Tree = { readonly [k: string]: string | Tree }

/** Every message of a language, by its key. */
export const flat = (tree: Tree, at = ''): [key: string, message: string][] => Object.entries(tree).flatMap(([k, v]) => (typeof v === 'string' ? [[at + k, v] as [string, string]] : flat(v, `${at}${k}.`)))

/** A message's mark: changed with its Chinese or its English. */
export function markOf(chinese: string, english: string) {
  let h = 0x811c9dc5
  for (const c of `${chinese}\n${english}`) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193) >>> 0
  return h.toString(36)
}

/** Every message's mark, as it is now. */
export const marksOf = (chinese: Tree, english: Tree) => {
  const inEnglish = new Map(flat(english))
  return new Map(flat(chinese).map(([key, message]) => [key, markOf(message, inEnglish.get(key) ?? '')]))
}

/** The marks the messages had as they were last put into the other languages (translated.json, by `npm run translations -- --done`). */
export const TRANSLATED: Readonly<Record<string, string>> = marks

/** Of a language: what it lacks, what was changed since, and what there no longer is. */
export function stateOf(messages: Tree, now: ReadonlyMap<string, string>, translated = TRANSLATED) {
  const own = new Map(flat(messages))
  const keys = [...now.keys()]
  return { missing: keys.filter((k) => !own.has(k)), changed: keys.filter((k) => own.has(k) && translated[k] !== now.get(k)), gone: [...own.keys()].filter((k) => !now.has(k)) }
}
