import { describe, expect, it } from 'vitest'

import { shineOn, STRIKES_S, type Shine } from '../src/weat/risingLight'

const DT = 1 / 60
const run = (o: Shine, s: number, isProof: boolean) => {
  let k = 0
  for (let t = 0; t < s; t += DT) k = shineOn(o, isProof, DT)
  return k
}

describe('who gets up again shines', () => {
  it('not before the light meets them, most as it does, and softly from then on', () => {
    const o: Shine = { s: 0, left: 1 }
    expect(run(o, STRIKES_S - 0.03, true)).toBe(0)
    const most = run(o, 0.12, true)
    expect(most).toBeGreaterThan(0.6)
    const soft = run(o, 2.5, true)
    expect(soft).toBeGreaterThan(0.15)
    expect(soft).toBeLessThan(0.45)
  })
  it('no more once something can hurt them', () => {
    const o: Shine = { s: 0, left: 1 }
    run(o, 3, true)
    run(o, 1.5, false)
    expect(o.left).toBeLessThan(0.02)
  })
})
