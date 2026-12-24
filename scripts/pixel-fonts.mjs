// Weat's letters, made from Fusion Pixel (缝合像素字体, https://github.com/TakWolf/fusion-pixel-font, SIL Open Font License):
//   node scripts/pixel-fonts.mjs <folder>
// `folder` holds the release's proportional `ttf.woff2` files of 8, 10 and 12 px, unpacked each into a folder of its size
// (`12/fusion-pixel-12px-proportional-zh_hans.ttf.woff2`), and an npm folder `pkg` with `fontkit` and `subset-font`.
//
// It writes src/styles/fonts/pixel and src/styles/pixelFonts.css. In the 12 px letters, what is read in, a character
// is looked for in three places (pixelText.css): a small file of all that is written in the language's messages, there
// before the game is; one of the rest of the common Chinese characters, fetched as the first of them is met, in what a
// player writes; and the whole of the font, in slices by their codes. So a message with a new character shows it at
// once, whether or not this has been run since: run it again now and then, to have it in the first file.
// The 10 and 8 px letters have the first alone, and what they lack is in the 12 px ones.

import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'

const from = resolve(process.argv[2])
const require = createRequire(join(from, 'pkg/package.json'))
const fontkit = require('fontkit')
const subset = require('subset-font')

const OUT = 'src/styles/fonts/pixel'
const SIZES = [12, 10, 8]
/** Each language's letters: the font's name for them, whose messages they are to write, and, of what it alone draws, the codes. */
const LETTERS = {
  latin: { font: 'latin', locales: ['en', 'es'] },
  'zh-CN': { font: 'zh_hans', locales: ['zh-CN'] },
  'zh-TW': { font: 'zh_hant', locales: ['zh-TW'] },
  ja: { font: 'ja', locales: ['ja'] },
  ko: { font: 'ko', locales: ['ko'] },
}
/** What code and values write besides the messages. */
const ALWAYS = `${Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join('')}×÷·°©®™–—…‘’“”←↑→↓≤≥≈≠‰′″€£¥•`
/** Codes in one slice; those before the Chinese characters, letters and signs, are one together; the rare ones past the first plane, and those of no meaning of their own, are left to the system's fonts. */
const SLICE = 512
const FIRST = 0x3400
const isTaken = (c) => c < 0xd800 || (c >= 0xf900 && c <= 0xffef)

const fileOf = (size, font) => readFileSync(join(from, `${size}`, `fusion-pixel-${size}px-proportional-${font}.ttf.woff2`))
const textIn = (path) => (statSync(path).isDirectory() ? readdirSync(path).map((f) => textIn(join(path, f))).join('') : readFileSync(path, 'utf8'))
/** (The Chinese and the Japanese font have an apostrophe as wide as a character: in Orlo’s it is the Latin one's.) */
const APOSTROPHES = [0x2018, 0x2019]
const charactersOf = (font, isLatin = false) => fontkit.create(font).characterSet.filter((c) => c > 32 && (isLatin || !APOSTROPHES.includes(c)))
const hex = (c) => c.toString(16).toUpperCase()

const css = [
  '/* Written by scripts/pixel-fonts.mjs: Fusion Pixel (SIL Open Font License: fonts/pixel/OFL.txt). How it is used: pixelText.css. */',
]
let total = 0
async function write(name, font, characters, family, range) {
  const file = await subset(font, String.fromCodePoint(...characters), { targetFormat: 'woff2' })
  writeFileSync(join(OUT, `${name}.woff2`), file)
  total += file.length
  css.push(`@font-face { font-family: "${family}"; font-display: block; src: url("./fonts/pixel/${name}.woff2") format("woff2");${range ? ` unicode-range: ${range};` : ''} }`)
  return file.length
}

rmSync(OUT, { recursive: true, force: true })
mkdirSync(OUT, { recursive: true })
// (Its licence, and those of the fonts it is put together from.)
const licences = (path) => (statSync(path).isDirectory() ? readdirSync(path).flatMap((f) => licences(join(path, f))) : [path])
writeFileSync(join(OUT, 'OFL.txt'), [join(from, '12/OFL.txt'), ...licences(join(from, '12/LICENSES'))].map((f) => readFileSync(f, 'utf8').trim()).join(`\n\n${'='.repeat(80)}\n\n`) + '\n')

const tips = textIn('src/i18n/tips.ts')
const written = {}
for (const [name, { font, locales }] of Object.entries(LETTERS)) {
  // (The tips are in one file for every language: only the letters of its own are of use to one that has no Chinese.)
  const text = ALWAYS + locales.map((l) => textIn(join('src/i18n', l))).join('') + (name === 'latin' ? tips.replace(/[^\u0000-ɏ]/g, '') : name === 'ko' ? tips.replace(/[^가-힯]/g, '') : tips)
  written[name] = new Set([...text].map((c) => c.codePointAt(0)))
  for (const size of SIZES) {
    const file = fileOf(size, font)
    const has = charactersOf(file, name === 'latin').filter((c) => written[name].has(c))
    console.log(name, size, has.length, `${((await write(`${size}-${name}`, file, [32, ...has], `Pixel ${size} ${name}`)) / 1024).toFixed(1)} KB`)
  }
}

// The rest of the common characters: the first level of GB 2312, that is its rows 16 to 55, and its signs, rows 1 to 3.
const gb = new TextDecoder('gb2312')
const common = new Set()
for (let row = 1; row <= 55; row++) if (row <= 3 || row >= 16) for (let cell = 1; cell <= 94; cell++) for (const c of gb.decode(new Uint8Array([0xa0 + row, 0xa0 + cell]))) common.add(c.codePointAt(0))
const chinese = fileOf(12, 'zh_hans')
const inChinese = charactersOf(chinese)
console.log('common', ((await write('12-common', chinese, inChinese.filter((c) => common.has(c) && !written['zh-CN'].has(c)), 'Pixel 12 common')) / 1024).toFixed(1), 'KB')

// All of it. (The Korean letters are the Korean font's.)
const covers = new Set(APOSTROPHES)
const slices = new Map()
const take = (file, characters) => {
  for (const c of characters.filter(isTaken)) {
    const at = c < FIRST ? 0 : Math.floor(c / SLICE)
    const slice = slices.get(at) ?? { file, characters: [] }
    if (slice.file === file) slice.characters.push(c), covers.add(c), slices.set(at, slice)
  }
}
const korean = fileOf(12, 'ko')
take(korean, charactersOf(korean).filter((c) => c >= 0xac00 && c <= 0xd7af))
take(chinese, inChinese)
for (const [at, { file, characters }] of [...slices].sort(([a], [b]) => a - b)) await write(`12-${hex(at * SLICE).toLowerCase()}`, file, characters, 'Pixel 12', `U+${hex(at * SLICE)}-${hex((at ? (at + 1) * SLICE : FIRST) - 1)}`)

// What it has, first and last codes of each run, for test/pixelText.test.ts.
const runs = []
for (const c of [32, ...covers].sort((a, b) => a - b)) runs.length && runs.at(-1)[1] === c - 1 ? (runs.at(-1)[1] = c) : runs.push([c, c])
writeFileSync(join(OUT, 'covers.json'), `${JSON.stringify(runs.map(([a, b]) => (a === b ? hex(a) : `${hex(a)}-${hex(b)}`)).join(' '))}\n`)
writeFileSync('src/styles/pixelFonts.css', `${css.join('\n')}\n`)
console.log(slices.size, 'slices', (total / 1024).toFixed(0), 'KB in all')
