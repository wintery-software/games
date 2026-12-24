import type { ReactNode } from 'react'
import { ArrowLeft01Icon, Cancel01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassButton, GlassDialogClose, GlassDialogTitle } from '@/components/kit'
import { t } from '@/i18n'

/** The head of a dialog that is only looked at and closed: its title (`onBack`: before it, the way back to where it was come from), `note` under it, what else is told there, and an X, bare. */
export function DialogHead({ title, note, onBack, children }: { title: ReactNode; note?: ReactNode; onBack?: () => void; children?: ReactNode }) {
  return (
    // (By it a window is dragged: FloatingWindow.tsx.)
    <div data-window-head="" className="flex shrink-0 items-center gap-3">
      {onBack && (
        <GlassButton aria-label={t('shared.do.back')} className="-my-2.5 -mr-2 -ml-3 w-10 shrink-0 !bg-transparent !px-0 hover:!bg-muted" onClick={onBack}>
          <HugeiconsIcon icon={ArrowLeft01Icon} className="size-5" />
        </GlassButton>
      )}
      <div className="mr-auto flex min-w-0 flex-col gap-1">
        <GlassDialogTitle className="truncate">{title}</GlassDialogTitle>
        {note}
      </div>
      {children}
      {/* (Its own room is less than it takes a finger, so that the head is no higher for it, and the X ends where the rest does. Reached by the keyboard it is lit as under the mouse, with no ring.) */}
      <GlassDialogClose aria-label={t('shared.do.close')} data-head-close="" className="-my-2.5 -mr-3 w-10 shrink-0 !bg-transparent !px-0 hover:!bg-muted focus-visible:!border-transparent focus-visible:!bg-muted focus-visible:!ring-0">
        <HugeiconsIcon icon={Cancel01Icon} className="size-5" />
      </GlassDialogClose>
    </div>
  )
}
