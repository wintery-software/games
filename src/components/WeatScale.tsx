import { type RefObject, useEffect, useImperativeHandle, useRef, useState } from 'react'

import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { scaleLine } from '@/weat/map'
import { LABEL } from '@/weat/style'

// How large the world is seen, or a map of it: a line, and how many metres it is long. It is there as they zoom, and for a moment after.

/** The line is no longer than this, but for one of a metre (px). */
const LINE_MOST_PX = 80
/** How long it stays once they zoom no more (ms). */
const STAYS_MS = 2000

/** `zoomed`: to be called with each zoom; `pxPerMetre`: across the screen, now (CSS pixels). */
export function Scale({ zoomed, pxPerMetre, className }: { zoomed: RefObject<(() => void) | null>; pxPerMetre: () => number; className?: string }) {
  const [isShown, setIsShown] = useState(false)
  const until = useRef(0)
  const text = useRef<HTMLSpanElement>(null)
  const line = useRef<HTMLSpanElement>(null)
  useImperativeHandle(zoomed, () => () => {
    until.current = performance.now() + STAYS_MS
    setIsShown(true)
  }, [])
  // (With every picture: the world comes to a zoom smoothly.)
  useEffect(() => {
    if (!isShown) return
    let raf = 0
    const draw = () => {
      if (performance.now() > until.current) return setIsShown(false)
      const { metres, px } = scaleLine(pxPerMetre(), LINE_MOST_PX)
      text.current!.textContent = metres < 1000 ? t('weat.unit.metres', { n: metres }) : t('weat.unit.kilometres', { n: metres / 1000 })
      line.current!.style.width = `${px}px`
      raf = requestAnimationFrame(draw)
    }
    draw()
    return () => cancelAnimationFrame(raf)
  }, [isShown])
  return (
    <div data-scale="" inert={!isShown} className={cn('!pointer-events-none flex items-center gap-2 transition-opacity duration-150 ease-out inert:opacity-0 inert:duration-500', LABEL, className)}>
      <span ref={text} />
      <span ref={line} className="h-2 border-2 border-t-0 border-current" />
    </div>
  )
}
