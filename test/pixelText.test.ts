import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import EN from '@/i18n/en'
import ES from '@/i18n/es'
import GRUMBLES from '@/i18n/grumbles.json'
import JA from '@/i18n/ja'
import KO from '@/i18n/ko'
import TIPS from '@/i18n/tips.json'
import { flat } from '@/i18n/translated'
import ZH_CN from '@/i18n/zh-CN'
import ZH_TW from '@/i18n/zh-TW'
import { DEV_SURFACE } from '@/shared/devTools'
import { textSizes } from '@/shared/pixelText'

// Weat is written in letters of squares (styles/pixelText.css): what its texts may hold, and the sizes they may have.

const CSS = readFileSync('src/styles/pixelText.css', 'utf8')
const COVERS = (JSON.parse(readFileSync('src/styles/fonts/pixel/covers.json', 'utf8')) as string).split(' ').map((run) => run.split('-').map((code) => parseInt(code, 16)))
const has = (character: string) => COVERS.some(([from, to = from]) => character.codePointAt(0)! >= from && character.codePointAt(0)! <= to)

/** What Weat's screen is made of: not its admin pages, nor what is only in the dev panel. */
const COMPONENTS = readdirSync('src/components').filter((f) => /^weat.*\.tsx$/i.test(f) && !/^Weat(Admin|Dev|Gun|Preview)/.test(f))
const SHARED = ['plain.tsx', 'DialogHead.tsx', 'FloatingWindow.tsx', 'PanesDialog.tsx', 'RefreshPage.tsx', 'Rename.tsx', 'ReportProblem.tsx', 'SettingsPanel.tsx', 'SettingsRows.tsx']
const FILES = [...[...COMPONENTS, ...SHARED].map((f) => join('src/components', f)), ...['play.ts', 'overhead.ts', 'ring.ts', 'style.ts'].map((f) => join('src/weat', f))]

describe("the letters of Weat's interface", () => {
  it('has every character its texts are written in', () => {
    const texts = [...[ZH_CN, EN, ZH_TW, JA, KO, ES].flatMap((messages) => [...flat(messages as typeof EN)].filter(([key]) => /^(weat|shared)\./.test(key)).map(([, text]) => text)), ...[...TIPS, ...Object.values(GRUMBLES).flat()].flatMap((tip) => Object.values(tip))]
    expect(texts.length).toBeGreaterThan(1000)
    const lacking = new Set(texts.flatMap((text) => [...text].filter((c) => c.trim() && !has(c))))
    expect([...lacking], 'not in the font: say it with another (- for −, > for ›)').toEqual([])
  })

  it.each(FILES)('%s writes in sizes that are there, and no sign the font lacks', (file) => {
    const code = readFileSync(file, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/.*$/gm, '')
    const sizes = new Set([...code.matchAll(/(?<=['"`\s])!?((?:[\w-]+:)*text-(?:\[[\d.]+(?:px|rem)\]|xs|sm|base|lg|xl|\dxl))(?=['"`\s/])/g)].map(([, size]) => size))
    // (The same size again on a wider screen is the first one's.)
    const unknown = [...sizes].filter((size) => !CSS.includes(`.${size.replace(/[[\]:]/g, '\\$&')}`) && !/^md:text-(sm|\[16px\])$/.test(size))
    expect(unknown).toEqual([])
    expect(code.match(/[−›]|-webkit-text-stroke/g)).toBeNull()
  })

  it("leaves out the developer's tools: the panel and the readout of the frame rate, both shadcn's own", () => {
    expect(CSS).toContain(':root.weat :not(:root.weat .shadcn, :root.weat .shadcn *)')
    expect(DEV_SURFACE.split(' ')).toContain('shadcn')
    for (const file of ['src/components/DevPanel.tsx', 'src/shared/devFps.ts']) expect(readFileSync(file, 'utf8'), file).toMatch(/lassName ?=\s*\{?`\$\{DEV_SURFACE\} /)
  })

  it('has a square of whole pixels on every screen, and sizes near those asked for', () => {
    for (const dpr of [1, 1.1, 1.25, 1.5, 1.75, 2, 2.25, 2.5, 2.625, 2.75, 3, 3.5, 4]) {
      const sizes = textSizes(dpr)
      for (const { drawn, px } of Object.values(sizes)) {
        const square = (px * dpr) / drawn
        expect(square).toBeCloseTo(Math.round(square))
        expect(px).toBeGreaterThanOrEqual(9)
      }
      expect(sizes.note.px).toBeLessThanOrEqual(sizes.read.px)
      expect(sizes.read.px).toBeLessThan(sizes.large.px)
      expect(sizes.leap.px).toBeGreaterThan(sizes.large.px * 1.3)
      expect(Math.abs(Math.log(sizes.read.px / 15))).toBeLessThan(0.25)
    }
    // A computer's at 150 %, and a phone's.
    expect(textSizes(1.5)).toMatchObject({ large: { drawn: 12, px: 24 }, read: { drawn: 12, px: 16 }, note: { drawn: 12, px: 16 }, tiny: { drawn: 8 }, key: { drawn: 10 } })
    expect(textSizes(3)).toMatchObject({ large: { drawn: 12, px: 24 }, read: { drawn: 12, px: 16 }, note: { drawn: 12, px: 12 }, tiny: { drawn: 8 }, key: { drawn: 10 } })
  })
})
