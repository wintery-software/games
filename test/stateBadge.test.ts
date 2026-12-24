import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// How a thing stands is told one way on every admin screen (the user's rule, 2026-12-24): by StateBadge, in the colour of what it means.

const COMPONENTS = 'src/components'
const ADMIN = readdirSync(COMPONENTS).filter((f) => /^(Weat)?Admin.*\.tsx$|^(Reports|AuditLog)\.tsx$/.test(f))

describe('states on the admin screens', () => {
  it.each(ADMIN)('%s tells none in a badge of its own', (file) => {
    const badges = readFileSync(join(COMPONENTS, file), 'utf8').match(/<Badge\b[\s\S]*?<\/Badge>/g) ?? []
    expect(badges.filter((b) => /destructive|rounded-full|(?:bg|text)-(?:good|warning|danger|state-)/.test(b))).toEqual([])
  })

  it('every standing has its colour, for a light ground and for a dark one', () => {
    const styles = readFileSync('src/styles/colours.css', 'utf8')
    for (const is of ['done', 'going', 'waiting', 'failed', 'none']) {
      expect(styles.match(new RegExp(`--state-${is}: `, 'g')), is).toHaveLength(3)
      expect(styles).toContain(`--color-state-${is}: var(--state-${is});`)
    }
  })
})
