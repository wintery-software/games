import { useEffect, useRef } from 'react'

import { Match, type Mode, type Note, type Ui } from '@/billiards/match'
import type { Live, Stroke } from '@/billiards/net'

type Props = {
  mode: Mode
  names?: [string, string]
  sound?: boolean
  still?: boolean
  held?: boolean
  /** The hall over the whole window, the table where this canvas is. */
  wide?: boolean
  /** Kept, but neither drawn nor played (out of sight). */
  paused?: boolean
  onReady?: (m: Match) => void
  onUi?: (ui: Ui) => void
  onNote?: (n: Note) => void
  onLive?: (l: Live) => void
  onStroke?: (s: Stroke) => void
  className?: string
  label?: string
}

export default function EightBallCanvas({ mode, names, sound, still, held, wide, paused = false, onReady, onUi, onNote, onLive, onStroke, className = '', label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const match = useRef<Match | null>(null)
  const handlers = useRef({ onUi, onNote, onLive, onStroke })
  handlers.current = { onUi, onNote, onLive, onStroke }

  useEffect(() => {
    const canvas = ref.current!
    const m = new Match(canvas, mode, {
      names,
      sound,
      still,
      held,
      wide,
      onUi: (ui) => handlers.current.onUi?.(ui),
      onNote: (n) => handlers.current.onNote?.(n),
      onLive: (l) => handlers.current.onLive?.(l),
      onStroke: (st) => handlers.current.onStroke?.(st),
    })
    const fit = () => m.resize(canvas.clientWidth, canvas.clientHeight)
    const ro = new ResizeObserver(fit)
    ro.observe(canvas)
    fit()
    m.paused = paused
    match.current = m
    m.start()
    onReady?.(m)
    return () => {
      ro.disconnect()
      m.destroy()
      match.current = null
    }
    // The match lives as long as the canvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (match.current) match.current.paused = paused
  }, [paused])

  // The renderer puts its 3D canvas in here, under this one.
  return (
    <div className="relative size-full">
      <canvas ref={ref} role="img" aria-label={label} className={`absolute inset-0 block size-full touch-none select-none ${className}`} />
    </div>
  )
}
