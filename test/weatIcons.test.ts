import { readdirSync, readFileSync } from 'node:fs'
import * as HUGEICONS from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'
import { describe, expect, it } from 'vitest'

import { PAD_BUTTONS } from '@/components/Pad'
import { WEAT_ICONS } from '@/components/weatIcons'
import { TURN_SIGNS, TURN_SIGNS_SMALL } from '@/weat/turnSigns'

const DIR = 'src/components/'
/** Weat's own screens (the back office and the dev panel are none of the players'), and what games share that is on them. */
const FILES = [...readdirSync(DIR).filter((f) => /^Weat.*\.tsx$/.test(f) && !/^Weat(Admin|Dev)/.test(f)), 'DialogHead.tsx', 'PanesDialog.tsx', 'GameBase.tsx']
/** Asked for by what Weat does not have: a room's code to share. */
const NOT_SHOWN = ['Share03Icon']

describe("Weat's icons", () => {
  it.each(FILES)('are all in squares: %s', (file) => {
    const text = readFileSync(DIR + file, 'utf8')
    const names = [...text.matchAll(/import \{([^}]*)\} from '@hugeicons\/core-free-icons'/g)].flatMap((m) => m[1].split(',').map((n) => n.trim()).filter(Boolean))
    expect(names.filter((n) => !NOT_SHOWN.includes(n) && !WEAT_ICONS.has((HUGEICONS as unknown as Record<string, IconSvgElement>)[n]))).toEqual([])
    expect(text).not.toContain('<HugeiconsIcon')
  })
  it('are there for each button of its pads', () => {
    for (const action of ['fire', 'attack', 'jump', 'reload', 'brake', 'getOut'] as const) expect(WEAT_ICONS.has(PAD_BUTTONS[action]), action).toBe(true)
  })
  it('have rows of one length', () => {
    for (const rows of [...[...WEAT_ICONS.values()].filter((i) => typeof i !== 'string'), ...Object.values(TURN_SIGNS), ...Object.values(TURN_SIGNS_SMALL)]) {
      expect(new Set(rows.map((r) => r.length)).size, rows.join('\n')).toBe(1)
      expect(rows.join('')).toMatch(/^[#o.]+$/)
    }
  })
})
