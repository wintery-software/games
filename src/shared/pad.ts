// The pad a phone plays a game with when it has no keyboard or controller (components/Pad.tsx): a stick
// under the left thumb, and round buttons under the right. The pad knows nothing of the game: it says only
// which action is held down or let go (PadHold), and the game does what that means to it (a Flash game
// holds a key down; a game of our own moves its piece).

/** The stick's ways. */
export const WAYS = ['up', 'right', 'down', 'left'] as const
export type Way = (typeof WAYS)[number]

/** What a button does: its name and icon follow from it (components/Pad.tsx). */
export const BUTTON_ACTIONS = ['fire', 'attack', 'skill', 'guard', 'special', 'swap', 'reload', 'interact', 'restart', 'jump', 'bomb', 'pause', 'confirm', 'cancel'] as const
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
 * The pad a game asks for: a stick of four ways (one at a time) or eight (two together), or none for a game played
 * with the mouse (a finger on a phone) and its buttons only; and its buttons, the one used most first: nearest the
 * thumb, at the row's right or the arc's foot, and lowest held sideways.
 */
export type PadLayout = { stick: Stick | null; buttons: ButtonAction[]; buttonLayout: ButtonLayout; leastHoldMs: number }

/**
 * How the stick takes a thumb: its ways (4, one at a time; 8, two together on the diagonals); how far its knob
 * goes (`reachPx`); how far the thumb goes before a way is held (`deadPx`), and how near the middle it comes back
 * before a held way is let go (`letGoPx`); how far past its slice's edge a held way still holds (`keepDeg`), so a
 * thumb resting on an edge holds one way, not each in turn.
 */
export type Stick = { ways: 4 | 8; reachPx: number; deadPx: number; letGoPx: number; keepDeg: number }

/** The stick where a game says nothing of it: four ways, as most games are played. */
export const STICK_DEFAULTS: Stick = { ways: 4, reachPx: 40, deadPx: 12, letGoPx: 7, keepDeg: 12 }

/** The least time an action is held (ms), where a game says nothing of it: a phone may tell a quick tap's touch and its lifting at once, and a game that reads the keys once a frame would miss it. */
export const LEAST_HOLD_MS = 100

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

/** How far apart two angles are (rad, 0 to π). */
const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/**
 * The ways a thumb at (x, y) from the stick's middle holds: none within `deadPx` of it; with four ways the one it
 * points nearest; with eight, up to two, by 45° slices. What is `held` already holds `keepDeg` past its slice's
 * edge, and down to `letGoPx` from the middle.
 */
export function waysOf(x: number, y: number, stick: Stick, held: readonly Way[] = []): Way[] {
  if (Math.hypot(x, y) < (held.length ? stick.letGoPx : stick.deadPx)) return []
  const angle = Math.atan2(y, x)
  const slices = SLICES[stick.ways]
  const kept = slices.find((s) => s.ways.length === held.length && s.ways.every((w) => held.includes(w)))
  if (kept && apart(angle, kept.angle) <= Math.PI / stick.ways + (stick.keepDeg * Math.PI) / 180) return kept.ways
  return slices.reduce((a, b) => (apart(angle, b.angle) < apart(angle, a.angle) ? b : a)).ways
}
