import { t } from '@/i18n'
import { FIGURE, HOLE, PAPER, type Paper, RING, SHEET } from '@/weat/range'
import { GROUND, NOTE, VALUE } from '@/weat/style'

/** The paper of the lane the player stands at, large enough to see where each shot went: beside it, over the range. */
export function PaperCard({ paper: { far, holes } }: { paper: Paper }) {
  return (
    <div role="img" aria-label={t('weat.paper', { far, n: holes.length })} className={`absolute left-6 w-24 -translate-y-1/2 p-2 max-sm:left-4 max-sm:w-20 landscape-phone:w-16 landscape-phone:p-1.5 ${GROUND}`}>
      {/* (Up is up on it: its y runs the other way than a picture's.) */}
      <svg viewBox={`${-PAPER.w / 2} ${-PAPER.h / 2} ${PAPER.w} ${PAPER.h}`} className="block w-full" shapeRendering="crispEdges">
        <rect x={-PAPER.w / 2} y={-PAPER.h / 2} width={PAPER.w} height={PAPER.h} fill={SHEET.color} />
        {FIGURE.parts.map(({ w, h, y }) => (
          <rect key={y} x={-w / 2} y={-y - h} width={w} height={h} fill={FIGURE.color} />
        ))}
        <rect x={(RING.thick - RING.w) / 2} y={-RING.y - (RING.w - RING.thick) / 2} width={RING.w - RING.thick} height={RING.w - RING.thick} fill="none" stroke={RING.color} strokeWidth={RING.thick} />
        {holes.map(([x, y], i) => (
          <g key={i} transform={`translate(${x} ${-y})`}>
            <rect x={-HOLE.edge.w / 2} y={-HOLE.edge.w / 2} width={HOLE.edge.w} height={HOLE.edge.w} fill={HOLE.edge.color} />
            <rect x={-HOLE.w / 2} y={-HOLE.w / 2} width={HOLE.w} height={HOLE.w} fill={HOLE.color} />
          </g>
        ))}
      </svg>
      <div className={`mt-1.5 flex justify-between landscape-phone:text-[11px] ${NOTE}`}>
        <span className={VALUE}>{t('weat.unit.metres', { n: far })}</span>
        <span className={VALUE}>{t('weat.unit.hits', { n: holes.length })}</span>
      </div>
    </div>
  )
}
