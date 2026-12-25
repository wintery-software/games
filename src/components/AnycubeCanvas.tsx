import { useEffect, useRef } from 'react'

import { useSceneCanvas } from '@/components/useSceneCanvas'
import { hideAmbient } from '@/layouts/ambient'
import { autoplay } from '@/puzzles/anycube/demo'
import type { Move } from '@/puzzles/anycube/game'
import { playSound, prepareSounds } from '@/puzzles/anycube/sound'
import { type Insets, Stage } from '@/puzzles/anycube/stage'

type Props = {
  /** The board plays itself (the menu's scene). */
  demo?: boolean
  still?: boolean
  onReady?: (stage: Stage) => void
  onMove?: (m: Move, moves: number) => void
  onRest?: (state: { moves: number; won: boolean }) => void
  /** A level came in (begun, or begun again). */
  onBegin?: () => void
  /** Where the board is kept clear of (CSS px from each edge), asked again as the page's bars move. */
  insets?: () => Insets
  label?: string
  paused?: boolean
}

/** anycube's board, filling its box. */
export default function AnycubeCanvas({ demo, still, onReady, onMove, onRest, onBegin, insets, label, paused = false }: Props) {
  const handlers = useRef({ onMove, onRest, onBegin, insets })
  handlers.current = { onMove, onRest, onBegin, insets }
  const play = useRef<ReturnType<typeof autoplay> | null>(null)
  useEffect(() => (demo ? undefined : prepareSounds()), [demo])
  const { ref } = useSceneCanvas(
    (canvas) =>
      new Stage(canvas, {
        still,
        insets: () => handlers.current.insets?.() ?? { top: 0, right: 0, bottom: 0, left: 0 },
        onMove: (m, n) => handlers.current.onMove?.(m, n),
        onRest: (s) => {
          play.current?.onRest(s.won)
          handlers.current.onRest?.(s)
        },
        onBegin: () => handlers.current.onBegin?.(),
        onSound: demo ? undefined : playSound,
      }),
    (stage) => stage.dispose(),
    paused,
    (stage) => {
      if (demo) play.current = autoplay(stage)
      // The picture fills the page: the page's glow away, out of the glass over it (see layouts/ambient.ts).
      const glow = hideAmbient()
      onReady?.(stage)
      return () => {
        play.current?.stop()
        glow()
      }
    },
  )
  return <canvas ref={ref} role="img" aria-label={label} className="block size-full touch-none select-none" />
}
