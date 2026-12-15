import { type RefObject, useEffect, useRef } from 'react'

// A swipe across a screen, by a finger, a held mouse or two fingers on a trackpad: one step each. What is tapped
// is still tapped: a press is a swipe only once it has gone sideways, and then nothing under it is pressed.

/** How far a press goes before it is one way or the other (px). */
const SLOP = 10
/** A swipe: let go this far along (px), or sooner as fast as this (px/ms). */
const FAR = 56
const FAST = 0.4
/** The speed is of the last of the press (ms): held still before it is let go, it has none. */
const RECENT = 80
/** A trackpad's swipe: this far (px); and it goes on by itself after the fingers have left, till it is still this long (ms). */
const WHEEL_FAR = 50
const WHEEL_REST = 140
/** How much of the finger's way `follow` goes, and past the ends. */
const GIVE = 0.35
const GIVE_END = 0.12

/**
 * `onSwipe(dir)`: 1 for the next (the finger to the left), -1 for the one before. `can(dir)`: whether there is one
 * that way. `follow`: what goes a little of the way with the finger.
 */
export function useSwipe(root: RefObject<HTMLElement | null>, follow: RefObject<HTMLElement | null>, o: { on: boolean; can: (dir: number) => boolean; onSwipe: (dir: number) => void }) {
  const now = useRef(o)
  now.current = o
  const { on } = o

  useEffect(() => {
    const el = root.current
    if (!el || !on) return
    let press: { id: number; x: number; y: number; way: 'x' | 'y' | null; trail: { x: number; t: number }[] } | null = null
    /** The click that ends a swipe is not one. */
    let swallow = false

    const shift = (dx: number) => {
      const f = follow.current
      if (!f) return
      f.style.transition = dx ? 'none' : 'transform 300ms cubic-bezier(.2,.8,.2,1)'
      f.style.transform = dx ? `translateX(${dx}px)` : ''
    }
    /** Put back at once: what it holds is another's now, and comes in by itself. */
    const reset = () => {
      const f = follow.current
      if (f) f.style.transition = f.style.transform = ''
    }

    const down = (e: PointerEvent) => {
      swallow = false
      // (A second finger: not a swipe.)
      if (press || !e.isPrimary || e.button !== 0) return end(false)
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, way: null, trail: [{ x: e.clientX, t: e.timeStamp }] }
    }
    const move = (e: PointerEvent) => {
      if (!press || e.pointerId !== press.id) return
      const dx = e.clientX - press.x
      const dy = e.clientY - press.y
      if (!press.way) {
        if (Math.hypot(dx, dy) < SLOP) return
        press.way = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
        if (press.way === 'x') {
          // (Not pressed any more: the button under it lets go, and its click, if one still comes, is swallowed.)
          swallow = true
          el.setPointerCapture(e.pointerId)
        }
      }
      if (press.way !== 'x') return
      press.trail.push({ x: e.clientX, t: e.timeStamp })
      shift(dx * (now.current.can(dx < 0 ? 1 : -1) ? GIVE : GIVE_END))
    }
    const end = (swiped: boolean, e?: PointerEvent) => {
      const p = press
      press = null
      if (p?.way !== 'x') return
      if (swiped && e) {
        const dx = e.clientX - p.x
        const since = p.trail.find((q) => e.timeStamp - q.t <= RECENT) ?? p.trail[p.trail.length - 1]
        const speed = (e.clientX - since.x) / Math.max(16, e.timeStamp - since.t)
        const dir = dx < 0 ? 1 : -1
        // (Flung back the other way: taken back.)
        const back = Math.abs(speed) > FAST && speed < 0 !== dx < 0
        if (!back && (Math.abs(dx) > FAR || Math.abs(speed) > FAST) && now.current.can(dir)) {
          reset()
          now.current.onSwipe(dir)
          return
        }
      }
      shift(0)
    }
    const up = (e: PointerEvent) => e.pointerId === press?.id && end(true, e)
    const cancel = (e: PointerEvent) => e.pointerId === press?.id && end(false)
    const click = (e: MouseEvent) => {
      // (A key's click has no press before it: detail 0.)
      if (!swallow || e.detail === 0) return
      swallow = false
      e.preventDefault()
      e.stopPropagation()
    }

    let gone = 0
    let last = 0
    let spent = false
    const wheel = (e: WheelEvent) => {
      if (e.ctrlKey || Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return
      // (Never the browser's own way back or on.)
      e.preventDefault()
      if (e.timeStamp - last > WHEEL_REST) {
        gone = 0
        spent = false
      }
      last = e.timeStamp
      if (spent) return
      gone += e.deltaX * (e.deltaMode === 1 ? 16 : 1)
      if (Math.abs(gone) < WHEEL_FAR) return
      spent = true
      const dir = Math.sign(gone)
      if (now.current.can(dir)) now.current.onSwipe(dir)
    }

    el.addEventListener('pointerdown', down)
    el.addEventListener('pointermove', move)
    el.addEventListener('pointerup', up)
    el.addEventListener('pointercancel', cancel)
    el.addEventListener('click', click, true)
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      reset()
      el.removeEventListener('pointerdown', down)
      el.removeEventListener('pointermove', move)
      el.removeEventListener('pointerup', up)
      el.removeEventListener('pointercancel', cancel)
      el.removeEventListener('click', click, true)
      el.removeEventListener('wheel', wheel)
    }
  }, [root, follow, on])
}
