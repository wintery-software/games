// What goes wrong with no one told: the errors of the pages (components/pageErrors.ts) and of the server that nothing
// caught (worker/errors.ts). They are kept with nothing of who met them: what an error says may have in it what a player
// typed, who they are or where they stood, and that is taken out before it is written anywhere.

/** `place`: the page's address, or what of the server it was. `stack`: a line for each frame, the innermost first. */
export type Problem = { side: 'server' | 'browser'; place: string; text: string; stack: string }

export const [PROBLEM_TEXT_MOST, PROBLEM_FRAMES_MOST] = [300, 12]
/** The most that may be sent of one, before any of it is taken out. */
export const PROBLEM_BYTES_MOST = 16_384
/** Stands for what was taken out. */
export const TAKEN_OUT = '‹…›'

const EMAIL = /[\w.+-]+@[\w-]+(\.[\w-]+)+/g
const URL_MORE = /(\bhttps?:\/\/[^\s?#"'`)]+)[?#][^\s"'`)]*/g
/** Ids, keys and the like: long, with a digit in them. */
const TOKEN = /\b(?=[\w-]*\d)[\w-]{16,}/g
const QUOTED = /"[^"\n]*"|'[^'\n]*'|`[^`\n]*`|“[^”\n]*”|「[^」\n]*」/g
const NAME = /^.[A-Za-z_$][\w$.]{0,39}.$/
/** What a page was told and could not read is quoted in the error. */
const QUOTES_WHAT_IT_READ = /is not valid JSON|JSON\.parse|in JSON at/
/** (Digits within a name are the name's.) */
const NUMBER = /(?<![\w$])-?\d+(\.\d+)?(e[+-]?\d+)?/gi

/** What an error says, without what may be a player's. `names`: what players here are called. */
export function redacted(text: string, names: readonly string[] = []): string {
  const all = names.filter(Boolean).toSorted((a, b) => b.length - a.length)
  return all
    .reduce((s, name) => s.replaceAll(name, TAKEN_OUT), text)
    .replace(EMAIL, TAKEN_OUT)
    .replace(URL_MORE, '$1')
    .replace(TOKEN, TAKEN_OUT)
    .replace(QUOTED, (q) => (NAME.test(q) && !QUOTES_WHAT_IT_READ.test(text) ? q : `${q[0]}${TAKEN_OUT}${q.at(-1)}`))
    .replace(NUMBER, '#')
    .slice(0, PROBLEM_TEXT_MOST)
}

/** `    at name (file:1:2)`, `    at file:1:2` (V8); `name@file:1:2` (Safari, Firefox). */
const FRAME = /^\s*(?:at (?:async )?(?:(.*?) \()?|(.*?)@)((?:https?|file):\/\/\S+?|\/?[\w./-]+?):(\d+):(\d+)\)?\s*$/
/** The frames of a stack, each `name (file:line:column)`, the file by its name alone. What the stack says besides is left out. */
export function framesOf(stack: unknown): string[] {
  if (typeof stack !== 'string') return []
  return stack
    .split('\n')
    .flatMap((line) => {
      const [, v8, other, file, row, column] = FRAME.exec(line.slice(0, 1000)) ?? []
      if (!file) return []
      const name = (v8 ?? other ?? '').replace(/[^\w$.<>[\] #]/g, '').slice(0, 80)
      return [`${name || '<anonymous>'} (${file.replace(/[?#].*$/, '').split('/').at(-1)}:${row}:${column})`]
    })
    .slice(0, PROBLEM_FRAMES_MOST)
}

/** A page's address, without what may say which room or whose: only words. */
export const placeOf = (path: string) => path.split(/[?#]/)[0].split('/').map((s) => (/^[a-z][a-z-]{0,30}$/.test(s) || !s ? s : TAKEN_OUT)).join('/').slice(0, 80)

/** By which an error is known again, in a later build too: where it was and what it says, not where in the built file. */
export function idOf({ side, place, text }: Problem) {
  const of = `${place}\n${text}`
  // (cyrb53, by bryc: no secret, only a short name.)
  let [a, b] = [0xdeadbeef, 0x41c6ce57]
  for (let i = 0; i < of.length; i++) {
    a = Math.imul(a ^ of.charCodeAt(i), 2654435761)
    b = Math.imul(b ^ of.charCodeAt(i), 1597334677)
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909)
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909)
  return `${side}-${(4294967296 * (2097151 & b) + (a >>> 0)).toString(36)}`
}

/** What is thrown, as it says itself. */
export const saidBy = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e))
export const problemOf = (side: Problem['side'], place: string, e: unknown): Problem => ({ side, place, text: redacted(saidBy(e)), stack: framesOf((e as Error | null)?.stack).join('\n') })
