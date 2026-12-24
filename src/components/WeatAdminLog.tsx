import { PageActions } from '@/components/AdminShell'
import { AuditLog } from '@/components/AuditLog'
import { ALL_TIME, TimeRangePicker } from '@/components/TimeRangePicker'
import { Part } from '@/components/WeatAdminParts'

// The audit log of Weat's admin page (WeatAdmin.tsx; AuditLog.tsx).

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
