import { type CSSProperties, type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

import { type Ring, ringIn, type RingOf, type Timed } from '@/weat/ring'

/** The ring of what takes its time (weat/ring.ts), on the screen, round its picture or its icon (`children`). It goes by itself once `time` is over: that is to stay here for as long. */
export function TimeRing({ time, picture, label, children, className, style }: Omit<RingOf, 'time'> & { time: Timed; children?: ReactNode; className?: string; style?: CSSProperties }) {
  const { s, from, isDone } = time
  const at = useRef<HTMLDivElement>(null)
  const ring = useRef<Ring>(null)
  const [middle, setMiddle] = useState<HTMLElement | null>(null)
  useLayoutEffect(() => {
    // (Over before it came on the screen: there is nothing to see of it.)
    if (isDone !== undefined) return
    const e = document.createElement('div')
    e.className = 'grid place-items-center'
    at.current!.append(e)
    ring.current = ringIn(e, { picture, label, time: { s, from } })
    setMiddle(ring.current.middle)
    return () => ((ring.current = null), e.remove())
  }, [s, from])
  useEffect(() => {
    if (isDone !== undefined) ring.current?.end(isDone)
  }, [from, isDone])
  return (
    <div ref={at} className={className} style={style}>
      {children && middle && createPortal(children, middle)}
    </div>
  )
}
