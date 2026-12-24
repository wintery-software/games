import { useCallback, useEffect, useMemo, useState } from 'react'
import { cn } from 'cn'

import { t } from '@/i18n'
import { pathOfSquares } from '@/shared/squares'
import { effectIcon, ICON_SQUARES } from '@/weat/effectIcons'
import { CRITICAL_ART, KILL_ART } from '@/weat/killIcons'
import { type Kill, killerOf, killText, type Line, LINES_MOST, linesAt, partOf, type Who, withKill, withWhat } from '@/weat/kills'
import type { Play } from '@/weat/play'
import { LABEL, WORDS } from '@/weat/style'

// Who was killed by whom, in the corner at the upper right, under the small map, as in Counter-Strike (the user's wish,
// 2026-12-24): the killer, a picture of what they did it with, and the one killed; no words but their names. A line the
// player has a part in has an edge in colour. What is told, and for how long: weat/kills.ts.

/** The lines there are now; `hear`: another. */
export function useKills(most = LINES_MOST) {
  const [lines, setLines] = useState<Line[]>([])
  const hear = useCallback((kill: Kill) => setLines((was) => withKill(was, kill, performance.now(), most)), [most])
  useEffect(() => {
    if (!lines.length) return
    const timer = setTimeout(() => setLines((was) => linesAt(was, performance.now())), Math.max(0, Math.min(...lines.map((l) => l.until)) - performance.now()) + 1)
    return () => clearTimeout(timer)
  }, [lines])
  return { lines, hear }
}

/** A square of a picture is as large as one of the letters beside it (px). */
const Mark = ({ rows, className }: { rows: readonly string[]; className?: string }) => (
  <svg width={rows[0].length} height={rows.length} viewBox={`0 0 ${rows[0].length} ${rows.length}`} shapeRendering="crispEdges" className={cn('shrink-0', className)}>
    <path fill="currentColor" d={pathOfSquares(rows, '#')} />
  </svg>
)

function What({ kill, play }: { kill: Kill; play: Play }) {
  const by = withWhat(kill)
  if ('effect' in by) return <img src={effectIcon(by.effect)} alt="" width={ICON_SQUARES} height={ICON_SQUARES} draggable={false} className="shrink-0 [image-rendering:pixelated]" />
  return <Mark rows={'weapon' in by ? play.stage.weaponMark(by.weapon) : KILL_ART[by.icon]} />
}

const NAME_COLOURS: Record<Who['side'], string> = { me: 'text-channel-team', mate: 'text-channel-team', player: '', none: WORDS }
const Name = ({ who }: { who: Who }) => <span className={cn('max-w-36 min-w-0 truncate max-sm:max-w-18 landscape-phone:max-w-18', NAME_COLOURS[who.side])}>{who.name}</span>

/** The edge of one the player has a part in. */
const EDGES = { did: '[--pixel-edge:var(--highlight)]', killed: '[--pixel-edge:var(--danger)]' }

function KillLine({ line: { kill, n }, play }: { line: Line; play: Play }) {
  const killer = killerOf(kill)
  const part = partOf(kill)
  const words = useMemo(() => killText(kill), [kill])
  return (
    <li className={cn(LABEL, 'flex h-6.5 max-w-full items-center gap-2 transition-opacity duration-150 starting:opacity-0', part && EDGES[part])}>
      <span className="sr-only">{words}</span>
      <span aria-hidden className="contents">
        {killer && <Name who={killer} />}
        <span className="flex shrink-0 items-center gap-1.5">
          <What kill={kill} play={play} />
          {kill.means.is === 'critical' && <Mark rows={CRITICAL_ART} className="text-critical" />}
        </span>
        <Name who={kill.of} />
        {n > 1 && <span className="-ml-0.5 shrink-0">×{n}</span>}
      </span>
    </li>
  )
}

/** They let every touch through. */
export function Kills({ lines, play, className }: { lines: readonly Line[]; play: Play; className?: string }) {
  return (
    <ol role="log" aria-label={t('weat.hud.kills')} className={cn('pointer-events-none flex flex-col items-end gap-1 landscape-phone:gap-0.5', className)}>
      {lines.map((line) => (
        <KillLine key={line.key} line={line} play={play} />
      ))}
    </ol>
  )
}
