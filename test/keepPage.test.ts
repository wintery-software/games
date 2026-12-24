// Which keys refresh the page, and so do nothing while a game is on.

import { expect, test } from 'vitest'

import { isRefreshKey } from '@/shared/keepPage'

const key = (code: string, key: string, held: { ctrlKey?: boolean; metaKey?: boolean } = {}) => ({ code, key, ctrlKey: false, metaKey: false, ...held })

test('F5 and Ctrl+R are, held with Shift or typed through an input method too', () => {
  const ctrlKey = true
  for (const e of [key('F5', 'F5'), key('F5', 'F5', { ctrlKey }), key('KeyR', 'r', { ctrlKey }), key('KeyR', 'R', { ctrlKey }), key('KeyR', 'Process', { ctrlKey }), key('KeyR', 'r', { metaKey: true })]) expect(isRefreshKey(e)).toBe(true)
})
test('what is played with is not: R loads a gun, Ctrl goes with other keys', () => {
  for (const e of [key('KeyR', 'r'), key('KeyR', 'R'), key('KeyW', 'w', { ctrlKey: true }), key('Digit1', '1', { ctrlKey: true })]) expect(isRefreshKey(e)).toBe(false)
})
