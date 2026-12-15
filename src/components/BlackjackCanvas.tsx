import { useEffect, useRef } from 'react'

import { hideAmbient } from '@/layouts/ambient'
import type { TableEvent } from '@/cards/blackjack/game'
import { autoplay } from '@/cards/blackjack/demo'
import { Room, type Insets } from '@/cards/blackjack/room'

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
  insets?: Insets | ((w: number, h: number) => Insets)
  /** Kept, but neither drawn nor played (out of sight). */
  paused?: boolean
  /** How far each side of the middle the picture must reach at most (mm; see Room). */
  reach?: number
  /** The player's seat (see RoomOptions.seat): it may change. */
  seat?: number | null
  whole?: (w: number, h: number) => boolean
  compact?: boolean
  /** The device's lean, read each frame (see RoomOptions.tilt). */
  tilt?: { x: number; y: number }
}

/** The card room's camera picture, filling its box. */
export default function BlackjackCanvas({ demo, still, sound = true, onReady, onStep, onIdle, label, className = '', insets, paused = false, reach, seat, whole, compact, tilt }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const roomRef = useRef<Room | null>(null)
  const handlers = useRef({ onStep, onIdle })
  handlers.current = { onStep, onIdle }

  useEffect(() => {
    const canvas = ref.current!
    const room = new Room(canvas, { still, insets, reach, seat, whole, compact, tilt, sound: sound && !demo, onStep: (e) => handlers.current.onStep?.(e), onIdle: () => handlers.current.onIdle?.() })
    const fit = () => room.resize(canvas.clientWidth, canvas.clientHeight)
    const ro = new ResizeObserver(fit)
    ro.observe(canvas)
    fit()
    room.paused = paused
    roomRef.current = room
    room.start()
    const stop = demo ? autoplay(room, still) : undefined
    // The picture fills the page: the page's glow away, out of the glass over it (see layouts/ambient.ts).
    const glow = hideAmbient()
    onReady?.(room)
    return () => {
      stop?.()
      glow()
      ro.disconnect()
      room.dispose()
      roomRef.current = null
    }
    // The room lives as long as the canvas.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (roomRef.current) roomRef.current.paused = paused
  }, [paused])

  useEffect(() => {
    if (seat !== undefined) roomRef.current?.setSeat(seat)
  }, [seat])

  return <canvas ref={ref} role="img" aria-label={label} className={`block size-full touch-none select-none ${className}`} />
}
