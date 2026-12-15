import { useEffect, useRef } from 'react'

import { useSceneCanvas } from '@/components/useSceneCanvas'
import { hideAmbient } from '@/layouts/ambient'
import type { TableEvent } from '@/cards/blackjack/game'
import { autoplay } from '@/cards/blackjack/demo'
import { BlackjackRoom, type Insets } from '@/cards/blackjack/room'

type Props = {
  /** The table plays itself (the lobby). */
  demo?: boolean
  still?: boolean
  sound?: boolean
  onReady?: (room: BlackjackRoom) => void
  onStep?: (e: TableEvent) => void
  onIdle?: () => void
  label?: string
  className?: string
  insets?: Insets | ((w: number, h: number) => Insets)
  /** Kept, but neither drawn nor played (out of sight). */
  paused?: boolean
  /** How far each side of the middle the picture must reach at most (mm; see BlackjackRoom). */
  reach?: number
  /** The player's seat (see BlackjackRoomOptions.seat): it may change. */
  seat?: number | null
  whole?: (w: number, h: number) => boolean
  compact?: boolean
  /** The device's lean, read each frame (see BlackjackRoomOptions.tilt). */
  tilt?: { x: number; y: number }
}

/** The card room's camera picture, filling its box. */
export default function BlackjackCanvas({ demo, still, sound = true, onReady, onStep, onIdle, label, className = '', insets, paused = false, reach, seat, whole, compact, tilt }: Props) {
  const handlers = useRef({ onStep, onIdle })
  handlers.current = { onStep, onIdle }
  const { ref, scene } = useSceneCanvas(
    (canvas) => new BlackjackRoom(canvas, { still, insets, reach, seat, whole, compact, tilt, sound: sound && !demo, onStep: (e) => handlers.current.onStep?.(e), onIdle: () => handlers.current.onIdle?.() }),
    (room) => room.dispose(),
    paused,
    (room) => {
      const stop = demo ? autoplay(room, still) : undefined
      // The picture fills the page: the page's glow away, out of the glass over it (see layouts/ambient.ts).
      const glow = hideAmbient()
      onReady?.(room)
      return () => {
        stop?.()
        glow()
      }
    },
  )

  useEffect(() => {
    if (seat !== undefined) scene.current?.setSeat(seat)
  }, [seat])

  return <canvas ref={ref} role="img" aria-label={label} className={`block size-full touch-none select-none ${className}`} />
}
