import { type ReactNode, useEffect } from 'react'

import { toast } from '@/components/kit'
import { t } from '@/i18n'

// What a game says of its state, the same in every game: one line in a toast, at the top in the middle,
// just under the game's own top row (GameBase puts the toaster there).

/** What a word says, as a string: the same for two that say the same. */
export const keyOfWord = (text: ReactNode) => JSON.stringify(text, (key, value) => (key.startsWith('_') ? undefined : typeof value === 'function' ? value.name : value))

/** A word that goes again by itself: someone came or went, a foul, a link copied. Said again while it is still there, it stays for longer: there are never two of it. What takes the place of another word has its `id`. */
export const notify = (text: ReactNode, ms = 2000, id = keyOfWord(text)) => toast(text, { id, duration: ms })

/** While the connection is down: a word that stays until it is back. */
export function useReconnecting(down: boolean) {
  useEffect(() => {
    if (!down) return
    const id = toast(t('shared.status.reconnecting'), { duration: Infinity })
    return () => toast.dismiss(id)
  }, [down])
}
