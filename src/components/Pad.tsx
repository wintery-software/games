import { type ReactNode, useEffect, useRef } from 'react'
import type { IconSvgElement } from '@hugeicons/react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  ArrowDataTransferHorizontalIcon,
  ArrowUpDoubleIcon,
  Backpack03Icon,
  BombIcon,
  Cancel01Icon,
  Fire03Icon,
  PauseIcon,
  RepeatIcon,
  Tick02Icon,
} from '@hugeicons/core-free-icons'

import type { Forms } from '@/components/GameBase'
import { GlassButton, GlassCard } from '@/components/kit'
import { useCoarse } from '@/components/useCoarse'
import { type ButtonAction, type PadHold, type PadLayout, type Way, waysOf } from '@/shared/pad'

// The pad a game is played with on a phone (shared/pad.ts): a stick under the left thumb and a round button
// for each of the game's actions under the right, each holding its action for as long as it is pressed. Any
// game can have it: it asks for a layout and hears what is held (usePad). Neither ever takes the focus from
// the game: some (a Flash game in Ruffle) hear the keyboard only while they have it.

/** Each button's name (its accessible label) and icon. Another icon library changes only this. */
export const PAD_BUTTONS: Record<ButtonAction, { label: string; icon: IconSvgElement }> = {
  fire: { label: '射击', icon: Fire03Icon },
  item: { label: '道具', icon: Backpack03Icon },
  select: { label: '选择', icon: ArrowDataTransferHorizontalIcon },
  restart: { label: '重新开始', icon: RepeatIcon },
  jump: { label: '跳', icon: ArrowUpDoubleIcon },
  bomb: { label: '炸弹', icon: BombIcon },
  pause: { label: '暂停', icon: PauseIcon },
  confirm: { label: '确定', icon: Tick02Icon },
  cancel: { label: '取消', icon: Cancel01Icon },
}

/** The stick's width (px). */
const STICK_D = 132
/** How far the knob goes from the middle (px), and how far a thumb must go before a way is taken (a share of it). */
const REACH_PX = 40
const DEAD_ZONE = 0.3

/**
 * The pad for a game, where GameBase places it: shown only on a screen touched with a finger (`isShown`). Held
 * upright, the stick at the foot's left (`bottomLeft`) and the buttons at its right (`bottomRight`); held sideways
 * the buttons in the column at the right, and the stick (`sidewaysStick`) for the game to put at the left of its
 * table, at the foot: no column of GameBase's lies under the left thumb.
 */
export function usePad(layout: PadLayout, onHold: PadHold): { isShown: boolean; bottomLeft?: Forms; bottomRight?: Forms; sidewaysStick: ReactNode } {
  const isShown = useCoarse()
  if (!isShown) return { isShown, sidewaysStick: null }
  const stick = <PadStick ways={layout.ways} onHold={onHold} />
  const buttons = <PadButtons buttons={layout.buttons} onHold={onHold} />
  return {
    isShown,
    bottomLeft: { upright: stick, sideways: null },
    bottomRight: { upright: <div className="flex items-center gap-3">{buttons}</div>, sideways: <div className="flex flex-col items-center gap-3">{buttons}</div> },
    sidewaysStick: stick,
  }
}

/** The stick: the thumb's way from the stick's middle holds that way. */
export function PadStick({ ways, onHold }: { ways: 4 | 8; onHold: PadHold }) {
  const knob = useRef<HTMLDivElement>(null)
  const held = useRef<Way[]>([])
  const from = useRef<{ id: number; x: number; y: number } | null>(null)
  const holdNow = useRef(onHold)
  holdNow.current = onHold

  const hold = (next: Way[]) => {
    for (const w of held.current) if (!next.includes(w)) holdNow.current(w, false)
    for (const w of next) if (!held.current.includes(w)) holdNow.current(w, true)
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
        hold(waysOf(x, y, ways, REACH_PX * DEAD_ZONE))
      }}
      onPointerMove={(e) => {
        const f = from.current
        if (!f || f.id !== e.pointerId) return
        const x = e.clientX - f.x
        const y = e.clientY - f.y
        place(x, y)
        hold(waysOf(x, y, ways, REACH_PX * DEAD_ZONE))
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

/** The buttons: a round one for each action, held while it is pressed. */
export function PadButtons({ buttons, onHold }: { buttons: ButtonAction[]; onHold: PadHold }) {
  return buttons.map((a) => <PadButton key={a} action={a} onHold={onHold} />)
}

function PadButton({ action, onHold }: { action: ButtonAction; onHold: PadHold }) {
  const isDown = useRef(false)
  const holdNow = useRef(onHold)
  holdNow.current = onHold
  const set = (down: boolean) => {
    if (isDown.current === down) return
    isDown.current = down
    holdNow.current(action, down)
  }
  useEffect(() => () => set(false), [])
  return (
    <GlassButton
      size="lg"
      className="w-12 touch-none !px-0"
      aria-label={PAD_BUTTONS[action].label}
      onPointerDown={(e) => {
        // (Not taking the focus from the game.)
        e.preventDefault()
        e.currentTarget.setPointerCapture(e.pointerId)
        set(true)
      }}
      onPointerUp={() => set(false)}
      onPointerCancel={() => set(false)}
      onLostPointerCapture={() => set(false)}
    >
      <HugeiconsIcon icon={PAD_BUTTONS[action].icon} />
    </GlassButton>
  )
}
