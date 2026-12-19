// Every skill card of gan deng yan at work in the card manager, as a player would have it: tapped, its 演示 played out.
//
//   node scripts/gandengyan-check-cards.mjs [--cards 混沌漩涡,frostNova] [--views up,side,desk] [--players 3] [--speeds 1,0.25] [--film]
//
// For each, at its own speed: the page makes no error; 演示 cannot be tapped while it plays and can again once it has; the
// card's own recording is heard (or its kind's, if it has none), once for each time it acts, its blow with the effect's, and
// no other effect's on top, nor any made-up tone; no picture is late. With --film, and at 0.25×: a film and a strip of it.
// Ends with 1 if anything failed. (See gandengyan-check-lib.mjs for where it runs.)

import { existsSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { arg, BASE, filmed, game, graphicsOf, isWebKit, open, OUT, paceOf, sleep } from './gandengyan-check-lib.mjs'

/** A recording's blow may be this far from the effect's (ms); a picture may be this late (ms). */
const OFF_MS = 130
const LATE_MS = 120
/** How far into a kind's recording its blow is: as actSounds.ts has it (VFX_BLOW_MS). */
const BLOW_MS = { tornado: 550, frost: 400, fire: 280, lightning: 120, shadow: 400, light: 40, curse: 180, time: 300 }

const { SKILLS } = await game('skills.ts')
const keys = Object.keys(SKILLS)
const asked = arg('cards', keys).map((c) => (SKILLS[c] ? c : keys.find((k) => SKILLS[k].name === c)) ?? c)
const views = arg('views', ['up'])
const speeds = arg('speeds', ['1'])
const players = arg('players', ['3'])
const isFilming = arg('film', false) && !isWebKit
const hasOwn = (name) => existsSync(fileURLToPath(new URL(`../public/sounds/cards/gandengyan/${name}.mp3`, import.meta.url)))

const rows = []
const isReady = () => [...document.querySelectorAll('[role=dialog] button')].some((b) => b.textContent.includes('演示') && !b.disabled)

for (const view of views) {
  const g = await open(view)
  const { page, errors } = g
  await page.goto(`${BASE}/cards/gandengyan/manager/`, { waitUntil: 'domcontentloaded' })
  await page.getByRole('button', { name: SKILLS[asked[0]].name, exact: true }).first().waitFor({ timeout: 60000 })
  console.log(`${view}: ${await graphicsOf(page)}`)
  await sleep(1500)
  for (const speed of speeds)
    for (const n of players)
      for (const key of asked) {
        const { name, vfx, kind, verb } = SKILLS[key]
        const bad = []
        errors.length = 0
        const row = { view, speed, players: n, key, name, kind: vfx.kind }
        try {
          const card = page.getByRole('button', { name, exact: true }).first()
          // (In the middle of the list: WebKit on Linux draws the glass buttons over it again in every picture, under the window too.)
          await card.evaluate((e) => e.scrollIntoView({ block: 'center' }))
          await card.click()
          await page.waitForFunction(() => window.__room?.compiled && window.__acts.length, null, { timeout: 60000 })
          const dialog = page.locator('[role=dialog]')
          const pick = (label) => dialog.getByRole('radio', { name: label, exact: true }).or(dialog.getByRole('tab', { name: label, exact: true })).first().click()
          // (The window plays it once as it opens; then as asked for.)
          await page.waitForFunction(isReady, null, { timeout: 120000 })
          await pick(`${n} 人`)
          await pick(speed === '1' ? '原速' : `${speed}×`)
          await sleep(500)
          await page.waitForFunction(isReady, null, { timeout: 120000 })
          const box = await page.locator('canvas[aria-label="干瞪眼牌桌"]').boundingBox()
          const t0 = await page.evaluate(() => {
            __sounds.length = __acts.length = __gaps.length = 0
            return performance.now()
          })
          const stop = isFilming ? await filmed(page, g.ctx, box, `${key}-${view}-${speed}x-${n}p`) : null
          await dialog.getByRole('button', { name: '演示' }).click()
          await sleep(150)
          if (await page.evaluate(isReady)) bad.push('演示 can be tapped while it plays')
          await page.waitForFunction(isReady, null, { timeout: 200000 })
          const end = await page.evaluate(() => performance.now())
          if (stop) Object.assign(row, await stop())
          row.ms = Math.round(end - t0)
          Object.assign(row, await paceOf(page, t0 + 200, end))
          const { sounds, acts } = await page.evaluate(() => ({ sounds: __sounds, acts: __acts }))
          const of = (s) => s.name.replace(/^cards\/|\.\w+$/g, '')
          row.sounds = sounds.map((s) => `${of(s)}@${Math.round(s.at - t0)}${s.cut ? '(cut)' : ''}`)
          const effects = acts.filter((a) => a.skill)
          row.effects = effects.map((a) => `${a.skill}@${Math.round(a.first - t0)}`)
          // Its sound, where its effect strikes; nobody else's.
          const isParadox = vfx.kind === 'paradox'
          const own = isParadox ? `gandengyan/${key}-book` : hasOwn(key) ? `gandengyan/${key}` : `vfx-${vfx.kind}`
          row.own = own
          const mine = effects.filter((a) => a.skill === key)
          const heard = sounds.filter((s) => of(s) === own)
          if (!acts.some((a) => a.skills?.includes(key))) bad.push('the card was never played')
          if (mine.length && heard.length !== mine.length) bad.push(`${own} heard ${heard.length}×, its effect seen ${mine.length}×`)
          if (!isParadox)
            mine.forEach((a, i) => {
              const off = heard[i] && heard[i].at + BLOW_MS[vfx.kind] - a.first
              // (Slowed down, a recording is not: its blow alone is kept with the effect's.)
              if (off && Math.abs(off) > OFF_MS && heard[i].at > a.from - 400) bad.push(`its sound is ${Math.round(off)} ms off its blow`)
            })
          const playing = new Set(effects.map((a) => a.skill))
          // (Nor is another card in it heard more often than it acts: a spell turned back by a trap, say.)
          for (const k of playing) {
            if (k === key || !hasOwn(k) || SKILLS[k].vfx.kind === 'paradox') continue
            const [seen, times] = [effects.filter((a) => a.skill === k).length, sounds.filter((s) => of(s) === `gandengyan/${k}`).length]
            if (seen !== times) bad.push(`gandengyan/${k} heard ${times}×, its effect seen ${seen}×`)
          }
          for (const s of sounds) {
            const f = of(s)
            if (s.name === 'made') bad.push('a made-up tone')
            else if (f.startsWith('vfx-') && ![...playing, key].some((k) => `vfx-${SKILLS[k].vfx.kind}` === f && !hasOwn(k))) bad.push(`${f} is nobody's here`)
            else if (f.startsWith('gandengyan/') && ![...playing, key].some((k) => f.slice(11).split('-')[0] === k)) bad.push(`${f} is nobody's here`)
            if (s.cut && s.at < end - 50) bad.push(`${f} cut short`)
          }
          if (row.longest > LATE_MS && !isFilming) bad.push(`a picture ${row.longest} ms late`)
          void kind, verb
        } catch (e) {
          bad.push(String(e.message ?? e).split('\n')[0])
        }
        bad.push(...errors)
        row.bad = [...new Set(bad)]
        rows.push(row)
        console.log(`${row.bad.length ? '✗' : '✓'} ${view} ${speed}× ${n}p ${name} (${key}, ${vfx.kind}) ${row.ms} ms, pictures ${row.median}/${row.p99}/${row.longest} ms · ${(row.sounds ?? []).join(' ')}${row.bad.length ? `\n    ${row.bad.join('\n    ')}` : ''}`)
        await page.locator('[role=dialog]').getByRole('button', { name: '关闭' }).click({ timeout: 5000 }).catch(() => {})
        await page.waitForFunction(() => !document.querySelector('canvas[aria-label="干瞪眼牌桌"]'), null, { timeout: 10000 }).catch(() => {})
        await page.evaluate(() => ((window.__room = null), (__acts.length = 0)))
        await sleep(400)
      }
  await g.done()
}
writeFileSync(`${OUT}/cards${isWebKit ? '-webkit' : ''}.json`, JSON.stringify(rows, null, 1))
const failed = rows.filter((r) => r.bad.length)
console.log(`${rows.length - failed.length} of ${rows.length} right; ${OUT}/cards${isWebKit ? '-webkit' : ''}.json`)
process.exit(failed.length ? 1 : 0)
