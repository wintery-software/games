// The pad a phone plays a game with when it has no keyboard or controller (components/Pad.tsx): a stick
// under the left thumb, and round buttons under the right. The pad knows nothing of the game: it says only
// which action is held down or let go (PadHold), and the game does what that means to it (a Flash game
// holds a key down; a game of our own moves its piece).

/** The stick's ways. */
export const WAYS = ['up', 'right', 'down', 'left'] as const
export type Way = (typeof WAYS)[number]

/** What a button does: its name and icon follow from it (components/Pad.tsx). */
export const BUTTON_ACTIONS = ['fire', 'aim', 'attack', 'skill', 'guard', 'special', 'swap', 'reload', 'interact', 'restart', 'jump', 'brake', 'getOut', 'bomb', 'pause', 'confirm', 'cancel'] as const
export type ButtonAction = (typeof BUTTON_ACTIONS)[number]

/** Anything the pad holds: one of the stick's ways or a button's action. */
export type Action = Way | ButtonAction

/** What the pad says is held: an action, or `run`, the stick pushed right out (`runPx`). */
export type Held = Action | 'run'

export const isWay = (a: Held): a is Way => (WAYS as readonly string[]).includes(a)
/** Held with the stick, not a button. */
const isStick = (a: Held) => a === 'run' || isWay(a)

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
 * thumb resting on an edge holds one way, not each in turn. In a game one runs in, how far out the thumb holds
 * `run` too (`runPx`).
 */
export type Stick = { ways: 4 | 8; reachPx: number; deadPx: number; letGoPx: number; keepDeg: number; runPx?: number }

/** The stick where a game says nothing of it: four ways, as most games are played. */
export const STICK_DEFAULTS: Stick = { ways: 4, reachPx: 40, deadPx: 12, letGoPx: 7, keepDeg: 12 }

/** The least time an action is held (ms), where a game says nothing of it: a phone may tell a quick tap's touch and its lifting at once, and a game that reads the keys once a frame would miss it. */
export const LEAST_HOLD_MS = 100

/** How the player holds the ways: a stick, or four arrow buttons (the player's choice, kept in the settings). */
export const PAD_STYLES = ['stick', 'arrows'] as const
export type PadStyle = (typeof PAD_STYLES)[number]

/** What the pad tells the game: `action` held down (`isDown`), or let go. */
export type PadHold = (action: Held, isDown: boolean) => void
/** And, to a game that goes any way round, not by the ways alone, where the thumb on the stick points while it holds one: (x, y) a unit long, y up; (0, 0): nowhere. */
export type PadPoint = (x: number, y: number) => void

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

/** Where a thumb at (x, y) from the stick's middle (y down) points, while it holds some way (`PadPoint`). */
export function pointOf(x: number, y: number, held: readonly Way[]): [x: number, y: number] {
  const far = Math.hypot(x, y)
  return held.length && far ? [x / far, -y / far] : [0, 0]
}

/** How far back in a thumb that runs comes before it only walks (px): one resting at the edge does not do each in turn. */
const RUN_KEEP_PX = 8

/** Whether a thumb `far` from the stick's middle runs (`isRunning`: it does already). */
export const isRunAt = (far: number, runPx: number | undefined, isRunning: boolean) => runPx !== undefined && far >= runPx - (isRunning ? RUN_KEEP_PX : 0)

/** A clock to pace the pad by: the time now (ms), and a call after a while, which the returned function cancels. */
export type PadClock = { now: () => number; after: (ms: number, run: () => void) => () => void }

/** The quick taps that may wait their turn on one action, past the one it is on. */
const WAITING_TAPS = 2

/**
 * `onHold`, paced for a game that reads the keys once a frame: each action held for at least `leastMs`, and let go
 * for at least `leastMs` before it is held again, so the game sees every tap, however quick, held and let go. A tap
 * that comes sooner waits its turn (up to `WAITING_TAPS` of them). A button pressed just after another was let go,
 * or while another is held only for its least time (its finger already lifted), comes `leastMs` after that one is
 * let go: some games take a button only in a frame after one with no button held. `stop` lets go of all at once.
 */
export function pacedHold(onHold: PadHold, leastMs: number, clock: PadClock): { hold: PadHold; stop: () => void } {
  type State = { isHeld: boolean; changedAt: number; isPressed: boolean; taps: number; cancel?: () => void }
  const states = new Map<Held, State>()
  let buttonsFreeAt = -Infinity
  const stateOf = (action: Held) => {
    let s = states.get(action)
    if (!s) states.set(action, (s = { isHeld: false, changedAt: -Infinity, isPressed: false, taps: 0 }))
    return s
  }
  const step = (action: Held) => {
    const s = stateOf(action)
    s.cancel?.()
    s.cancel = undefined
    const now = clock.now()
    const later = (at: number) => (s.cancel = clock.after(at - now, () => step(action)))
    if (s.isHeld) {
      if (s.isPressed && !s.taps) return
      if (now < s.changedAt + leastMs) return later(s.changedAt + leastMs)
      s.isHeld = false
      s.changedAt = now
      if (!isStick(action)) buttonsFreeAt = now + leastMs
      onHold(action, false)
      if (s.taps) later(now + leastMs)
      return
    }
    if (!s.taps) return
    let at = s.changedAt + leastMs
    if (!isStick(action)) {
      at = Math.max(at, buttonsFreeAt)
      for (const [other, o] of states) if (other !== action && !isStick(other) && o.isHeld && !o.isPressed) at = Math.max(at, o.changedAt + 2 * leastMs)
    }
    if (now < at) return later(at)
    s.taps--
    s.isHeld = true
    s.changedAt = now
    onHold(action, true)
    if (!s.isPressed || s.taps) later(now + leastMs)
  }
  const hold: PadHold = (action, isDown) => {
    const s = stateOf(action)
    s.isPressed = isDown
    if (isDown) s.taps = Math.min(s.taps + 1, WAITING_TAPS + 1)
    step(action)
  }
  const stop = () => {
    for (const [action, s] of states) {
      s.cancel?.()
      if (s.isHeld) onHold(action, false)
    }
    states.clear()
  }
  return { hold, stop }
}
