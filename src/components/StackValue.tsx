// What a stack of chips on a table is worth: tapped, a round of clear glass over it with the number. It stays over the
// stack as the camera moves, and goes when the stack does. (Not the kit's popover: its surface is frosted, never clear,
// and unfolds from a button, of which a stack in the picture has none. Clear glass is drawn by the scene itself, so it
// keeps with the stack frame by frame: see shared/glass3d.ts.)

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react'

import type { Stack } from '@/cards/stackTap'
import { CHIP_D } from '@/cards/art'
import { money } from '@/cards/money'
import { GlassCard } from '@/components/liquid-glass/index'
import { CLEAR_OPTICS, CLEAR_TINT } from '@/components/Pill'
import { glassMoved } from '@/shared/glass3d'

/** From the stack's top to the glass, and from the screen's edge (CSS px). */
const GAP = 10
/** The least of it there is to each side of its stack's middle, near a side of the screen (CSS px). */
const BESIDE = 20

/** A table whose stacks can be asked for: the one at a point of the page, what it is now (null: gone), and where it is on the page. */
export type StackRoom = {
  stackAtPoint: (px: number, py: number) => string | null
  stack: (key: string) => Stack | null
  onPage: (x: number, y: number, z: number) => [number, number]
  /** Called each time before the table is drawn, its camera set. */
  beforeDraw: (() => void) | null
}

/** The stack tapped, if any: `tap` shows the one at a point of the page, or puts away the one shown (true: one was touched). */
export function useStackValue(room: RefObject<StackRoom | null>) {
  const [shown, setShown] = useState<string | null>(null)
  const tap = useCallback(
    (x: number, y: number) => {
      const key = room.current?.stackAtPoint(x, y) ?? null
      setShown((was) => (was === key ? null : key))
      return key !== null
    },
    [room],
  )
  const close = useCallback(() => setShown(null), [])
  return { shown, tap, close }
}

/** `top`: where the page's own controls at the top end (CSS px): a stack too near under them has its value below it, not over it. */
export default function StackValue({ room, shown, close, top: under }: { room: RefObject<StackRoom | null>; shown: string | null; close: () => void; top: () => number }) {
  const edge = useRef(under)
  edge.current = under
  const box = useRef<HTMLDivElement>(null)
  const [value, setValue] = useState(0)

  useLayoutEffect(() => {
    const r = room.current
    if (!r || !shown) return
    const place = () => {
      const el = box.current
      const s = r.stack(shown)
      if (!s) return close()
      setValue(s.value)
      if (!el) return
      const [x, y] = r.onPage(...s.at)
      const [w, h] = [el.offsetWidth, el.offsetHeight]
      // (Clear of the screen's sides while its stack is in view, and out of view with it.)
      const most = Math.max(innerWidth - w - GAP, x + BESIDE - w)
      const left = `${Math.max(Math.min(GAP, x - BESIDE), Math.min(most, x - w / 2))}px`
      const over = y - h - GAP
      const top = `${over >= edge.current() + GAP ? over : r.onPage(s.at[0], 0, s.at[2] + CHIP_D / 2)[1] + GAP}px`
      if (left === el.style.left && top === el.style.top) return
      el.style.left = left
      el.style.top = top
      // (Placed in the very frame the table is about to draw: its glass goes there with it.)
      glassMoved()
    }
    place()
    r.beforeDraw = place
    return () => {
      r.beforeDraw = null
    }
  }, [room, shown, close, value])

  // A press anywhere but on the table (a button, a menu), or Escape, puts it away; the table's own taps are its game's (see tap).
  useEffect(() => {
    if (!shown) return
    const onPress = (e: PointerEvent) => {
      if (!(e.target instanceof HTMLCanvasElement)) close()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    addEventListener('pointerdown', onPress, true)
    addEventListener('keydown', onKey)
    return () => {
      removeEventListener('pointerdown', onPress, true)
      removeEventListener('keydown', onKey)
    }
  }, [shown, close])

  if (!shown || !value) return null
  const text = money(value)
  return (
    <div ref={box} role="status" className="pointer-events-none fixed z-10 transition-opacity duration-150 motion-reduce:transition-none starting:opacity-0">
      <GlassCard tint={CLEAR_TINT} optics={CLEAR_OPTICS} className={`flex ${text.length > 6 ? 'size-20' : text.length > 4 ? 'size-16' : 'size-14'} items-center justify-center rounded-full font-num text-[15px] font-bold`}>
        {text}
      </GlassCard>
    </div>
  )
}
