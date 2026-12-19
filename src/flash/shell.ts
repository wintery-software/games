import type { RuffleElement } from './ruffle'

// The calls a game's shell (scripts/flash-shell.mjs) puts on its player, through which the page reads and
// moves the game it loaded into _level1.

/** The game's root, where its shell loads it. */
export const ROOT = '_level1'

/** The shell's calls, on the player once the shell runs. */
export type Shell = {
  shellGet: (path: string) => unknown
  shellSet: (path: string, value: unknown) => void
  shellGoto: (path: string, frame: number) => void
  shellKeys: (path: string) => string
}

/** The player's shell, once it runs. */
export const shellIn = (player: RuffleElement | null) => (player && 'shellGet' in player ? (player as RuffleElement & Shell) : null)
