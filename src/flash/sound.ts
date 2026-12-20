import { useEffect, useRef } from 'react'

import type { Game } from './games'
import type { RuffleElement } from './ruffle'
import { ROOT, shellIn } from './shell'

// A Flash game's sound, as the player's settings have it. A game without music (games.json) is all effects: as
// loud as they are on or off. A game with music has its kinds of sound told apart in its shell
// (scripts/flash-shell.mjs): what a script starts plays by its kind's setting; music on the root's timeline,
// over its frames (`music.frames`), by the music's.

/** How often the game's frame is looked at, for music on its timeline (ms). */
const WATCH_MS = 200

export function useFlashSound(game: Game, player: RuffleElement | null, music: boolean, effects: boolean) {
  const was = useRef<{ music: boolean } | null>(null)

  useEffect(() => {
    if (!player) return
    if (!game.music) {
      player.ruffle().volume = effects ? 1 : 0
      return
    }
    const frames = game.music.frames
    const isOverMusic = () => {
      const frame = shellIn(player)?.shellGet(`${ROOT}._currentframe`)
      return !!frames && typeof frame === 'number' && frame >= frames[0] && frame <= frames[1]
    }
    const apply = () => {
      const shell = shellIn(player)
      if (!shell) return false
      shell.shellSounds(music, effects)
      // Turned off, the music playing now stops; turned on, the last started plays again. (Music on the
      // timeline is only made quiet: stopped, it would not come back.)
      if (was.current && was.current.music !== music && !isOverMusic()) {
        if (music) shell.shellReplay()
        else shell.shellStopSounds()
      }
      was.current = { music }
      return true
    }
    const volume = () => (player.ruffle().volume = (isOverMusic() ? music : music || effects) ? 1 : 0)
    let isSet = apply()
    volume()
    const t = setInterval(() => {
      if (!isSet) isSet = apply()
      volume()
    }, WATCH_MS)
    return () => clearInterval(t)
  }, [game, player, music, effects])
}
