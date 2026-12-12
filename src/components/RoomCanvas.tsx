import { useEffect, useRef } from 'react'

import type { TableEvent } from '@/cards/blackjack'
import { autoplay } from '@/cards/demo'
import { Room } from '@/cards/room'

type Props = {
  /** The table plays itself (the lobby). */
  demo?: boolean
  still?: boolean
  sound?: boolean
  onReady?: (room: Room) => void
  onStep?: (e: TableEvent) => void
  onIdle?: () => void
  label?: string
  className?: string
  insets?: { top: number; bottom: number }
}

/** The card room's camera picture, filling its box. */
export default function RoomCanvas({ demo, still, sound = true, onReady, onStep, onIdle, label, className = '', insets }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const handlers = useRef({ onStep, onIdle })
  handlers.current = { onStep, onIdle }

  useEffect(() => {
    const canvas = ref.current!
    const room = new Room(canvas, { still, insets, sound: sound && !demo, onStep: (e) => handlers.current.onStep?.(e), onIdle: () => handlers.current.onIdle?.() })
    const fit = () => room.resize(canvas.clientWidth, canvas.clientHeight)
    const ro = new ResizeObserver(fit)
    ro.observe(canvas)
    fit()
    room.start()
    const stop = demo ? autoplay(room, still) : undefined
    onReady?.(room)
    return () => {
      stop?.()
      ro.disconnect()
      room.dispose()
    }
    // The room lives as long as the canvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <canvas ref={ref} role="img" aria-label={label} className={`block size-full touch-none select-none ${className}`} />
}
