import { useEffect, useRef } from 'react'

import { useSceneCanvas } from '@/components/useSceneCanvas'
import { hideAmbient } from '@/layouts/ambient'
import { autoplay } from '@/cards/doudizhu/demo'
import { DoudizhuRoom } from '@/cards/doudizhu/room'
import type { TableEvent } from '@/cards/doudizhu/game'

type Props = {
  /** The table plays itself (the menu's scene). */
  demo?: boolean
  still?: boolean
  sound?: boolean
  onReady?: (room: DoudizhuRoom) => void
  onStep?: (e: TableEvent) => void
  onIdle?: () => void
  /** The hand's height on the screen changed (CSS px). */
  onLayout?: (handHeight: number) => void
  label?: string
  className?: string
  /** The player's seat (see DoudizhuRoomOptions.seat): it may change. */
  seat?: number
  top?: number | (() => number)
  bottom?: number | (() => number)
  left?: number | (() => number)
  right?: number | (() => number)
  handLeft?: number | (() => number)
  handRight?: number | (() => number)
  tilt?: { x: number; y: number }
  paused?: boolean
}

/** The dou dizhu table's camera picture, filling its box. */
export default function DoudizhuCanvas({ demo, still, sound = true, onReady, onStep, onIdle, onLayout, label, className = '', seat, top, bottom, left, right, handLeft, handRight, tilt, paused = false }: Props) {
  const handlers = useRef({ onStep, onIdle, onLayout })
  handlers.current = { onStep, onIdle, onLayout }
  const { ref, scene } = useSceneCanvas(
    (canvas) =>
      new DoudizhuRoom(canvas, { still, seat, top, bottom, left, right, handLeft, handRight, tilt, sound: sound && !demo, onLayout: (h) => handlers.current.onLayout?.(h), onStep: (e) => handlers.current.onStep?.(e), onIdle: () => handlers.current.onIdle?.() }),
    (room) => room.dispose(),
    paused,
    (room) => {
      const stop = demo ? autoplay(room, still) : undefined
      // The picture fills the page: the page's glow away, out of the glass over it (see layouts/ambient.ts).
      const glow = hideAmbient()
      onReady?.(room)
      handlers.current.onLayout?.(room.handHeight)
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
