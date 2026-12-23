import { globSync, readFileSync } from 'node:fs'
import { parse, TYPE, type MessageFormatElement } from '@formatjs/icu-messageformat-parser'
import { parseSync } from 'vite'
import { expect, test } from 'vitest'

import en from '@/i18n/en'
import { localeFor } from '@/i18n/locales'
import zhCN from '@/i18n/zh-CN'

// What the site says is in src/i18n, in every language; none of it is written in the code. (How to write it: src/i18n/index.ts.)

const OTHERS = { en }
const HAN = /[　-〿一-鿿＀-￯]/

type Tree = { [k: string]: string | Tree }
const flat = (tree: Tree, at = ''): [string, string][] => Object.entries(tree).flatMap(([k, v]) => (typeof v === 'string' ? [[at + k, v] as [string, string]] : flat(v, `${at}${k}.`)))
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
  for (const tree of [zhCN, ...Object.values(OTHERS)]) {
    for (const [key, message] of flat(tree)) {
      expect(message.trim(), key).not.toBe('')
      expect(() => parse(message), key).not.toThrow()
      // (A lone ' is itself; '' is one only where the message has a value.)
      expect(message, key).not.toContain("''")
    }
  }
})

test.each(Object.entries(OTHERS))('%s has every message, with the same values and tags', (_, tree) => {
  const messages = new Map(flat(tree))
  expect([...SOURCE.keys()].filter((k) => !messages.has(k)), 'missing').toEqual([])
  expect([...messages.keys()].filter((k) => !SOURCE.has(k)), 'none in Chinese').toEqual([])
  // (A value may be left out only of what is chosen by it: the count of `one`.)
  for (const [key, message] of messages) expect(given(message), key).toEqual(given(SOURCE.get(key)!))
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
})

// ---- No text in the code ----

/** The parts every game shows that are in every language. */
const SHARED = ['DialogHead', 'GameBase', 'NewVersion', 'Pad', 'PanesDialog', 'RefreshPage', 'Rename', 'ReportProblem', 'SettingsPanel', 'SettingsRows', 'SignIn', 'TextEntry', 'accountForm', 'share', 'status'].map((f) => `src/components/${f}`)
/** For those who make the game, not players: in Chinese only. */
const TOOLS = ['src/components/WeatDev.tsx', 'src/components/WeatAdmin.tsx', 'src/weat/tuning.ts']
/** Not yet in every language: a file goes from here once it is, and none is added. */
const NOT_YET: string[] = [
  'src/components/Weat.tsx',
  'src/components/WeatChat.tsx',
  'src/components/WeatCodex.tsx',
  'src/components/WeatCoins.tsx',
  'src/components/WeatEffects.tsx',
  'src/components/WeatFell.tsx',
  'src/components/WeatForge.tsx',
  'src/components/WeatHome.tsx',
  'src/components/WeatLessons.tsx',
  'src/components/WeatLoading.tsx',
  'src/components/WeatMap.tsx',
  'src/components/WeatNavigation.tsx',
  'src/components/WeatPack.tsx',
  'src/components/WeatPlayer.tsx',
  'src/components/WeatRefused.tsx',
  'src/components/WeatRoom.tsx',
  'src/components/WeatShop.tsx',
  'src/components/WeatSites.tsx',
  'src/components/WeatTeam.tsx',
  'src/components/WeatWeather.tsx',
  'src/weat/affixes.ts',
  'src/weat/attributes.ts',
  'src/weat/chat.ts',
  'src/weat/cities.ts',
  'src/weat/clothes.ts',
  'src/weat/codex.ts',
  'src/weat/dishes.ts',
  'src/weat/doings.ts',
  'src/weat/effectKinds.ts',
  'src/weat/game.ts',
  'src/weat/gear.ts',
  'src/weat/groceries.ts',
  'src/weat/guns.ts',
  'src/weat/hotbar.ts',
  'src/weat/indoors.ts',
  'src/weat/kinds.ts',
  'src/weat/lessonPlay.ts',
  'src/weat/lessons.ts',
  'src/weat/loot.ts',
  'src/weat/machine.ts',
  'src/weat/medical.ts',
  'src/weat/play.ts',
  'src/weat/quality.ts',
  'src/weat/roomActs/forge.ts',
  'src/weat/roomActs/home.ts',
  'src/weat/rooms.ts',
  'src/weat/rooms/home.ts',
  'src/weat/rooms/shops.ts',
  'src/weat/rooms/sites.ts',
  'src/weat/sandbox.ts',
  'src/weat/script.ts',
  'src/weat/shopActs.ts',
  'src/weat/shops.ts',
  'src/weat/siteActs.ts',
  'src/weat/spot.ts',
  'src/weat/stats.ts',
  'src/weat/teams.ts',
  'src/weat/tips.ts',
  'src/weat/trunks.ts',
  'src/weat/weather.ts',
  'src/weat/zombies.ts',
]

const files = () => [...globSync('src/components/Weat*.tsx'), ...globSync('src/weat/**/*.ts'), 'worker/weat.ts', ...SHARED.flatMap((f) => globSync(`${f}.ts*`))].filter((f) => !TOOLS.includes(f)).sort()

/** Attributes read out or shown, and names that hold what is. */
const SHOWN = new Set(['aria-label', 'label', 'title', 'placeholder', 'alt', 'name'])
/** Words that are the same in every language: units, marks, names. */
const SAME = /\b(FPS|ms|kg|m\/s|km\/h|dev|Weat|OpenStreetMap|Downtown San José)\b/g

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
