import { useRef } from 'react'

import { useSceneCanvas } from '@/components/useSceneCanvas'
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
  const handlers = useRef({ onUi, onNote, onLive, onStroke })
  handlers.current = { onUi, onNote, onLive, onStroke }
  const { ref } = useSceneCanvas(
    (canvas) =>
      new Match(canvas, mode, {
        names,
        sound,
        still,
        held,
        wide,
        onUi: (ui) => handlers.current.onUi?.(ui),
        onNote: (n) => handlers.current.onNote?.(n),
        onLive: (l) => handlers.current.onLive?.(l),
        onStroke: (st) => handlers.current.onStroke?.(st),
      }),
    (m) => m.destroy(),
    paused,
    (m) => void onReady?.(m),
  )

  // The renderer puts its 3D canvas in here, under this one.
  return (
    <div className="relative size-full">
      <canvas ref={ref} role="img" aria-label={label} className={`absolute inset-0 block size-full touch-none select-none ${className}`} />
    </div>
  )
}
