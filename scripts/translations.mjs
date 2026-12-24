// What the languages other than Chinese and English have not yet (src/i18n):
//
//   npm run translations             each message one of them lacks, or whose Chinese or English was changed since, with both
//   npm run translations -- --done   all of those have been written or looked through: marks them so (src/i18n/translated.json)
//
// Nothing waits for them: until then the page says what is missing in English (in 繁體中文: 简体中文), and what was changed as it was.

import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runnerImport } from 'vite'

const at = (path) => fileURLToPath(new URL(`../src/${path}`, import.meta.url))
const load = async (path) => (await runnerImport(at(path), { configFile: false, logLevel: 'error', resolve: { alias: { '@': at('') } } })).module
const FOLLOWING = ['zh-TW', 'ja', 'ko', 'es']

const [{ default: chinese }, { default: english }, { flat, marksOf, stateOf }] = await Promise.all(['i18n/zh-CN/index.ts', 'i18n/en/index.ts', 'i18n/translated.ts'].map(load))
const now = marksOf(chinese, english)
const [inChinese, inEnglish] = [chinese, english].map((tree) => new Map(flat(tree)))

const lacking = new Map()
let missing = 0
for (const locale of FOLLOWING) {
  const state = stateOf((await load(`i18n/${locale}/index.ts`)).default, now)
  missing += state.missing.length
  console.log(`${locale}: ${state.missing.length} missing, ${state.changed.length} changed, ${state.gone.length} no longer there${state.gone.length ? ` (${state.gone.join(', ')})` : ''}`)
  for (const kind of ['missing', 'changed']) for (const key of state[kind]) lacking.set(key, [...(lacking.get(key) ?? []), `${locale} ${kind}`])
}
if (process.argv.includes('--done')) {
  if (missing) {
    console.error('Some are still missing: nothing marked.')
    process.exit(1)
  }
  writeFileSync(at('i18n/translated.json'), `${JSON.stringify(Object.fromEntries([...now].sort(([a], [b]) => (a < b ? -1 : 1))), null, 1)}\n`)
  console.log(`${now.size} messages marked`)
} else for (const [key, where] of lacking) console.log(`\n${key} (${where.join(', ')})\n  ${inChinese.get(key)}\n  ${inEnglish.get(key)}`)
