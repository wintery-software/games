import { useEffect, useRef } from 'react'

import { useSceneCanvas } from '@/components/useSceneCanvas'
import { hideAmbient } from '@/layouts/ambient'
import { GandengyanRoom, type GandengyanRoomOptions } from '@/cards/gandengyan/room'
import type { TableEvent } from '@/cards/gandengyan/game'

type Props = {
  still?: boolean
  sound?: boolean
  onReady?: (room: GandengyanRoom) => void
  onStep?: (e: TableEvent) => void
  onIdle?: () => void
  /** What the room's options of the same names say (GandengyanRoomOptions). */
  onAct?: GandengyanRoomOptions['onAct']
  onShow?: GandengyanRoomOptions['onShow']
  shownAt?: GandengyanRoomOptions['shownAt']
  trapAt?: GandengyanRoomOptions['trapAt']
  clockAt?: GandengyanRoomOptions['clockAt']
  ruleAt?: GandengyanRoomOptions['ruleAt']
  covers?: GandengyanRoomOptions['covers']
  /** The hand's height on the screen changed (CSS px). */
  onLayout?: (handHeight: number) => void
  /** The table lies elsewhere in the picture. */
  onFrame?: () => void
  label?: string
  className?: string
  /** The player's seat (see GandengyanRoomOptions.seat): it may change. */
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

/** The gan deng yan table's camera picture, filling its box. */
export default function GandengyanCanvas({ still, sound = true, onReady, onStep, onIdle, onAct, onShow, shownAt, trapAt, clockAt, ruleAt, covers, onLayout, onFrame, label, className = '', seat, top, bottom, left, right, handLeft, handRight, tilt, paused = false }: Props) {
  const handlers = useRef({ onStep, onIdle, onAct, onShow, shownAt, trapAt, clockAt, ruleAt, covers, onLayout, onFrame })
  handlers.current = { onStep, onIdle, onAct, onShow, shownAt, trapAt, clockAt, ruleAt, covers, onLayout, onFrame }
  const { ref, scene } = useSceneCanvas(
    (canvas) =>
      new GandengyanRoom(canvas, { still, seat, top, bottom, left, right, handLeft, handRight, tilt, sound, onLayout: (h) => handlers.current.onLayout?.(h), onFrame: () => handlers.current.onFrame?.(), onStep: (e) => handlers.current.onStep?.(e), onIdle: () => handlers.current.onIdle?.(), onAct: (a) => handlers.current.onAct?.(a), onShow: (...s) => handlers.current.onShow?.(...s), shownAt: (now) => handlers.current.shownAt?.(now) ?? null, trapAt: (s) => handlers.current.trapAt?.(s) ?? null, clockAt: () => handlers.current.clockAt?.() ?? null, ruleAt: (k) => handlers.current.ruleAt?.(k) ?? null, covers: () => handlers.current.covers?.() ?? [] }),
    (room) => room.dispose(),
    paused,
    (room) => {
      // The picture fills the page: the page's glow away, out of the glass over it (see layouts/ambient.ts).
      const glow = hideAmbient()
      onReady?.(room)
      handlers.current.onLayout?.(room.handHeight)
      return glow
    },
  )

  useEffect(() => {
    if (seat !== undefined) scene.current?.setSeat(seat)
  }, [seat])

  return <canvas ref={ref} role="img" aria-label={label} className={`block size-full touch-none select-none ${className}`} />
}
