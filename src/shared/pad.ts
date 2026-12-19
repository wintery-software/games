// The pad a phone plays a game with when it has no keyboard or controller (components/Pad.tsx): a stick
// under the left thumb, and round buttons under the right. The pad knows nothing of the game: it says only
// which action is held down or let go (PadHold), and the game does what that means to it (a Flash game
// holds a key down; a game of our own moves its piece).

/** The stick's ways. */
export const WAYS = ['up', 'right', 'down', 'left'] as const
export type Way = (typeof WAYS)[number]

/** What a button does: its name and icon follow from it (components/Pad.tsx). */
export const BUTTON_ACTIONS = ['fire', 'special', 'swap', 'restart', 'jump', 'bomb', 'pause', 'confirm', 'cancel'] as const
export type ButtonAction = (typeof BUTTON_ACTIONS)[number]

/** Anything the pad holds: one of the stick's ways or a button's action. */
export type Action = Way | ButtonAction

export const isWay = (a: Action): a is Way => (WAYS as readonly string[]).includes(a)

/** The pad a game asks for: a stick of four ways (one at a time) or eight (two together), and its buttons, in order. */
export type PadLayout = { ways: 4 | 8; buttons: ButtonAction[] }

/** How the player holds the ways: a stick, or four arrow buttons (the player's choice, kept in the settings). */
export const PAD_STYLES = ['stick', 'arrows'] as const
export type PadStyle = (typeof PAD_STYLES)[number]

/** What the pad tells the game: `action` held down (`isDown`), or let go. */
export type PadHold = (action: Action, isDown: boolean) => void

/**
 * The ways a thumb at (x, y) from the stick's middle holds: none within `dead` of it; with four ways the one of
 * the nearer axis; with eight, up to two, by 45° slices.
 */
export function waysOf(x: number, y: number, ways: 4 | 8, dead: number): Way[] {
  if (Math.hypot(x, y) < dead) return []
  if (ways === 4) return Math.abs(x) > Math.abs(y) ? [x > 0 ? 'right' : 'left'] : [y > 0 ? 'down' : 'up']
  const slice = Math.round(Math.atan2(y, x) / (Math.PI / 4))
  const bySlice: Record<number, Way[]> = { 0: ['right'], 1: ['right', 'down'], 2: ['down'], 3: ['left', 'down'], 4: ['left'], [-4]: ['left'], [-3]: ['left', 'up'], [-2]: ['up'], [-1]: ['right', 'up'] }
  return bySlice[slice]
}
