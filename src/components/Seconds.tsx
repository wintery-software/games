/**
 * Seconds counted down in a line of text, in a place as wide as two digits: the line never grows or shrinks as they
 * tick (from 10 to 9, or between digits of their own widths), whatever its font.
 */
export function Seconds({ n }: { n: number }) {
  return (
    <span className="inline-grid text-center tabular-nums">
      <span aria-hidden className="invisible col-start-1 row-start-1">
        00
      </span>
      <span className="col-start-1 row-start-1">{n}</span>
    </span>
  )
}
