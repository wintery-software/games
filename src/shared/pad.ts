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

/**
 * How a game's buttons are laid out under the right thumb: in a row, or round the thumb in an arc, the first
 * lowest and furthest in, the others up and out from it (as on a handheld console's face).
 */
export const BUTTON_LAYOUTS = ['row', 'arc'] as const
export type ButtonLayout = (typeof BUTTON_LAYOUTS)[number]

/**
 * The pad a game asks for: a stick of four ways (one at a time) or eight (two together), and its buttons, the one
 * used most first: nearest the thumb, at the row's right or the arc's foot, and lowest held sideways.
 */
export type PadLayout = { ways: 4 | 8; buttons: ButtonAction[]; buttonLayout: ButtonLayout }

/** How the player holds the ways: a stick, or four arrow buttons (the player's choice, kept in the settings). */
export const PAD_STYLES = ['stick', 'arrows'] as const
export type PadStyle = (typeof PAD_STYLES)[number]

/** What the pad tells the game: `action` held down (`isDown`), or let go. */
export type PadHold = (action: Action, isDown: boolean) => void

/** The ways' slices round the stick, each with its middle's angle (rad, y down) and the ways it holds. */
const SLICES: Record<4 | 8, { angle: number; ways: Way[] }[]> = {
  4: [
    { angle: 0, ways: ['right'] },
    { angle: Math.PI / 2, ways: ['down'] },
    { angle: Math.PI, ways: ['left'] },
    { angle: -Math.PI / 2, ways: ['up'] },
  ],
  8: [
    { angle: 0, ways: ['right'] },
    { angle: Math.PI / 4, ways: ['right', 'down'] },
    { angle: Math.PI / 2, ways: ['down'] },
    { angle: (3 * Math.PI) / 4, ways: ['left', 'down'] },
    { angle: Math.PI, ways: ['left'] },
    { angle: (-3 * Math.PI) / 4, ways: ['left', 'up'] },
    { angle: -Math.PI / 2, ways: ['up'] },
    { angle: -Math.PI / 4, ways: ['right', 'up'] },
  ],
}

/** How far past its slice's edge a held way still holds (rad), so a thumb on the edge does not flick between two. */
const KEEP_RAD = (12 * Math.PI) / 180
/** How near the middle a held way still holds: a share of `dead`. */
const KEEP_DEAD = 0.6

/** How far apart two angles are (rad, 0 to π). */
const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/**
 * The ways a thumb at (x, y) from the stick's middle holds: none within `dead` of it; with four ways the one it
 * points nearest; with eight, up to two, by 45° slices. What is `held` already holds a little past its slice's
 * edge, and a little nearer the middle, so a thumb resting on an edge holds one way, not each in turn.
 */
export function waysOf(x: number, y: number, ways: 4 | 8, dead: number, held: readonly Way[] = []): Way[] {
  if (Math.hypot(x, y) < (held.length ? dead * KEEP_DEAD : dead)) return []
  const angle = Math.atan2(y, x)
  const slices = SLICES[ways]
  const kept = slices.find((s) => s.ways.length === held.length && s.ways.every((w) => held.includes(w)))
  if (kept && apart(angle, kept.angle) <= Math.PI / ways + KEEP_RAD) return kept.ways
  return slices.reduce((a, b) => (apart(angle, b.angle) < apart(angle, a.angle) ? b : a)).ways
}
