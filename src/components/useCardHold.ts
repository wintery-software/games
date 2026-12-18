import { useEffect, useRef, useState } from 'react'

// A finger held still on a card of the player's hand (the card games'): after HOLD_MS its face is shown large, till
// the finger lifts. A tap, or a finger drawn across the hand, is not a hold.

/** How long a finger is held on a card for its face to be shown large (ms), and how far it may stray meanwhile (px). */
export const HOLD_MS = 420
export const HOLD_STRAY_PX = 10

/** The width a held card's face is shown at, at the most (CSS px). */
export const HELD_W_PX = 200

type Press = { id: number; x: number; y: number; timer: number; isHeld: boolean }

export function useCardHold() {
  /** The card held (its id), its face shown large. */
  const [held, setHeld] = useState<number | null>(null)
  const press = useRef<Press | null>(null)
  useEffect(() => () => clearTimeout(press.current?.timer), [])
  return {
    held,
    /** A finger down on card `id` at (x, y); `onHold` once it has been held there (to undo what the touch did). */
    down(id: number, x: number, y: number, onHold?: () => void) {
      clearTimeout(press.current?.timer)
      const p: Press = { id, x, y, timer: 0, isHeld: false }
      p.timer = window.setTimeout(() => {
        p.isHeld = true
        setHeld(id)
        onHold?.()
      }, HOLD_MS)
      press.current = p
    },
    /** The finger moved: strayed too far before the hold, it is no hold. */
    move(x: number, y: number) {
      const p = press.current
      if (p && !p.isHeld && Math.hypot(x - p.x, y - p.y) > HOLD_STRAY_PX) {
        clearTimeout(p.timer)
        press.current = null
      }
    },
    /** The finger lifted: the card it was down on and whether it was held (null: it strayed, or none). */
    up(): { id: number; isHeld: boolean } | null {
      const p = press.current
      press.current = null
      if (!p) return null
      clearTimeout(p.timer)
      if (p.isHeld) setHeld(null)
      return { id: p.id, isHeld: p.isHeld }
    },
  }
}
