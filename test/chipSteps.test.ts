import { describe, expect, it } from 'vitest'

import { atOnce } from '../src/cards/chipSteps'

const bet = { kind: 'bet' }

describe('chips told one after another', () => {
  it('go at once, the last one landed or not', () => {
    expect(atOnce([bet], undefined, [])).toBe(true)
    expect(atOnce([bet], bet, [])).toBe(true)
    expect(atOnce([{ kind: 'unbet' }, bet], bet, [])).toBe(true)
  })
  it('wait for anything else still being shown, and are followed in turn', () => {
    expect(atOnce([bet], { kind: 'settle' }, [])).toBe(false)
    expect(atOnce([bet], bet, [{ kind: 'deal' }])).toBe(false)
    expect(atOnce([bet, { kind: 'deal' }], undefined, [])).toBe(false)
  })
})
