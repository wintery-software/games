import { useEffect, useRef } from 'react'

import { Match, type Mode, type Note, type Ui } from '@/game/match'
import type { Live, Stroke } from '@/game/net'

type Props = {
  mode: Mode
  names?: [string, string]
  sound?: boolean
  still?: boolean
  held?: boolean
  onReady?: (m: Match) => void
  onUi?: (ui: Ui) => void
  onNote?: (n: Note) => void
  onLive?: (l: Live) => void
  onStroke?: (s: Stroke) => void
  className?: string
  label?: string
}

export default function TableCanvas({ mode, names, sound, still, held, onReady, onUi, onNote, onLive, onStroke, className = '', label }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const handlers = useRef({ onUi, onNote, onLive, onStroke })
  handlers.current = { onUi, onNote, onLive, onStroke }

  useEffect(() => {
    const canvas = ref.current!
    const m = new Match(canvas, mode, {
      names,
      sound,
      still,
      held,
      onUi: (ui) => handlers.current.onUi?.(ui),
      onNote: (n) => handlers.current.onNote?.(n),
      onLive: (l) => handlers.current.onLive?.(l),
      onStroke: (st) => handlers.current.onStroke?.(st),
    })
    const fit = () => m.resize(canvas.clientWidth, canvas.clientHeight)
    const ro = new ResizeObserver(fit)
    ro.observe(canvas)
    fit()
    m.start()
    onReady?.(m)
    return () => {
      ro.disconnect()
      m.destroy()
    }
    // The match lives as long as the canvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // The renderer puts its 3D canvas in here, under this one.
  return (
    <div className="relative size-full">
      <canvas ref={ref} role="img" aria-label={label} className={`absolute inset-0 block size-full touch-none select-none ${className}`} />
    </div>
  )
}
