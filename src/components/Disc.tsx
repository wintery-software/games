import { cn } from 'cn'

import { discPath, SQUARE_PX } from '@/shared/squares'

/** A round thing in squares, `d` px across, filling its box (`relative`): a dark line, a light one in it, and its `body`; `edge`: another light line. */
export function Disc({ d, edge = 'fill-pixel-edge', body = 'fill-popover', className }: { d: number; edge?: string; body?: string; className?: string }) {
  const n = Math.round(d / SQUARE_PX)
  return (
    <svg aria-hidden viewBox={`0 0 ${n} ${n}`} shapeRendering="crispEdges" className={cn('pointer-events-none absolute inset-0 size-full', className)}>
      <path d={discPath(n)} className="fill-pixel-line" />
      <path d={discPath(n, 1)} className={edge} />
      <path d={discPath(n, 2)} className={body} />
    </svg>
  )
}
