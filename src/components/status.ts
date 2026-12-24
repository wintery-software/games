import { type ReactNode, useEffect } from 'react'

import { toast } from '@/components/kit'
import { t } from '@/i18n'

// What a game says of its state, the same in every game: one line in a toast, at the top in the middle,
// just under the game's own top row (GameBase puts the toaster there).

/** A word that goes again by itself: someone came or went, a foul, a link copied. */
export const notify = (text: ReactNode, ms = 2000) => toast(text, { duration: ms })

/** While the connection is down: a word that stays until it is back. */
export function useReconnecting(down: boolean) {
  useEffect(() => {
    if (!down) return
    const id = toast(t('shared.status.reconnecting'), { duration: Infinity })
    return () => toast.dismiss(id)
  }, [down])
}
