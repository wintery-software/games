import { expect, it } from 'vitest'

import { weightText } from '@/weat/say'

it('says what a thing weighs to the 0.1 kg, and what is lighter in one figure', () => {
  const told = [0.0035, 0.012, 0.04, 0.1, 0.5, 1.235, 3, 9.96, 21.7]
  expect(told.map(weightText)).toEqual(['0.004', '0.01', '0.04', '0.1', '0.5', '1.2', '3.0', '10.0', '21.7'])
})
