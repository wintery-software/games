import { useEffect, useRef } from 'react'
import { ArrowUp02Icon, RotateCcwSquareIcon, RotateCwSquareIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import type { Action } from '@/puzzles/anycube/game'
import type { Stage } from '@/puzzles/anycube/stage'

/** A hint bought: the step to make, and whether it still is the next (nothing moved or turned since). */
export type Hint = { step: Action; isOn: () => boolean }

/** How far from the head it is shown, and how far it keeps from the bars (CSS px). */
const OFF_PX = 72
const KEEP_PX = 36

/**
 * A hint shown by the head: an arrow ahead of it, the way to stroke; or above it the way to turn the view, as on the
 * turning bar. It keeps by the head as the board is framed again, until its step or another is made (`onOver`).
 */
export default function AnycubeHint({ hint, stage, insets, onOver }: { hint: Hint; stage: React.RefObject<Stage | null>; insets: () => { top: number; right: number; bottom: number; left: number }; onOver: () => void }) {
  const mark = useRef<HTMLDivElement>(null)
  const { step } = hint
  const over = useRef(onOver)
  over.current = onOver
  useEffect(() => {
    let raf = 0
    const follow = () => {
      const s = stage.current
      const el = mark.current
      const room = el?.parentElement
      if (!s || !hint.isOn()) return over.current()
      raf = requestAnimationFrame(follow)
      if (!el || !room) return
      const isTurn = step === 'left' || step === 'right'
      const at = s.wayOnScreen(isTurn ? 0 : step)
      const [dx, dy] = isTurn ? [0, -1] : [at.dx, at.dy]
      const keep = insets()
      const x = Math.max(keep.left + KEEP_PX, Math.min(room.clientWidth - keep.right - KEEP_PX, at.x * room.clientWidth + dx * OFF_PX))
      const y = Math.max(keep.top + KEEP_PX, Math.min(room.clientHeight - keep.bottom - KEEP_PX, at.y * room.clientHeight + dy * OFF_PX))
      el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) rotate(${isTurn ? 0 : Math.atan2(dy, dx) + Math.PI / 2}rad)`
      el.style.visibility = s.isStill ? 'visible' : 'hidden'
    }
    follow()
    return () => cancelAnimationFrame(raf)
  }, [hint])
  return (
    <div
      ref={mark}
      role="img"
      aria-label={step === 'right' ? '提示：向左转' : step === 'left' ? '提示：向右转' : '提示：往箭头方向滑动'}
      className="pointer-events-none absolute top-0 left-0 flex size-14 items-center justify-center rounded-full bg-sky-200 text-sky-950 dark:bg-sky-300"
    >
      {/* (A turn's icon is that of the bar's end to tap: the board's near side going right is the board going counterclockwise.) */}
      <HugeiconsIcon icon={step === 'right' ? RotateCcwSquareIcon : step === 'left' ? RotateCwSquareIcon : ArrowUp02Icon} size={32} strokeWidth={2} />
    </div>
  )
}
