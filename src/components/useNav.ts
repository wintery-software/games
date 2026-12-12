import { useEffect } from 'react'

import { go } from '@/components/nav'
import { uiSound } from '@/components/uiSound'

// Console-style navigation: arrows (or a gamepad's d-pad and stick) move focus between
// [data-nav] elements, Enter / A opens, Escape / B goes back. `on`: only the screen in front listens
// (the menus are kept, out of sight, after they are left: see App).
export function useNav(back?: string, on = true) {
  useEffect(() => {
    if (!on) return
    // (Not a screen still being made out of sight: see App.)
    const items = () => [...document.querySelectorAll<HTMLElement>('[data-nav]')].filter((el) => el.offsetParent !== null && !el.closest('[inert]'))
    const move = (dir: number) => {
      const list = items()
      if (!list.length) return
      const i = list.indexOf(document.activeElement as HTMLElement)
      const next = i === -1 ? list[0] : list[(i + dir + list.length) % list.length]
      if (next !== document.activeElement) uiSound('move')
      next.focus({ preventScroll: false })
    }
    const goBack = () => {
      if (back) go(back)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey) return
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
        e.preventDefault()
        move(1)
      } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
        e.preventDefault()
        move(-1)
      } else if (e.key === 'Escape' || e.key === 'Backspace') {
        goBack()
      }
    }
    window.addEventListener('keydown', onKey)

    // Gamepad: polled only while one is connected.
    let raf = 0
    let held: Record<string, boolean> = {}
    let lastAxis = 0
    const poll = () => {
      raf = requestAnimationFrame(poll)
      const pad = navigator.getGamepads?.().find(Boolean)
      if (!pad) return
      const press = (key: string, on: boolean, fn: () => void) => {
        if (on && !held[key]) fn()
        held[key] = on
      }
      const b = (i: number) => !!pad.buttons[i]?.pressed
      press('right', b(15) || b(13), () => move(1))
      press('left', b(14) || b(12), () => move(-1))
      press('a', b(0), () => (document.activeElement as HTMLElement | null)?.click())
      press('b', b(1), goBack)
      const ax = pad.axes[0] ?? 0
      const now = performance.now()
      if (Math.abs(ax) > 0.6 && now - lastAxis > 280) {
        lastAxis = now
        move(ax > 0 ? 1 : -1)
      }
    }
    const onPad = () => {
      cancelAnimationFrame(raf)
      held = {}
      raf = requestAnimationFrame(poll)
    }
    window.addEventListener('gamepadconnected', onPad)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('gamepadconnected', onPad)
      cancelAnimationFrame(raf)
    }
  }, [back, on])
}
