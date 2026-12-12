// The site's one audio context: every sound (the menus', the table's, the cards' and the music)
// plays through it, as an app has one audio session.
//
// - iOS 17+: a game's sound, not media. The session is 'ambient' before the context is made: it
//   mixes with whatever else is playing, keeps out of the system's media player (which 'playback'
//   brings up), and the silent switch mutes it, as a game's should. It is set once, before anything
//   plays, and never changed under a running context.
// - Browsers start audio only from a user gesture: a click, a key, the end of a touch, or a mouse
//   button going down (a finger going down does not count). Each of those tries until it runs,
//   and iOS also needs a sound played inside it.
// - Away from the page (another app, the home screen), the context is let go, and back, the next
//   gesture makes a new one. iOS can have the device at another sample rate by then, and a context
//   kept from before plays through a resampler: distorted (WebKit bugs 154538 and 215314).
//
// Each user builds its own chain on each new context (onAudio). Decoded clips (AudioBuffer) belong
// to no context: they are kept.

let ctx: AudioContext | null = null
let asked = -Infinity
const starts = new Set<(c: AudioContext) => void>()
const ends = new Set<() => void>()

function make() {
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession
  if (session && session.type !== 'ambient') session.type = 'ambient'
  ctx = new AC({ latencyHint: 'interactive' })
  for (const f of starts) f(ctx)
  return ctx
}

/** The context, if there is one now (made by a gesture: wake). */
export function audio() {
  return ctx
}

/** When a gesture last asked the context to run (performance.now()): a sound made just after may wait for it. */
export function askedAt() {
  return asked
}

/** `start` with each new context (and the one now, if any); `end` as it goes, while it still plays. */
export function onAudio(start: (c: AudioContext) => void, end?: () => void) {
  starts.add(start)
  if (end) ends.add(end)
  if (ctx) start(ctx)
  return () => {
    starts.delete(start)
    if (end) ends.delete(end)
  }
}

/** Has the context run: called from a user gesture. The context, or null where there is no Web Audio. */
export function wake() {
  if (typeof window === 'undefined') return null
  const c = ctx ?? make()
  if (!c || c.state === 'running') return c
  asked = performance.now()
  void c.resume().catch(() => {})
  // A silent sample inside the gesture: older iOS opens the output only then.
  const src = c.createBufferSource()
  src.buffer = c.createBuffer(1, 1, 22050)
  src.connect(c.destination)
  src.start(0)
  return c
}

if (typeof window !== 'undefined') {
  const opts = { capture: true, passive: true }
  for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown'] as const) addEventListener(e, () => void wake(), opts)
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden' || !ctx) return
    for (const f of ends) f()
    const c = ctx
    ctx = null
    void c.close().catch(() => {})
  })
}
