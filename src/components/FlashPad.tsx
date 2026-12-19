import { useEffect, useRef } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassButton, GlassCard } from '@/components/kit'
import { BUTTONS, type Way } from '@/flash/actions'
import { type Game, KEYS, type Key, type PadButton } from '@/flash/games'

// A Flash game played on a phone, with no keyboard: a stick for four keys (the arrow keys, mostly), under
// the left thumb, and a round button for each other key the game uses (flash/games.json), under the right. Each holds its
// key down in the game for as long as it is pressed, as a key on a keyboard would be.

/** Holds `key` down in the game (`isDown`), or lets it go. */
export type Press = (key: Key, isDown: boolean) => void

/** The stick's width (px). */
const STICK_D = 132
/** How far the knob goes from the middle (px), and how far a thumb must go before a way is taken (a share of it). */
const REACH_PX = 40
const DEAD_ZONE = 0.3

/** The ways a thumb at (x, y) from the middle holds: one, the nearer axis's, with `ways` 4; else up to two, by 45° slices. */
function waysOf(x: number, y: number, ways: 4 | 8): Way[] {
  if (Math.hypot(x, y) < REACH_PX * DEAD_ZONE) return []
  if (ways === 4) return Math.abs(x) > Math.abs(y) ? [x > 0 ? 'right' : 'left'] : [y > 0 ? 'down' : 'up']
  const slice = Math.round(Math.atan2(y, x) / (Math.PI / 4))
  const bySlice: Record<number, Way[]> = { 0: ['right'], 1: ['right', 'down'], 2: ['down'], 3: ['left', 'down'], 4: ['left'], [-4]: ['left'], [-3]: ['left', 'up'], [-2]: ['up'], [-1]: ['right', 'up'] }
  return bySlice[slice]
}

/** The stick: the thumb's way from the stick's middle holds the keys the game gives that way. */
export function FlashStick({ stick, press }: { stick: Game['stick']; press: Press }) {
  const { ways } = stick
  const knob = useRef<HTMLDivElement>(null)
  const held = useRef<Way[]>([])
  const from = useRef<{ id: number; x: number; y: number } | null>(null)
  const pressNow = useRef(press)
  pressNow.current = press

  const hold = (next: Way[]) => {
    for (const w of held.current) if (!next.includes(w)) pressNow.current(KEYS[stick[w]], false)
    for (const w of next) if (!held.current.includes(w)) pressNow.current(KEYS[stick[w]], true)
    held.current = next
  }
  const place = (x: number, y: number) => {
    const d = Math.hypot(x, y)
    const k = d > REACH_PX ? REACH_PX / d : 1
    if (knob.current) knob.current.style.transform = `translate(${x * k}px, ${y * k}px)`
  }
  const end = () => {
    from.current = null
    place(0, 0)
    hold([])
  }
  // Whatever is held is let go when the stick goes.
  useEffect(() => end, [])

  return (
    <div
      role="presentation"
      className="relative grid touch-none place-items-center select-none"
      style={{ width: STICK_D, height: STICK_D }}
      onPointerDown={(e) => {
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        // The middle is where the stick is drawn: a thumb that lands off it already holds that way.
        const r = e.currentTarget.getBoundingClientRect()
        from.current = { id: e.pointerId, x: r.left + r.width / 2, y: r.top + r.height / 2 }
        const x = e.clientX - from.current.x
        const y = e.clientY - from.current.y
        place(x, y)
        hold(waysOf(x, y, ways))
      }}
      onPointerMove={(e) => {
        const f = from.current
        if (!f || f.id !== e.pointerId) return
        const x = e.clientX - f.x
        const y = e.clientY - f.y
        place(x, y)
        hold(waysOf(x, y, ways))
      }}
      onPointerUp={end}
      onPointerCancel={end}
      onLostPointerCapture={end}
    >
      <GlassCard className="pointer-events-none absolute inset-0 rounded-full" />
      <div ref={knob} className="pointer-events-none relative size-14 rounded-full bg-white/75 transition-transform duration-75 ease-out" />
    </div>
  )
}

/** The game's other keys: a round button for each, its key held down while it is pressed. */
export function FlashButtons({ buttons, press }: { buttons: PadButton[]; press: Press }) {
  return buttons.map((b) => <FlashButton key={b.key} button={b} press={press} />)
}

function FlashButton({ button, press }: { button: PadButton; press: Press }) {
  const isDown = useRef(false)
  const pressNow = useRef(press)
  pressNow.current = press
  const set = (down: boolean) => {
    if (isDown.current === down) return
    isDown.current = down
    pressNow.current(KEYS[button.key], down)
  }
  useEffect(() => () => set(false), [])
  return (
    <GlassButton
      size="lg"
      className="w-12 touch-none !px-0"
      aria-label={BUTTONS[button.action].label}
      onPointerDown={(e) => {
        // Never taking the focus from the game: Ruffle hears the keys only while it has it.
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        set(true)
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)}
    >
      <HugeiconsIcon icon={BUTTONS[button.action].icon} />
    </GlassButton>
  )
}
