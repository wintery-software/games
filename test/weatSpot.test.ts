import { afterEach, describe, expect, test, vi } from 'vitest'

import { askSpot, stepsToAllow } from '@/weat/spot'

// What is made of each browser's answer when the page asks where the player is.

const browser = ({ code, state, isChrome = false, userAgent = '', maxTouchPoints = 0 }: { code?: number; state?: string; isChrome?: boolean; userAgent?: string; maxTouchPoints?: number }) =>
  vi.stubGlobal('navigator', {
    userAgent,
    maxTouchPoints,
    ...(isChrome && { userAgentData: {} }),
    geolocation: { getCurrentPosition: (ok: (p: unknown) => void, no: (e: unknown) => void) => (code ? no({ code }) : ok({ coords: { latitude: 37, longitude: -121 } })) },
    permissions: state && { query: async () => ({ state }) },
  })
afterEach(() => vi.unstubAllGlobals())

describe('where the player is', () => {
  test.each([
    ['told', {}, { lat: 37, lon: -121 }],
    ['Chrome: blocked, now or before, or in the system', { code: 1, state: 'denied', isChrome: true }, 'refused'],
    ['Chrome: its question shut with no answer', { code: 1, state: 'prompt', isChrome: true }, 'unknown'],
    ['Safari, new: refused', { code: 1, state: 'denied' }, 'refused'],
    ['Safari, older, and Firefox: refused, and still "prompt"', { code: 1, state: 'prompt' }, 'refused'],
    ['no Permissions API', { code: 1 }, 'refused'],
    ['not to be had', { code: 2, state: 'granted' }, 'unknown'],
    ['too slow', { code: 3, state: 'granted' }, 'unknown'],
  ])('%s', async (_, of, is) => {
    browser(of)
    expect(await askSpot()).toEqual(is)
  })
  test('Chrome: the time is up while its question is still open, and then the answer comes', async () => {
    browser({ isChrome: true, state: 'prompt' })
    const answers = [3, 3, 1]
    const states = ['prompt', 'prompt', 'denied']
    Object.assign(navigator, {
      geolocation: { getCurrentPosition: (_: unknown, no: (e: unknown) => void) => no({ code: answers.shift() }) },
      permissions: { query: async () => ({ state: states.shift() }) },
    })
    expect(await askSpot()).toBe('refused')
    expect(answers).toEqual([])
  })
  test('each browser has its own way to the setting', () => {
    const first = (o: Parameters<typeof browser>[0]) => (browser(o), stepsToAllow())
    expect(first({ userAgent: 'iPhone Safari' })).toBe('设置 > App > Safari 浏览器 > 位置')
    expect(first({ userAgent: 'Macintosh Safari', maxTouchPoints: 5 })).toBe('设置 > App > Safari 浏览器 > 位置')
    expect(first({ userAgent: 'iPhone CriOS' })).toBe('设置 > App > Chrome > 位置')
    expect(first({ userAgent: 'Macintosh Safari' })).toBe('Safari 浏览器 > 设置 > 网站 > 位置')
    expect(first({ userAgent: 'Android Chrome', isChrome: true })).toBe('更多 > 网站控件 > 权限 > 位置信息')
    expect(first({ userAgent: 'Windows Chrome', isChrome: true })).toBe('查看网站信息 > 网站设置 > 位置信息')
  })
})
