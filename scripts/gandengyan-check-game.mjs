// Whole deals of gan deng yan against robots, as a player would have them: 开始, then 托管 plays the player's hand too.
//
//   node scripts/gandengyan-check-game.mjs [--deals 2] [--players 4] [--views up,side,desk] [--film]
//
// For each way the screen is held: the page makes no error; the deal goes on to its end, never long without a step; each
// card's own recording is heard once for each time its effect is seen, and none cut short, nor any made-up tone; no
// picture is late while a deal is on. With --film: a film and a strip of it. Ends with 1 if anything failed.
// (See gandengyan-check-lib.mjs for where it runs.)

import { existsSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { arg, BASE, filmed, game, graphicsOf, isWebKit, open, OUT, paceOf, sleep } from './gandengyan-check-lib.mjs'

/** A picture may be this late (ms); nothing new on the table for this long is a game that hangs (ms: over a turn's whole clock). */
const LATE_MS = 120
const STUCK_MS = 45000

const { SKILLS } = await game('skills.ts')
const deals = Number(arg('deals', ['2'])[0])
const players = arg('players', ['4'])[0]
const views = arg('views', ['up'])
const isFilming = arg('film', false) && !isWebKit
const ownOf = (key) => {
  if (SKILLS[key].vfx.kind === 'paradox') return `gandengyan/${key}-book`
  return existsSync(fileURLToPath(new URL(`../public/sounds/cards/gandengyan/${key}.mp3`, import.meta.url))) ? `gandengyan/${key}` : `vfx-${SKILLS[key].vfx.kind}`
}
const of = (s) => s.name.replace(/^cards\/|\.\w+$/g, '')

const rows = []
for (const view of views) {
  const g = await open(view)
  const { page, errors } = g
  await page.goto(`${BASE}/cards/gandengyan/`, { waitUntil: 'domcontentloaded' })
  const start = page.getByRole('button', { name: /^(开始|准备)/ })
  await start.first().waitFor({ timeout: 60000 })
  console.log(`${view}: ${await graphicsOf(page)}`)
  // How many play: a select on a wide screen, a round button with a menu on a narrow one.
  await page.getByRole('button', { name: /^人数/ }).or(page.getByRole('combobox')).first().click()
  await page.getByRole('menuitemradio', { name: `${players} 人` }).or(page.getByRole('option', { name: `${players} 人` })).first().click()
  await sleep(1500)
  for (let deal = 1; deal <= deals; deal++) {
    const bad = []
    const row = { view, deal }
    errors.length = 0
    await start.first().waitFor({ timeout: 60000 })
    const t0 = await page.evaluate(() => {
      __sounds.length = __acts.length = __gaps.length = 0
      return performance.now()
    })
    const box = await page.locator('canvas[aria-label="干瞪眼牌桌"]').boundingBox()
    const stop = isFilming ? await filmed(page, g.ctx, box, `game-${view}-${deal}`) : null
    await start.first().click()
    const auto = page.getByRole('button', { name: '托管' })
    await auto.waitFor({ timeout: 30000 })
    if ((await auto.getAttribute('aria-pressed')) !== 'true') await auto.click()
    for (;;) {
      await sleep(500)
      if (await start.first().isVisible()) break
      const since = await page.evaluate((t0) => performance.now() - (__acts.findLast((a) => a.kinds)?.at ?? t0), t0)
      if (since > STUCK_MS) {
        bad.push(`nothing new on the table for ${Math.round(since / 1000)} s`)
        break
      }
    }
    const end = await page.evaluate(() => performance.now())
    if (stop) Object.assign(row, await stop(48))
    Object.assign(row, { ms: Math.round(end - t0) }, await paceOf(page, t0 + 200, end))
    const { sounds, acts, late } = await page.evaluate((ms) => ({ sounds: __sounds, acts: __acts, late: __gaps.filter((g) => g[1] > ms) }), LATE_MS)
    const effects = acts.filter((a) => a.skill)
    row.cards = effects.map((a) => a.skill)
    for (const own of new Set(effects.map((a) => ownOf(a.skill)))) {
      const seen = effects.filter((a) => ownOf(a.skill) === own).length
      const heard = sounds.filter((s) => of(s) === own).length
      if (heard !== seen) bad.push(`${own} heard ${heard}×, its effect seen ${seen}×`)
    }
    for (const s of sounds) {
      if (s.name === 'made') bad.push('a made-up tone')
      if (s.cut && s.at < end - 50) bad.push(`${of(s)} cut short`)
    }
    // (What was on the table as each late picture came.)
    if (!isFilming) for (const [at, ms] of late) bad.push(`a picture ${Math.round(ms)} ms late, ${Math.round(at - t0)} ms in, after ${acts.findLast((a) => a.kinds && a.at < at)?.kinds ?? 'the start'}`)
    bad.push(...errors)
    row.bad = [...new Set(bad)]
    rows.push(row)
    console.log(`${row.bad.length ? '✗' : '✓'} ${view} deal ${deal}, ${players} at the table: ${(row.ms / 1000).toFixed(0)} s, ${acts.filter((a) => a.kinds).length} steps, pictures ${row.median}/${row.p99}/${row.longest} ms · ${row.cards.join(' ') || 'no effects'}${row.bad.length ? `\n    ${row.bad.join('\n    ')}` : ''}`)
    if (row.bad.some((b) => b.startsWith('nothing new'))) break
  }
  await g.done()
}
const report = `${OUT}/game${isWebKit ? '-webkit' : ''}.json`
writeFileSync(report, JSON.stringify(rows, null, 1))
const failed = rows.filter((r) => r.bad.length)
console.log(`${rows.length - failed.length} of ${rows.length} right; ${report}`)
process.exit(failed.length ? 1 : 0)
