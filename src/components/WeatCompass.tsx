import { type RefObject, useImperativeHandle, useRef } from 'react'

import type { Camera } from '@/shared/settings'
import { COMPASS, compassSquares } from '@/weat/compass'
import { paintSquares } from '@/weat/pixels'

/** Turns a compass: north lies so far from up (rad); and what the camera keeps straight up, where it tells that. */
export type TurnCompass = (north: number, camera?: Camera) => void
/** It is drawn anew each time it has turned so far (rad). */
const STEP = Math.PI / 90

/** A compass in squares, each `square` px, turned by whoever draws the map: by `needle`. */
export function Compass({ needle, square = 1 }: { needle: RefObject<TurnCompass | null>; square?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const was = useRef<string>(null)
  useImperativeHandle(needle, () => (north, camera) => {
    const now = Math.round(north / STEP)
    const is = `${now} ${camera}`
    if (is === was.current) return
    was.current = is
    const g = canvas.current!.getContext('2d')!
    g.clearRect(0, 0, COMPASS, COMPASS)
    paintSquares(g, compassSquares(now * STEP, camera))
  }, [])
  return <canvas ref={canvas} width={COMPASS} height={COMPASS} style={{ width: COMPASS * square, height: COMPASS * square }} className="block shrink-0 [image-rendering:pixelated]" />
}
