import { globSync, readFileSync } from 'node:fs'
import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser'
import { parseSync } from 'vite'
import { afterEach, expect, test, vi } from 'vitest'

import { localeNow, offerLocales, onLocale, t } from '@/i18n'
import en from '@/i18n/en'
import es from '@/i18n/es'
import ja from '@/i18n/ja'
import ko from '@/i18n/ko'
import { ALL_LOCALES, type Locale, localeFor } from '@/i18n/locales'
import { flat, marksOf, stateOf, TRANSLATED } from '@/i18n/translated'
import zhCN from '@/i18n/zh-CN'
import zhTW from '@/i18n/zh-TW'

// What the site says is in src/i18n, in every language; none of it is written in the code. (How to write it: src/i18n/index.ts.)

/** Written after the others, and nothing waits for them (`npm run translations` says what they lack). */
const FOLLOWING = { 'zh-TW': zhTW, ja, ko, es }
const HAN = /[　-〿一-鿿＀-￯]/

const SOURCE = new Map(flat(zhCN))

/** What a message is given: its values, and its tags. */
function namesIn(elements: MessageFormatElement[]): string[] {
  return elements.flatMap((e) => {
    if (e.type === TYPE.literal || e.type === TYPE.pound) return []
    if (e.type === TYPE.tag) return [`<${e.value}>`, ...namesIn(e.children)]
    if (e.type === TYPE.plural || e.type === TYPE.select) return [e.value, ...Object.values(e.options).flatMap((o) => namesIn(o.value))]
    return [e.value]
  })
}
const given = (message: string) => [...new Set(namesIn(parse(message)))].sort()

test('every message is written, and can be read', () => {
  for (const tree of [zhCN, en, ...Object.values(FOLLOWING)]) {
    for (const [key, message] of flat(tree)) {
      expect(message.trim(), key).not.toBe('')
      expect(() => parse(message), key).not.toThrow()
      // (A lone ' is itself; '' is one only where the message has a value.)
      expect(message, key).not.toContain("''")
    }
  }
})

test('English has every message, with the same values and tags', () => {
  const messages = new Map(flat(en))
  expect([...SOURCE.keys()].filter((k) => !messages.has(k)), 'missing').toEqual([])
  expect([...messages.keys()].filter((k) => !SOURCE.has(k)), 'none in Chinese').toEqual([])
  // (A value may be left out only of what is chosen by it: the count of `one`.)
  for (const [key, message] of messages) expect(given(message), key).toEqual(given(SOURCE.get(key)!))
})

test.each(Object.entries(FOLLOWING))('%s has the same values and tags in what was not changed since', (_, tree) => {
  const now = marksOf(zhCN, en)
  for (const [key, message] of flat(tree)) if (TRANSLATED[key] === now.get(key)) expect(given(message), key).toEqual(given(SOURCE.get(key)!))
})

test('what a language lacks, what was changed since, and what is no longer there', () => {
  const now = marksOf({ a: '甲', b: { c: '乙', d: '丙' } }, { a: 'A', b: { c: 'B', d: 'C' } })
  const was = marksOf({ a: '甲', b: { c: '乙' } }, { a: 'A', b: { c: 'Bee' } })
  expect(stateOf({ a: 'あ', b: { c: 'い' }, e: 'う' }, now, Object.fromEntries(was))).toEqual({ missing: ['b.d'], changed: ['b.c'], gone: ['e'] })
})

test('English has no Chinese in it', () => {
  expect(flat(en).filter(([, m]) => HAN.test(m))).toEqual([])
})

test("a player's language is the first of the browser's that there is", () => {
  const both = ['zh-CN', 'en'] as const
  expect(localeFor(['zh-TW', 'en'], both)).toBe('zh-CN')
  expect(localeFor(['en-GB', 'zh-CN'], both)).toBe('en')
  expect(localeFor(['fr', 'zh'], both)).toBe('zh-CN')
  expect(localeFor(['ja'], both)).toBe('en')
  expect(localeFor(['en'], ['zh-CN'])).toBe('zh-CN')
  expect(localeFor([], both)).toBe('zh-CN')
  for (const [wanted, is] of [['zh', 'zh-CN'], ['zh-Hans-HK', 'zh-CN'], ['zh-SG', 'zh-CN'], ['zh-TW', 'zh-TW'], ['zh-HK', 'zh-TW'], ['zh-Hant', 'zh-TW'], ['zh-Hant-US', 'zh-TW'], ['ja-JP', 'ja'], ['ko', 'ko'], ['es-419', 'es'], ['fr', 'en']] as const) expect(localeFor([wanted], ALL_LOCALES), wanted).toBe(is)
})

afterEach(() => vi.unstubAllGlobals())

