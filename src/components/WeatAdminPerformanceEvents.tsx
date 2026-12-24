import { useMemo } from 'react'
import { MapPin } from 'lucide-react'

import { PageTurner, usePages } from '@/components/Pages'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Leveled } from '@/components/WeatAdminParts'
import { msText } from '@/components/WeatAdminPerformanceChart'
import { levelOf, type PerformanceEvent, type Took } from '@/weat/performance'
import { duringStart, STALL_NAMES } from '@/weat/repairs'

// The stalls and the errors of the world's server, on Weat's admin page (WeatAdminPerformance.tsx): all of them, or those of one part of
// the land (WeatAdminLand.tsx).

/** What a part of the land is called, by its place among LAND_PARTS. */
export const partName = (part: number) => `地图块 ${part + 1}`

const EVENTS_PAGE = 5
const KIND_NAMES: Record<PerformanceEvent['kind'], string> = { stall: '停顿', error: '错误', start: '启动' }
const clock = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
/** The starts by which another version came. */
function updates(events: readonly PerformanceEvent[]) {
  const starts = events.filter((e) => e.kind === 'start')
  return new Set<PerformanceEvent>(starts.filter((e, i) => e.commit && starts[i - 1]?.commit && e.commit !== starts[i - 1].commit))
}
/** What went wrong, the last first. `list`: what the list is called in the address; `by`: whose it is. `onPart`: to a part of the land that was played on then. */
export function Events({ list, by, events, onPart }: { list: string; by?: string; events: readonly PerformanceEvent[]; onPart?: (part: number) => void }) {
  const shown = usePages(list, events.toReversed(), EVENTS_PAGE, by)
  const [during, updated] = useMemo(() => [duringStart(events), updates(events)], [events])
  if (!events.length) return <p className="py-6 text-center text-muted-foreground">暂无记录</p>
  return (
    <>
      <ul className="-my-2 flex flex-col divide-y">
        {shown.rows.map((e, i) => (
          <li key={`${e.at} ${i}`} className="flex flex-col gap-0.5 py-2.5">
            <span className="flex items-center gap-2">
              <span className="font-medium">{KIND_NAMES[e.kind]}</span>
              {e.kind === 'stall' && <Leveled level={levelOf.gap(e.ms)}>{msText(e.ms)}</Leveled>}
              {during.has(e) && <Badge variant="outline">{STALL_NAMES.start}</Badge>}
              {e.kind === 'start' && updated.has(e) && <Badge variant="outline">版本更新</Badge>}
              {e.kind === 'error' && <code className="font-mono text-xs">{e.where}</code>}
              <span className="ml-auto shrink-0 text-muted-foreground tabular-nums">{clock.format(e.at)}</span>
            </span>
            {e.kind === 'stall' && e.took && (
              <span className="text-muted-foreground tabular-nums">
                {(Object.entries(e.took) as [keyof Took, number][]).map(([of, ms]) => `${STALL_NAMES[of]} ${msText(ms)}`).join('，')}
              </span>
            )}
            {onPart && e.parts && (
              <span className="flex flex-wrap gap-1.5">
                {e.parts.map((part) => (
                  <Button key={part} variant="outline" size="xs" onClick={() => onPart(part)}>
                    <MapPin />
                    {partName(part)}
                  </Button>
                ))}
              </span>
            )}
            {e.kind === 'error' && <code className="line-clamp-3 font-mono text-xs wrap-anywhere text-muted-foreground">{e.text}</code>}
          </li>
        ))}
      </ul>
      <PageTurner of={shown} />
    </>
  )
}
