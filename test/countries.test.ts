import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

import { REGIONS } from '@/shared/formats'

const FILES = readdirSync('src', { recursive: true, encoding: 'utf8' }).map((f) => `src/${f.replaceAll('\\', '/')}`).filter((f) => /\.(ts|tsx|astro)$/.test(f))
const having = (what: RegExp) => FILES.filter((f) => what.test(readFileSync(f, 'utf8'))).sort()

it('a country is written by Flag.tsx alone, which has its flag before its name', () => {
  expect(having(/type: 'region'/)).toEqual(['src/components/Flag.tsx'])
  // (The settings' rows are put in order by the names, and drawn with `OptionName`.)
  expect(having(/\bcountryName\b/)).toEqual(['src/components/Flag.tsx', 'src/components/formatRows.ts'])
  for (const f of having(/\buseFormatRows\(\)/).filter((f) => !f.endsWith('formatRows.ts'))) expect(readFileSync(f, 'utf8'), f).toContain('<OptionName')
})
it('there is a flag for every region to choose', () => {
  for (const region of REGIONS) expect(existsSync(`node_modules/flag-icons/flags/4x3/${region.slice(-2).toLowerCase()}.svg`), region).toBe(true)
})
