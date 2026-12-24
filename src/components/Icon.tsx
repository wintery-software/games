import { createContext, type CSSProperties, useContext } from 'react'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { cn } from 'cn'

import { pathOfSquares, SQUARE_PX } from '@/shared/squares'

// An icon on the players' screens: Hugeicons' own, or, on a screen whose interface is in squares (Weat's), its twin
// drawn in them. What asks for one names Hugeicons' in both, so the parts that games share need not know which it is.

/**
 * Rows of squares: `#` in the icon's colour, `o` in a second one (the last path's: none, unless a class fills it), `.`
 * nothing. Or a path of a library's, on its grid of 24 px by 24.
 */
export type SquareIcon = readonly string[] | string

/** The twins a screen has, each under the Hugeicon it stands for. */
export const SquareIcons = createContext<ReadonlyMap<IconSvgElement, SquareIcon> | null>(null)

/** A size asked of an icon, which one in squares has of itself: it is sharp at no other. */
const SIZE = /(^|\s)!?size-[^\s]+/g

type Props = { size?: number; strokeWidth?: number; className?: string; style?: CSSProperties; 'aria-label'?: string }

export function Icon({ icon, ...rest }: Props & { icon: IconSvgElement }) {
  const rows = useContext(SquareIcons)?.get(icon)
  if (!rows) return <HugeiconsIcon icon={icon} {...rest} />
  const { size: _size, strokeWidth: _strokeWidth, className, ...own } = rest
  return <Squares rows={rows} className={className?.replace(SIZE, ' ')} {...own} />
}

/** A picture in squares, as large as they are. */
export function Squares({ rows, className, style, ...rest }: { rows: SquareIcon } & Omit<Props, 'size' | 'strokeWidth'>) {
  const isPath = typeof rows === 'string'
  const [w, h, px] = isPath ? [24, 24, 1] : [rows[0].length, rows.length, SQUARE_PX]
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox={`0 0 ${w} ${h}`} fill="none" shapeRendering="crispEdges" className={cn('shrink-0', className)} style={{ ...style, width: w * px, height: h * px }} {...rest}>
      <path fill="currentColor" d={isPath ? rows : pathOfSquares(rows, '#')} />
      {!isPath && <path d={pathOfSquares(rows, 'o')} />}
    </svg>
  )
}
