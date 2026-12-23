import { type RefObject, useImperativeHandle, useRef } from 'react'

import { COMPASS, compassSquares } from '@/weat/compass'
import { paintSquares } from '@/weat/pixels'

/** Turns a compass: north lies so far from up (rad). */
export type TurnCompass = (north: number) => void
/** It is drawn anew each time it has turned so far (rad). */
const STEP = Math.PI / 90

/** A compass in squares, each `square` px, turned by whoever draws the map: by `needle`. */
export function Compass({ needle, square = 1 }: { needle: RefObject<TurnCompass | null>; square?: number }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const was = useRef<number>(null)
  useImperativeHandle(needle, () => (north) => {
    const now = Math.round(north / STEP)
    if (now === was.current) return
    was.current = now
    const g = canvas.current!.getContext('2d')!
    g.clearRect(0, 0, COMPASS, COMPASS)
    paintSquares(g, compassSquares(now * STEP))
  }, [])
  return <canvas ref={canvas} width={COMPASS} height={COMPASS} style={{ width: COMPASS * square, height: COMPASS * square }} className="block shrink-0 [image-rendering:pixelated]" />
}
