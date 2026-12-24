import { MapPin } from 'lucide-react'

import { PageTurner, usePages } from '@/components/Pages'
import { Button } from '@/components/ui/button'
import { Leveled } from '@/components/WeatAdminParts'
import { msText } from '@/components/WeatAdminPerformanceChart'
import { levelOf, type PerformanceEvent } from '@/weat/performance'

// The stalls and the errors of the world's server, on Weat's admin page (WeatAdminPerformance.tsx): all of them, or those of one part of
// the land (WeatAdminLand.tsx).

/** What a part of the land is called, by its place among LAND_PARTS. */
export const partName = (part: number) => `地图块 ${part + 1}`

const EVENTS_PAGE = 5
const KIND_NAMES: Record<PerformanceEvent['kind'], string> = { stall: '停顿', error: '错误', start: '启动' }
const clock = new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
/** What went wrong, the last first. `list`: what the list is called in the address; `by`: whose it is. `onPart`: to a part of the land that was played on then. */
export function Events({ list, by, events, onPart }: { list: string; by?: string; events: readonly PerformanceEvent[]; onPart?: (part: number) => void }) {
  const shown = usePages(list, events.toReversed(), EVENTS_PAGE, by)
  if (!events.length) return <p className="py-6 text-center text-muted-foreground">暂无记录</p>
  return (
    <>
      <ul className="-my-2 flex flex-col divide-y">
        {shown.rows.map((e, i) => (
          <li key={`${e.at} ${i}`} className="flex flex-col gap-0.5 py-2.5">
            <span className="flex items-center gap-2">
              <span className="font-medium">{KIND_NAMES[e.kind]}</span>
              {e.kind === 'stall' && <Leveled level={levelOf.gap(e.ms)}>{msText(e.ms)}</Leveled>}
              {e.kind === 'error' && <code className="font-mono text-xs">{e.where}</code>}
              <span className="ml-auto shrink-0 text-muted-foreground tabular-nums">{clock.format(e.at)}</span>
            </span>
            {e.kind === 'stall' && e.took && (
              <span className="text-muted-foreground tabular-nums">
                世界 {msText(e.took.world)}，存档 {msText(e.took.save)}，发送 {msText(e.took.send)}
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
