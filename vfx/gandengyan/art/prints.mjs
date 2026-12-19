// The game's own playing cards, printed as pictures for the scenes to have them flying about (kept in the bake folder).
//
//   node vfx/gandengyan/art/prints.mjs <folder>      with the site running at BASE, and a Chrome at CDP
import { writeFileSync, mkdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { chromium } from 'playwright-core'

const ROOT = fileURLToPath(new URL('../../..', import.meta.url))
const out = process.argv[2]
mkdirSync(out, { recursive: true })
const { outputFiles } = await build({ entryPoints: [`${ROOT}src/cards/art.ts`], bundle: true, write: false, format: 'iife', globalName: '__art', alias: { '@': `${ROOT}src` }, loader: { '.svg': 'dataurl', '.webp': 'dataurl', '.png': 'dataurl' }, logLevel: 'error' })
const browser = await chromium.connectOverCDP(process.env.CDP ?? 'http://127.0.0.1:9375')
const ctx = await browser.newContext()
const page = await ctx.newPage()
await page.goto(process.env.BASE ?? 'http://localhost:4431')
await page.addScriptTag({ content: outputFiles[0].text })
const prints = await page.evaluate(async () => {
  await __art.courtsLoaded()
  await document.fonts.ready
  const W = 756
  const H = Math.round((W * __art.CARD_H) / __art.CARD_W)
  const of = (paint) => __art.canvas(W, H, paint).toDataURL('image/png')
  const deck = { back: of((g) => __art.paintBack(g, W, H)) }
  for (const suit of ['s', 'h', 'c', 'd']) for (const rank of [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]) deck[suit + rank] = of((g) => __art.paintFace(g, { rank, suit, id: 1 }, W, H))
  return deck
})
for (const [k, v] of Object.entries(prints)) writeFileSync(`${out}/${k}.png`, Buffer.from(v.split(',')[1], 'base64'))
console.log(Object.keys(prints).length)
await ctx.close()
process.exit(0)
