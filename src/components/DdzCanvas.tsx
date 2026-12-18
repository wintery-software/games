import { useEffect, useRef } from 'react'

import { hideAmbient } from '@/layouts/ambient'
import { autoplay } from '@/cards/ddzDemo'
import { DdzRoom } from '@/cards/ddzRoom'
import type { TableEvent } from '@/cards/doudizhu'

type Props = {
  /** The table plays itself (the menu's scene). */
  demo?: boolean
  still?: boolean
  sound?: boolean
  onReady?: (room: DdzRoom) => void
  onStep?: (e: TableEvent) => void
  onIdle?: () => void
  /** The hand's height on the screen changed (CSS px). */
  onLayout?: (handHeight: number) => void
  label?: string
  className?: string
  /** The player's seat (see DdzRoomOptions.seat): it may change. */
  seat?: number
  top?: number | (() => number)
  bottom?: number | (() => number)
  chipsBottom?: number | (() => number)
  left?: number | (() => number)
  right?: number | (() => number)
  handLeft?: number | (() => number)
  handRight?: number | (() => number)
  tilt?: { x: number; y: number }
  paused?: boolean
}

/** The dou dizhu table's camera picture, filling its box. */
export default function DdzCanvas({ demo, still, sound = true, onReady, onStep, onIdle, onLayout, label, className = '', seat, top, bottom, chipsBottom, left, right, handLeft, handRight, tilt, paused = false }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  const roomRef = useRef<DdzRoom | null>(null)
  const handlers = useRef({ onStep, onIdle, onLayout })
  handlers.current = { onStep, onIdle, onLayout }

  useEffect(() => {
    const canvas = ref.current!
    const room = new DdzRoom(canvas, { still, seat, top, bottom, chipsBottom, left, right, handLeft, handRight, tilt, sound: sound && !demo, onLayout: (h) => handlers.current.onLayout?.(h), onStep: (e) => handlers.current.onStep?.(e), onIdle: () => handlers.current.onIdle?.() })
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
    handlers.current.onLayout?.(room.handHeight)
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
