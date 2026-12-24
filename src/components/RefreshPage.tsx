import { useEffect, useRef, useState } from 'react'

import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogFooter, GlassDialogTitle } from '@/components/kit'
import type { RefreshWhen } from '@/components/NewVersion'
import { t } from '@/i18n'
import { refresh } from '@/shared/newVersion'

// The page refreshed by the player: from the settings, or, a new version put off, from its mark. With something going on
// that a refresh would spoil, it is asked first.

/** `ask`: what the button does. */
export function useRefreshPage(when: RefreshWhen) {
  const [isAsking, setIsAsking] = useState(false)
  const go = () => void refresh({ leave: when.leave })
  return { ask: () => (when.isBusy() ? setIsAsking(true) : go()), dialog: { open: isAsking, onRefresh: go, onClose: () => setIsAsking(false) } }
}

export default function RefreshDialog({ open, onRefresh, onClose, onCover }: ReturnType<typeof useRefreshPage>['dialog'] & { onCover?: (open: boolean) => void }) {
  const cover = useRef(onCover)
  cover.current = onCover
  useEffect(() => {
    if (!open) return
    cover.current?.(true)
    return () => cover.current?.(false)
  }, [open])
  return (
    <GlassDialog alert open={open} onOpenChange={(o) => !o && onClose()}>
      <GlassDialogContent>
        <GlassDialogTitle>{t('shared.version.ask')}</GlassDialogTitle>
        <GlassDialogFooter>
          <GlassDialogClose>{t('shared.do.cancel')}</GlassDialogClose>
          <GlassDialogClose variant="solid" onClick={onRefresh}>
            {t('shared.do.refresh')}
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
