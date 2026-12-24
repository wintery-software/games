import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

import { POINTER_KEYS, POINTERS, squaresOf } from '@/weat/pointers'

describe("Weat's pointers", () => {
  it.each(POINTER_KEYS)('%s is whole, and drawn at or right beside its point', (key) => {
    const { at, rows } = POINTERS[key]
    expect(rows.map((r) => r.length)).toEqual(Array(14).fill(14))
    expect(rows.join('')).toMatch(/^[.wdcrh]+$/)
    const [x, y] = at.map((px) => Math.floor(px / 2))
    const squares = squaresOf(key)
    if (key !== 'shut' && key !== 'open') expect(squares[y * 16 + x]).not.toBeNull()
    // The line closes round it: nothing drawn is cut off at the edge.
    expect(squares.filter((c, i) => c && c !== '#12161b' && (i % 16 === 0 || i % 16 === 15 || i < 16 || i >= 240))).toEqual([])
  })

  it.each(['plain', 'attack'] as const)('%s points with its tip', (key) => {
    const [x, y] = POINTERS[key].at.map((px) => px / 2 - 1)
    const { rows } = POINTERS[key]
    expect(rows[y][x]).toBe('w')
    expect(rows.slice(0, y).join('') + rows[y].slice(0, x)).toMatch(/^\.*$/)
  })
})

// The class alone names pictures that are not there: a page without them shows the browser's arrow.
describe('the class `weat`', () => {
  const files = readdirSync('src/components').filter((f) => f.endsWith('.tsx'))
  const givers = files.filter((f) => /className=(?:"|\{cn\(')weat[ "']|classList\.add\('weat'\)/.test(readFileSync(join('src/components', f), 'utf8')))

  it('is given by the game and by its previews', () => expect(givers).toEqual(expect.arrayContaining(['Weat.tsx', 'WeatAdminPreview.tsx', 'WeatPreview.tsx'])))
  it.each(givers)('%s: brings the pointers with it', (file) => {
    expect(readFileSync(join('src/components', file), 'utf8')).toMatch(/^ {2}useWeatPointers\(\)$/m)
  })
})

// What is pressed is a control, or says that it is pressed (`data-pressable`): by that alone global.css gives it the hand.
describe('the hand', () => {
  const COMPONENTS = 'src/components'
  // (Blackjack's table says by itself what is under the mouse; the dev panel's own handler only lets the keys go.)
  const files = readdirSync(COMPONENTS).filter((f) => f.endsWith('.tsx') && !['Blackjack.tsx', 'DevPanel.tsx'].includes(f))
  /** The page's own elements that are no control, and shadcn's rows and cards, each as it is opened, to the `>` that is in no braces. */
  const openedIn = (code: string) =>
    [...code.matchAll(/<(?:div|span|p|li|ul|ol|img|canvas|section|svg|tr|td|TableRow|TableCell|Card|Item)(?![\w-])/g)].map(({ index }) => {
      let depth = 0
      let end = index
      for (; end < code.length && (depth || code[end] !== '>'); end++) depth += code[end] === '{' ? 1 : code[end] === '}' ? -1 : 0
      return code.slice(index, end)
    })

  it.each(files)('%s: what is clicked and no control says so', (file) => {
    const clicked = openedIn(readFileSync(join(COMPONENTS, file), 'utf8')).filter((tag) => /\sonClick=/.test(tag))
    expect(clicked.filter((tag) => !/\sdata-pressable=/.test(tag))).toEqual([])
  })
})
