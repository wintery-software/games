import type { ReactNode } from 'react'
import { Cancel01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassDialogClose, GlassDialogTitle } from '@/components/kit'

/** The head of a dialog that is only looked at and closed: its title, `note` under it, what else is told there, and an X, bare. */
export function DialogHead({ title, note, children }: { title: ReactNode; note?: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex shrink-0 items-center gap-3">
      <div className="mr-auto flex min-w-0 flex-col gap-1">
        <GlassDialogTitle className="truncate">{title}</GlassDialogTitle>
        {note}
      </div>
      {children}
      {/* (Its own room is less than it takes a finger, so that the head is no higher for it, and the X ends where the rest does. Reached by the keyboard it is lit as under the mouse, with no ring.) */}
      <GlassDialogClose aria-label="关闭" data-head-close="" className="-my-2.5 -mr-3 w-10 shrink-0 !bg-transparent !px-0 hover:!bg-muted focus-visible:!border-transparent focus-visible:!bg-muted focus-visible:!ring-0">
        <HugeiconsIcon icon={Cancel01Icon} className="size-5" />
      </GlassDialogClose>
    </div>
  )
}
