import { expect, test } from 'vitest'

import { shortCount } from '../src/shared/devFps'

test('a count is read in three figures', () => {
  expect([0, 940, 999, 1000, 9994, 9995, 99_949, 99_950, 340_000, 999_499, 999_500, 12_340_000].map(shortCount)).toEqual(['0', '940', '999', '1.00K', '9.99K', '10.0K', '99.9K', '100K', '340K', '999K', '1.00M', '12.3M'])
})