test('a language is fetched as it is chosen, and what it lacks, or cannot say, is said in its stand-in', async () => {
  const comesUp = (wanted: string) => {
    vi.stubGlobal('navigator', { languages: [wanted] })
    vi.stubGlobal('document', { documentElement: {} })
    vi.stubGlobal('location', { search: '' })
    vi.stubGlobal('localStorage', { getItem: () => null })
    const here = new Promise<void>((done) => {
      const end = onLocale(() => localeNow() === wanted && (end(), done()))
    })
    offerLocales(ALL_LOCALES)
    return here
  }
  const lacks = async (locale: Locale, cannot: string) => {
    vi.doMock(`@/i18n/${locale}`, () => ({ default: { shared: { do: { close: 'x' }, settings: { title: cannot } } } }))
    await comesUp(locale)
    expect(t('shared.do.close')).toBe('x')
    return [t('shared.do.back'), t('shared.settings.title')]
  }
  const own = comesUp('ko')
  // (The page has only just been opened.)
  expect(localeNow()).toBe('en')
  await own
  expect([t('shared.do.close'), document.documentElement.lang]).toEqual([ko.shared.do.close, 'ko'])
  expect(await lacks('ja', '{of}')).toEqual([en.shared.do.back, en.shared.settings.title])
  expect(await lacks('zh-TW', '{of}')).toEqual([zhCN.shared.do.back, zhCN.shared.settings.title])
  expect(t.has('weat.gear.knife')).toBe(true)
  await comesUp('en')
})

// ---- No text in the code ----

/** The parts every game shows that are in every language. */
const SHARED = ['DialogHead', 'GameBase', 'NewVersion', 'Pad', 'PanesDialog', 'RefreshPage', 'Rename', 'ReportProblem', 'SettingsPanel', 'SettingsRows', 'SignIn', 'TextEntry', 'accountForm', 'share', 'status'].map((f) => `src/components/${f}`)
/** For those who make the game, not players: in Chinese only. */
const TOOLS = ['src/components/WeatDev.tsx', ...globSync('src/components/Weat{Arm,CameraPreview,Gun}*.tsx'), 'src/components/WeatPreview.tsx', ...globSync('src/components/WeatAdmin*.tsx'), 'src/weat/assets.ts', 'src/weat/auditText.ts', 'src/weat/economyFields.ts', 'src/weat/iconList.ts', 'src/weat/mapChecks.ts', 'src/weat/market.ts', 'src/weat/gunEdits.ts', 'src/weat/luckPolicy.ts', 'src/weat/repairs.ts', 'src/weat/tuning.ts', ...globSync('src/weat/functions/*.ts')]
/** What is built, and the code that builds it: in Chinese only for as long as none of it is in the game (src/weat/day.ts, `RULES`). */
const BUILDING = ['hotbar', 'kinds', 'machine', 'sandbox', 'script', 'stoneWords'].map((f) => `src/weat/${f}.ts`)
/** Not yet in every language: a file goes from here once it is, and none is added. */
const NOT_YET: string[] = []

const files = () => [...globSync('src/components/Weat*.tsx'), ...globSync('src/weat/**/*.ts'), 'worker/weat.ts', ...SHARED.flatMap((f) => globSync(`${f}.ts*`))].filter((f) => ![...TOOLS, ...BUILDING].includes(f)).sort()

/** Attributes read out or shown, and names that hold what is. */
const SHOWN = new Set(['aria-label', 'label', 'title', 'placeholder', 'alt', 'name'])
/** Words that are the same in every language: units, marks, names. */
const SAME = /\b(FPS|ms|kg|m\/s|km\/h|dev|Weat|OpenStreetMap(?: contributors)?|Downtown San José)\b/g

type Node = { type: string; start: number; [k: string]: unknown }

/** Text a player would read, written in `code`: any Chinese, and on the page any words. */
function written(file: string, code: string) {
  const found: string[] = []
  const say = (at: number, text: string) => found.push(`${file}:${code.slice(0, at).split('\n').length} ${text.trim().slice(0, 60)}`)
  const hasWords = (text: string) => /[A-Za-z]{2}/.test(text.replace(SAME, ''))
  const walk = (node: unknown) => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!node || typeof node !== 'object') return
    const n = node as Node
    if (n.type === 'JSXText' && (HAN.test(n.value as string) || hasWords(n.value as string))) say(n.start, n.value as string)
    else if (n.type === 'JSXAttribute') {
      const value = n.value as Node | null
      const name = (n.name as { name?: unknown }).name
      if (value?.type === 'Literal' && typeof name === 'string' && SHOWN.has(name) && name !== 'name' && !HAN.test(value.value as string) && hasWords(value.value as string)) say(n.start, value.value as string)
    } else if (n.type === 'Literal' && typeof n.value === 'string' && HAN.test(n.value)) say(n.start, n.value)
    else if (n.type === 'TemplateElement' && HAN.test((n.value as { raw: string }).raw)) say(n.start, (n.value as { raw: string }).raw)
    for (const [k, v] of Object.entries(n)) if (k !== 'type') walk(v)
  }
  walk(parseSync(file, code).program)
  return found
}

test('no text is written in the code', () => {
  const found = files()
    .filter((f) => !NOT_YET.includes(f))
    .flatMap((f) => written(f, readFileSync(f, 'utf8')))
  expect(found, 'say it in src/i18n, in every language, and use t() (src/i18n/index.ts)').toEqual([])
})

test('what is still to be put in every language has text in it', () => {
  expect(NOT_YET.filter((f) => !written(f, readFileSync(f, 'utf8')).length), 'done: take it off the list').toEqual([])
})
