import { useEffect, useRef, useState } from 'react'

import { useInstalled } from '@/components/installed'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogFooter, GlassDialogTitle } from '@/components/kit'
import type { RefreshWhen } from '@/components/NewVersion'
import { refresh } from '@/shared/newVersion'

// The page refreshed from the settings, where the site runs as an app of its own (installed.ts): the browser's own
// button is not there. With something going on that a refresh would spoil, it is asked first.

/** `ask`: what the button does; null where there is to be none. */
export function useRefreshPage(when: RefreshWhen) {
  const isInstalled = useInstalled()
  const [isAsking, setIsAsking] = useState(false)
  const go = () => void refresh({ leave: when.leave })
  return { ask: isInstalled ? () => (when.isBusy() ? setIsAsking(true) : go()) : null, dialog: { open: isAsking, onRefresh: go, onClose: () => setIsAsking(false) } }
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
        <GlassDialogTitle>游戏正在进行，确定刷新吗？</GlassDialogTitle>
        <GlassDialogFooter>
          <GlassDialogClose>取消</GlassDialogClose>
          <GlassDialogClose variant="solid" onClick={onRefresh}>
            刷新
          </GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
