import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'

import { PageActions } from '@/components/AdminShell'
import { AuditLog } from '@/components/AuditLog'
import { ALL_TIME, TimeRangePicker } from '@/components/TimeRangePicker'
import { Button } from '@/components/ui/button'
import { Part } from '@/components/WeatAdminParts'
import { NotLoaded } from '@/components/WeatAdminSection'

// The audit log of Weat's admin page (WeatAdmin.tsx; AuditLog.tsx), and what else there comes so many at a time.

type Paged<T> = { all: readonly T[]; isMore: boolean } | 'failed' | null
/** What is asked for so many at a time, newest first: anew each time it is come to. `ask`: from before that one on; null: it failed. */
export function usePages<T>(ask: (before?: T) => Promise<T[] | null>, size: number, isOpen: boolean) {
  const [paged, setPaged] = useState<Paged<T>>(null)
  const [isBusy, setIsBusy] = useState(false)
  const asks = useRef(0)
  const load = useCallback(
    async (before?: T) => {
      const no = ++asks.current
      setIsBusy(true)
      const got = await ask(before)
      // (Something else has been asked for since.)
      if (no !== asks.current) return
      setPaged((was) => (got ? { all: [...(before && was && was !== 'failed' ? was.all : []), ...got], isMore: got.length === size } : 'failed'))
      setIsBusy(false)
    },
    [ask, size],
  )
  useEffect(() => {
    if (isOpen) void load()
  }, [isOpen, load])
  return { paged, isBusy, load }
}
/** Such pages: `children`, all that has come of them, and the way to more. */
export function Pages<T>({ of: { paged, isBusy, load }, children }: { of: ReturnType<typeof usePages<T>>; children: (all: readonly T[]) => ReactNode }) {
  if (paged === 'failed') return <NotLoaded onAgain={() => void load()} />
  if (!paged) return null
  return (
    <>
      {paged.all.length ? children(paged.all) : <p className="py-6 text-center text-sm text-muted-foreground">暂无记录</p>}
      {paged.isMore && (
        <Button variant="outline" className="self-center" disabled={isBusy} onClick={() => void load(paged.all.at(-1))}>
          加载更多
        </Button>
      )}
    </>
  )
}

/** A table that is, on a phone, one thing under the other. */
export const STACKED = 'align-top max-md:flex max-md:flex-wrap max-md:items-center max-md:gap-x-3 max-md:py-2 max-md:*:p-0'

export const WeatAdminLog = ({ isOpen }: { isOpen: boolean }) => (
  <>
    <PageActions>
      <TimeRangePicker offer={ALL_TIME} />
    </PageActions>
    <AuditLog
      isOpen={isOpen}
      frame={(filters, log) => (
        <>
          {filters}
          <Part name="审计日志">{log}</Part>
        </>
      )}
    />
  </>
)
