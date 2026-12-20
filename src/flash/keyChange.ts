import { useEffect, useState } from 'react'

import type { Game } from './games'
import type { RuffleElement } from './ruffle'
import { KEY_CHANGE_PATH, shellIn } from './shell'

// A game with key settings of its own (games.json `keyChange`): a key changed there is one the pad no longer
// presses. Its buttons that start changing a key tell the shell (scripts/flash-remake.mjs), and the page asks the
// player to agree to it the first time, while the game waits for the new key.

/** How often the page looks whether a key change has started (ms). */
const LOOK_MS = 200

/** Whether the player is being told what changing a key does (`isAsking`), and their agreeing to it, after which they are not asked again. */
export function useKeyChange(game: Game, player: RuffleElement | null) {
  const [isAsking, setAsking] = useState(false)
  const [hasAgreed, setAgreed] = useState(false)
  useEffect(() => {
    if (!game.keyChange || !player || hasAgreed) return
    const t = setInterval(() => {
      const shell = shellIn(player)
      if (shell?.shellGet(KEY_CHANGE_PATH) !== true) return
      shell.shellSet(KEY_CHANGE_PATH, false)
      setAsking(true)
    }, LOOK_MS)
    return () => clearInterval(t)
  }, [game, player, hasAgreed])
  const agree = () => {
    setAgreed(true)
    setAsking(false)
    // The game waits for the new key: it hears keys only while it holds the focus.
    player?.focus({ preventScroll: true })
  }
  return { isAsking, agree }
}
