import type { RuffleElement } from './ruffle'

// The calls a game's shell (scripts/flash-shell.mjs) puts on its player, through which the page reads and
// moves the game it loaded into _level1.

/** The game's root, where its shell loads it. */
export const ROOT = '_level1'

/**
 * What a button that starts changing a key sets on the shell, in a game that lists them (games.json `keyChange`;
 * the same in scripts/flash-remake.mjs).
 */
export const KEY_CHANGE_PATH = '_level0.shellKeyChange'

/** The shell's calls, on the player once the shell runs. */
export type Shell = {
  shellGet: (path: string) => unknown
  shellSet: (path: string, value: unknown) => void
  shellGoto: (path: string, frame: number) => void
  shellKeys: (path: string) => string
  /** Which kinds of sound play from now on (scripts/flash-shell.mjs). */
  shellSounds: (music: boolean, effects: boolean) => void
  /** Stops all that plays now. */
  shellStopSounds: () => void
  /** The music last started, started again as it was. */
  shellReplay: () => void
}

/** The player's shell, once it runs. */
export const shellIn = (player: RuffleElement | null) => (player && 'shellGet' in player ? (player as RuffleElement & Shell) : null)
