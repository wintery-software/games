import { describe, expect, it } from 'vitest'

import { type FloatingWindow, Windows } from '@/components/FloatingWindow'
import { APART_PX, atShare, besideWindows, clearOf, EDGE_PX, keptOnPage, shareOf } from '@/components/windowPlace'

const PAGE = { w: 1280, h: 800 }
const SIZE = { w: 400, h: 300 }

describe('where a window stands', () => {
  it('never leaves the page', () => {
    expect(keptOnPage({ x: -500, y: -500 }, SIZE, PAGE)).toEqual({ x: EDGE_PX, y: EDGE_PX })
    expect(keptOnPage({ x: 5000, y: 5000 }, SIZE, PAGE)).toEqual({ x: 1280 - 400 - EDGE_PX, y: 800 - 300 - EDGE_PX })
  })
  it('keeps the top of one too large for the page in sight', () => {
    expect(keptOnPage({ x: 0, y: -90 }, { w: 400, h: 1000 }, PAGE).y).toBe(0)
  })
  it('is kept as a share, which holds on a page of another size', () => {
    const at = { x: 700, y: 200 }
    const share = shareOf(at, SIZE, PAGE)
    expect(atShare(share, SIZE, PAGE).x).toBeCloseTo(at.x)
    expect(atShare(share, SIZE, PAGE).y).toBeCloseTo(at.y)
    expect(atShare({ x: 1, y: 1 }, SIZE, { w: 800, h: 600 })).toEqual({ x: 800 - 400 - EDGE_PX, y: 600 - 300 - EDGE_PX })
  })
  it('does not cover one open at the same place', () => {
    const at = { x: 200, y: 100 }
    const second = clearOf(at, [at], SIZE, PAGE)
    expect(second).toEqual({ x: 200 + APART_PX, y: 100 + APART_PX })
    expect(clearOf(at, [at, second], SIZE, PAGE)).toEqual({ x: 200 + APART_PX * 2, y: 100 + APART_PX * 2 })
  })
})

describe('where the player is seen beside the windows', () => {
  const page = { w: 1440, h: 900 }
  const shop = { x: 12, y: 140, w: 920, h: 620 }
  it('is in the middle while no window is over it', () => {
    expect(besideWindows([], page)).toBe(0)
    expect(besideWindows([{ x: 12, y: 200, w: 400, h: 500 }], page)).toBe(0)
    expect(besideWindows([{ x: 500, y: 12, w: 400, h: 200 }], page)).toBe(0)
  })
  it('is beside one over it, no farther off than it must be', () => {
    expect(720 + besideWindows([shop], page)!).toBe(932 + 110)
    expect(720 + besideWindows([{ x: 508, y: 140, w: 920, h: 620 }], page)!).toBe(508 - 110)
  })
  it('is between two, and nowhere where they leave no room', () => {
    expect(720 + besideWindows([shop, { x: 1140, y: 100, w: 288, h: 700 }], page)!).toBe((932 + 1140) / 2)
    expect(besideWindows([shop, { x: 748, y: 236, w: 680, h: 428 }], page)).toBeNull()
  })
})

describe('the windows open', () => {
  const windowOf = (windows: Windows, name: string, from: FloatingWindow | null = null) => {
    const w: FloatingWindow = { name, from, close: () => windows.remove(w), keys: new Set([name]), el: null, at: null, box: null }
    windows.add(w)
    return w
  }
  const press = () => ({ target: null }) as unknown as Event

  it('has the one pressed last on top, with those opened from it', () => {
    const all = new Windows()
    const [a, b] = [windowOf(all, 'a'), windowOf(all, 'b')]
    const c = windowOf(all, 'c', a)
    all.raise(b)
    expect(all.all).toEqual([a, c, b])
    all.raise(a)
    expect(all.all).toEqual([b, a, c])
    expect(all.zOf(c)).toBeGreaterThan(all.zOf(b))
  })
  it('shuts only the one on top with one press of Escape', () => {
    const all = new Windows()
    const [a, b] = [windowOf(all, 'a'), windowOf(all, 'b')]
    const first = press()
    expect(all.isEscaped(a, first)).toBe(false)
    expect(all.isEscaped(b, first)).toBe(true)
    b.close()
    expect(all.isEscaped(a, first)).toBe(false)
    expect(all.isEscaped(a, press())).toBe(true)
  })
  it('shuts none while something must be answered, or the game has its own to shut', () => {
    const all = new Windows()
    const a = windowOf(all, 'a')
    all.alert(true)
    expect(all.isEscaped(a, press())).toBe(false)
    all.alert(false)
    all.onEscape = () => true
    expect(all.isEscaped(a, press())).toBe(false)
  })
  it('gives the keys back to the game as the game is pressed', () => {
    const all = new Windows()
    const a = windowOf(all, 'a')
    expect(all.takes('a')).toBe(true)
    all.leave()
    expect(all.takes('a')).toBe(false)
    all.raise(a)
    expect(all.takes('a')).toBe(true)
  })
  it('has one at a time on a phone, with the one it was opened from', () => {
    const all = new Windows()
    all.isOneAtATime = true
    const a = windowOf(all, 'a')
    const b = windowOf(all, 'b', a)
    expect(all.all).toEqual([a, b])
    const c = windowOf(all, 'c')
    expect(all.all).toEqual([c])
  })
})
