import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// No colour is written out in what Weat's screen is made of (the user's rule, 2026-12-23): each is a variable of
// styles/colours.css or of shadcn's, named by what it means. The scene and what is drawn in pixels are no part of this.

const COMPONENTS = 'src/components'
const GAME = 'src/weat'
/** Every component of Weat's own, those of all games that its screen shows, and what the game itself writes on the page. */
const SHARED = ['accent.ts', 'colours.ts', 'mapIcons.ts', 'mapMarks.ts', 'Bar.tsx', 'DialogHead.tsx', 'GameBase.tsx', 'NewVersion.tsx', 'Pad.tsx', 'PanesDialog.tsx', 'RefreshPage.tsx', 'Rename.tsx', 'ReportProblem.tsx', 'SettingsPanel.tsx', 'SettingsRows.tsx', 'status.ts']
const INTERFACE = [
  ...readdirSync(COMPONENTS).filter((f) => /^(use)?weat.*\.tsx?$/i.test(f) || SHARED.includes(f)).map((f) => join(COMPONENTS, f)),
  ...['play.ts', 'ring.ts', 'style.ts'].map((f) => join(GAME, f)),
]

const HUES = 'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose'
/** A shade of Tailwind's own, as a class or its variable. */
const SHADE = new RegExp(`-(?:white|black|(?:${HUES})-\\d{2,3})(?![\\w-])`)
const WRITTEN = [SHADE, /#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})(?![\w-])/i, /(?<![\w-])(?:rgb|hsl)a?\(|(?<![\w-])(?:hwb|lab|lch|oklab|oklch)\(/, /['"`](?:white|black|gr[ae]y|red|orange|yellow|green|blue|purple|pink)['"`]/]

/** The colours written out in a file: its line, and what is on it. (What only a comment says is none.) */
const writtenIn = (code: string, forms: readonly RegExp[]) =>
  code
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ''))
    .split('\n')
    .flatMap((line, i) => {
      const said = line.replace(/(^|\s)\/\/.*$/, '')
      const found = forms.map((form) => said.match(form)?.[0]).filter(Boolean)
      return found.length ? [`${i + 1}: ${found.join(', ')}`] : []
    })

describe("the colours of Weat's interface", () => {
  it.each(INTERFACE)('%s writes none out', (file) => expect(writtenIn(readFileSync(file, 'utf8'), WRITTEN)).toEqual([]))

  it('no class in the rest of the game names a shade', () => {
    const files = readdirSync(GAME, { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'))
    expect(files.flatMap((f) => writtenIn(readFileSync(join(GAME, f), 'utf8'), [SHADE]).map((at) => `${f} ${at}`))).toEqual([])
  })

  it('one written out is found, whichever way', () => {
    for (const line of ["'text-white'", "'bg-sky-300/40'", "'bg-[#0f1720]'", "'[--lit:var(--color-sky-300)]'", "g.fillStyle = '#fff'", "'rgb(2 6 23 / 0.62)'", "color: 'red'"]) expect(writtenIn(line, WRITTEN), line).toHaveLength(1)
    for (const line of ["'text-foreground bg-highlight/40'", '// no white: text-white', "'color-mix(in oklab, var(--shade) 62%, transparent)'", 'this.stage.sky.white.value']) expect(writtenIn(line, WRITTEN), line).toEqual([])
  })

  it('every variable a canvas or a class asks for is there', () => {
    const styles = ['src/styles/colours.css', 'src/styles/global.css'].map((f) => readFileSync(f, 'utf8')).join('')
    const asked = INTERFACE.flatMap((f) => {
      const code = readFileSync(f, 'utf8')
      return [...code.matchAll(/colourOf\('([\w-]+)'\)/g), ...code.matchAll(/var\(--((?:quality|map|channel|chosen|shade|scrim|struck|stamina|foreground|popover|secondary)[\w-]*|[\w]+-edge)\)/g)].map((m) => m[1])
    })
    expect(asked.length).toBeGreaterThan(10)
    expect(asked.filter((name) => !styles.includes(`--${name}:`))).toEqual([])
  })
})
