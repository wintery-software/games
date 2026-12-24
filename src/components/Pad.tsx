import { type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import type { IconSvgElement } from '@hugeicons/react'
import {
  ArrowDown01Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  ArrowUpDoubleIcon,
  BombIcon,
  BinocularsIcon,
  BulletIcon,
  Cancel01Icon,
  FireIcon,
  HandPointingRight01Icon,
  PunchIcon,
  ReloadIcon,
  Shield01Icon,
  ExchangeIcon,
  PauseIcon,
  RepeatIcon,
  Rocket02Icon,
  StopIcon,
  Logout03Icon,
  Tick02Icon,
} from '@hugeicons/core-free-icons'

import { Icon } from '@/components/Icon'
import { CHOSEN } from '@/components/accent'
import { Disc } from '@/components/Disc'
import type { Forms } from '@/components/GameBase'
import { GlassButton, GlassCard, GlassMenuGroup, GlassMenuLabel, GlassMenuRadioGroup, GlassMenuRadioItem } from '@/components/kit'
import { useLook } from '@/components/look'
import { SettingsChoice } from '@/components/SettingsRows'
import { useCoarse } from '@/components/useCoarse'
import { useSettings } from '@/components/useSettings'
import { t } from '@/i18n'
import { type ButtonAction, type PadHold, type PadLayout, type PadClock, type PadPoint, type PadStyle, type Stick, type Way, isRunAt, PAD_STYLES, pacedHold, pointOf, WAYS, waysOf } from '@/shared/pad'

// The pad a game is played with on a phone (shared/pad.ts): a stick under the left thumb and a round button
// for each of the game's actions under the right, each holding its action for as long as it is pressed. Any
// game can have it: it asks for a layout and hears what is held (usePad). Neither ever takes the focus from
// the game: some (a Flash game in Ruffle) hear the keyboard only while they have it.

/** Each button's icon (its name, its accessible label: `shared.pad.act`). Another icon library changes only this. */
export const PAD_BUTTONS: Record<ButtonAction, IconSvgElement> = {
  fire: BulletIcon,
  aim: BinocularsIcon,
  attack: PunchIcon,
  skill: FireIcon,
  guard: Shield01Icon,
  special: Rocket02Icon,
  swap: ExchangeIcon,
  reload: ReloadIcon,
  interact: HandPointingRight01Icon,
  restart: RepeatIcon,
  jump: ArrowUpDoubleIcon,
  brake: StopIcon,
  getOut: Logout03Icon,
  bomb: BombIcon,
  pause: PauseIcon,
  confirm: Tick02Icon,
  cancel: Cancel01Icon,
}

/** The width of the ways' square: the stick's round, or the four arrows' cross (px). */
const WAYS_D = 136
const KNOB_D = 56
/** Past the arrows' outer edges a thumb runs, in a game one runs in: on them it would each time. */
const ARROWS_RUN_PX = WAYS_D / 2
/** The arrows' cross: each arrow round, 40 px, 8 px clear of the next. */
const ARROW_D = 40
const ARROW_AT: Record<Way, { left: number; top: number }> = {
  up: { left: (WAYS_D - ARROW_D) / 2, top: 0 },
  right: { left: WAYS_D - ARROW_D, top: (WAYS_D - ARROW_D) / 2 },
  down: { left: (WAYS_D - ARROW_D) / 2, top: WAYS_D - ARROW_D },
  left: { left: 0, top: (WAYS_D - ARROW_D) / 2 },
}
// A keyboard playing: a page cannot tell whether one is there, only that a key was pressed. A real key pressed
// (not one the pad sends, nor one typed into a field) puts the pad away on every game; a finger on the screen
// brings it back.
let isKeyboardPlaying = false
const keyboardListeners = new Set<() => void>()
function setKeyboardPlaying(is: boolean) {
  if (is === isKeyboardPlaying) return
  isKeyboardPlaying = is
  keyboardListeners.forEach((on) => on())
}
function onKeyboard(on: () => void) {
  if (!keyboardListeners.size) {
    addEventListener('keydown', onRealKey, true)
    addEventListener('pointerdown', onFinger, true)
  }
  keyboardListeners.add(on)
  return () => {
    keyboardListeners.delete(on)
    if (keyboardListeners.size) return
    removeEventListener('keydown', onRealKey, true)
    removeEventListener('pointerdown', onFinger, true)
  }
}
function onRealKey(e: KeyboardEvent) {
  const el = e.target as HTMLElement | null
  if (e.isTrusted && !(el?.isContentEditable || el?.closest?.('input, textarea, select'))) setKeyboardPlaying(true)
}
function onFinger(e: PointerEvent) {
  if (e.pointerType === 'touch') setKeyboardPlaying(false)
}
/** Whether a keyboard is playing now: a real key pressed since a finger last touched the screen. */
export function useKeyboardPlaying() {
  return useSyncExternalStore(onKeyboard, () => isKeyboardPlaying, () => false)
}

const ARROW_ICONS: Record<Way, IconSvgElement> = { up: ArrowUp01Icon, right: ArrowRight01Icon, down: ArrowDown01Icon, left: ArrowLeft01Icon }
/** A pad button or arrow while a finger holds it: the accent's fill (the stick's knob takes it too, while it holds a way). */
const PRESSED = CHOSEN

/**
 * The pad for a game, where GameBase places it: shown only on a screen touched with a finger, and put away while a
 * keyboard plays (`isShown`, see `useKeyboardPlaying`). Held
 * upright, the stick at the foot's left (`bottomLeft`) and the buttons at its right (`bottomRight`); held sideways
 * the buttons in the column at the right, and the stick (`sidewaysStick`) for the game to put at the left of its
 * table, at the foot: no column of GameBase's lies under the left thumb. And its item in the settings (`menu`), for
 * GameBase's `menu`, or as a row of a settings dialog (`setting`): a stick or four arrows. A thumb anywhere in `zone` (the room the game leaves at the lower left)
 * calls the stick up under it, as a phone game's stick does; it rests at its place until then. With the stick, not the
 * arrows, `onPoint` hears where the thumb points, after the ways it holds.
 */
export function usePad(layout: PadLayout, onHold: PadHold, zone?: PadZone | null, onPoint?: PadPoint): { isShown: boolean; bottomLeft?: Forms; bottomRight?: Forms; sidewaysStick: ReactNode; menu?: ReactNode; setting?: ReactNode } {
  const isCoarse = useCoarse()
  const isKeyboard = useKeyboardPlaying()
  const hold = usePacedHold(onHold, layout.leastHoldMs)
  // (A game played with the finger alone has no pad.)
  if (!isCoarse || isKeyboard || (!layout.stick && !layout.buttons.length)) return { isShown: false, sidewaysStick: null }
  const stick = layout.stick && <PadWays stick={layout.stick} onHold={hold} zone={zone} onPoint={onPoint} />
  // Held sideways, a column at the right: the one used most at its foot.
  const column = <div className="flex flex-col-reverse items-center gap-3"><PadButtons buttons={layout.buttons} onHold={hold} /></div>
  return {
    isShown: true,
    bottomLeft: stick ? { upright: stick, sideways: null } : undefined,
    bottomRight: layout.buttons.length
      ? {
          upright: layout.buttonLayout === 'arc' ? <PadArc buttons={layout.buttons} onHold={hold} /> : <div className="flex flex-row-reverse items-center gap-3"><PadButtons buttons={layout.buttons} onHold={hold} /></div>,
          sideways: column,
        }
      : undefined,
    sidewaysStick: stick,
    menu: stick ? <PadMenu /> : undefined,
    setting: stick ? <PadSetting /> : undefined,
  }
}

/** The browser's clock, for `pacedHold`. */
const CLOCK: PadClock = {
  now: () => performance.now(),
  after: (ms, run) => {
    const t = setTimeout(run, ms)
    return () => clearTimeout(t)
  },
}

/** `onHold`, paced (`pacedHold`): every tap held and let go long enough for the game to see it. */
function usePacedHold(onHold: PadHold, leastMs: number): PadHold {
  const holdNow = useRef(onHold)
  holdNow.current = onHold
  const paced = useRef<{ leastMs: number; hold: PadHold; stop: () => void }>(null)
  if (paced.current?.leastMs !== leastMs) {
    paced.current?.stop()
    paced.current = { leastMs, ...pacedHold((action, isDown) => holdNow.current(action, isDown), leastMs, CLOCK) }
  }
  // Let go of all at once when the pad goes.
  useEffect(() => () => paced.current?.stop(), [])
  return useCallback((action, isDown) => paced.current!.hold(action, isDown), [])
}

/** The settings' item for the pad: whether its ways are a stick or four arrows (kept for every game). */
export function PadMenu() {
  const [settings, change] = useSettings()
  return (
    <GlassMenuGroup>
      <GlassMenuLabel>{t('shared.pad.way')}</GlassMenuLabel>
      <GlassMenuRadioGroup value={settings.pad} onValueChange={(v) => change({ pad: v as PadStyle })}>
        <GlassMenuRadioItem value="stick" closeOnSelect>
          {t('shared.pad.stick')}
        </GlassMenuRadioItem>
        <GlassMenuRadioItem value="arrows" closeOnSelect>
          {t('shared.pad.arrows')}
        </GlassMenuRadioItem>
      </GlassMenuRadioGroup>
    </GlassMenuGroup>
  )
}

/** The same as a row of a settings dialog (SettingsRows.tsx). */
export function PadSetting() {
  const [settings, change] = useSettings()
  return (
    <SettingsChoice name={t('shared.pad.way')} options={PAD_STYLES.map((key) => ({ key, name: t(`shared.pad.${key}`) }))} value={settings.pad} onChange={(pad) => change({ pad })} />
  )
}

/**
 * The ways, as the player chose in the settings: a stick, or four arrows in a cross. Either way the thumb's way
 * from the middle holds that way, so a thumb slides from one arrow to the next as it does round the stick, and
 * with eight ways a corner between two arrows holds both.
 */
export function PadWays({ stick, onHold, zone, onPoint }: { stick: Stick; onHold: PadHold; zone?: PadZone | null; onPoint?: PadPoint }) {
  const [{ pad: style }] = useSettings()
  const isPixel = useLook() === 'pixel'
  const box = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  const ring = useRef<HTMLDivElement>(null)
  const held = useRef<Way[]>([])
  const [shown, setShown] = useState<Way[]>([])
  const isRunning = useRef(false)
  const [isRunShown, setIsRunShown] = useState(false)
  const from = useRef<{ id: number; x: number; y: number } | null>(null)
  const holdNow = useRef(onHold)
  holdNow.current = onHold

  const hold = (next: Way[]) => {
    for (const w of held.current) if (!next.includes(w)) holdNow.current(w, false)
    for (const w of next) if (!held.current.includes(w)) holdNow.current(w, true)
    held.current = next
    setShown(next)
  }
  const run = (is: boolean) => {
    if (is === isRunning.current) return
    isRunning.current = is
    setIsRunShown(is)
    holdNow.current('run', is)
  }
  const place = (x: number, y: number) => {
    const d = Math.hypot(x, y)
    const k = d > stick.reachPx ? stick.reachPx / d : 1
    if (knob.current) knob.current.style.transform = `translate(${x * k}px, ${y * k}px)`
  }
  const at = (e: React.PointerEvent) => {
    const f = from.current!
    const x = e.clientX - f.x
    const y = e.clientY - f.y
    place(x, y)
    hold(waysOf(x, y, stick, held.current))
    if (style === 'stick') onPoint?.(...pointOf(x, y, held.current))
    run(isRunAt(Math.hypot(x, y), stick.runPx && (style === 'stick' ? stick.runPx : ARROWS_RUN_PX), isRunning.current))
  }
  const end = () => {
    from.current = null
    if (ring.current) ring.current.style.transform = ''
    place(0, 0)
    run(false)
    hold([])
  }
  // Whatever is held is let go when the ways go, or change their look.
  useEffect(() => end, [style])

  // The stick comes to where the thumb lands (anywhere in `zone`, if any), its knob under it, and stays there
  // until the thumb lifts: the knob goes where the thumb goes, as far as its reach. The arrows' middle is where
  // they are drawn, so a thumb on one holds it at once.
  const handlers = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
      e.preventDefault()
      e.currentTarget.setPointerCapture(e.pointerId)
      const r = box.current!.getBoundingClientRect()
      const middle = { x: r.left + r.width / 2, y: r.top + r.height / 2 }
      from.current = style === 'stick' ? { id: e.pointerId, x: e.clientX, y: e.clientY } : { id: e.pointerId, ...middle }
      if (style === 'stick' && ring.current) ring.current.style.transform = `translate(${e.clientX - middle.x}px, ${e.clientY - middle.y}px)`
      at(e)
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (from.current?.id === e.pointerId) at(e)
    },
    onPointerUp: end,
    onPointerCancel: end,
    onLostPointerCapture: end,
  }
  const isZoned = style === 'stick' && !!zone

  return (
    <div
      ref={box}
      role="presentation"
      className={`relative grid touch-none place-items-center select-none ${isZoned ? 'pointer-events-none' : ''}`}
      // (The stick is touched where it is seen: in its round.)
      style={{ width: WAYS_D, height: WAYS_D, borderRadius: style === 'stick' ? '50%' : undefined }}
      {...(isZoned ? {} : handlers)}
    >
      {isZoned &&
        createPortal(
          <div
            role="presentation"
            className="fixed z-20 touch-none select-none"
            style={{ left: zone.left, top: zone.top, width: zone.right - zone.left, height: zone.bottom - zone.top }}
            {...handlers}
          />,
          document.body,
        )}
      {style === 'stick' ? (
        <div ref={ring} className="pointer-events-none absolute inset-0 grid place-items-center">
          {isPixel ? <Disc d={WAYS_D} edge={isRunShown ? 'fill-highlight' : undefined} className="opacity-60" /> : <GlassCard className={`absolute inset-0 rounded-full ${isRunShown ? 'ring-2 ring-highlight' : ''}`} />}
          <div ref={knob} className={`relative size-14 ${isPixel ? '' : `rounded-full ${shown.length ? 'bg-chosen' : 'bg-foreground/75'}`}`}>
            {isPixel && <Disc d={KNOB_D} body={shown.length ? 'fill-chosen' : 'fill-foreground'} className="opacity-85" />}
          </div>
        </div>
      ) : (
        WAYS.map((w) => (
          <GlassButton
            key={w}
            size="md"
            tabIndex={-1}
            aria-label={t(`shared.pad.ways.${w}`)}
            aria-pressed={shown.includes(w)}
            className={`pointer-events-none absolute w-10 !px-0 ${shown.includes(w) ? PRESSED : ''}`}
            style={ARROW_AT[w]}
          >
            <Icon icon={ARROW_ICONS[w]} />
          </GlassButton>
        ))
      )}
    </div>
  )
}

/** Where a thumb calls the stick up: a box on the screen (px from its left and top edges). */
export type PadZone = { left: number; top: number; right: number; bottom: number }

/** The arc's buttons: their round's width, the arc's radius (px), and how far apart they lie on it (rad). */
const BUTTON_D = 48
const ARC_R = 104
const ARC_STEP_RAD = (35 * Math.PI) / 180

/**
 * The buttons round the right thumb, as on a handheld console's face: on an arc about a point below and right of
 * them, the first at its lower left, the others up and out to its upper right.
 */
function PadArc({ buttons, onHold }: { buttons: ButtonAction[]; onHold: PadHold }) {
  // From the thumb's point: up and left (y down), each ARC_STEP_RAD on from the last, about the arc's middle.
  const spots = buttons.map((_, i) => {
    const angle = (5 * Math.PI) / 4 + (i - (buttons.length - 1) / 2) * ARC_STEP_RAD
    return { x: ARC_R * Math.cos(angle), y: ARC_R * Math.sin(angle) }
  })
  const left = Math.min(...spots.map((p) => p.x))
  const top = Math.min(...spots.map((p) => p.y))
  return (
    <div
      className="relative"
      style={{ width: Math.max(...spots.map((p) => p.x)) - left + BUTTON_D, height: Math.max(...spots.map((p) => p.y)) - top + BUTTON_D }}
    >
      {buttons.map((a, i) => (
        <div key={a} className="absolute" style={{ left: spots[i].x - left, top: spots[i].y - top }}>
          <PadButton action={a} onHold={onHold} />
        </div>
      ))}
    </div>
  )
}

/** The buttons: a round one for each action, held while it is pressed. */
export function PadButtons({ buttons, onHold }: { buttons: ButtonAction[]; onHold: PadHold }) {
  return buttons.map((a) => <PadButton key={a} action={a} onHold={onHold} />)
}

function PadButton({ action, onHold }: { action: ButtonAction; onHold: PadHold }) {
  const isDown = useRef(false)
  const [isPressed, setPressed] = useState(false)
  const holdNow = useRef(onHold)
  holdNow.current = onHold
  const set = (down: boolean) => {
    if (isDown.current === down) return
    isDown.current = down
    setPressed(down)
    holdNow.current(action, down)
  }
  useEffect(() => () => set(false), [])
  return (
    <GlassButton
      size="lg"
      className={`w-12 touch-none !px-0 ${isPressed ? PRESSED : ''}`}
      aria-label={t(`shared.pad.act.${action}`)}
      aria-pressed={isPressed}
      data-held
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
      <Icon icon={PAD_BUTTONS[action]} />
    </GlassButton>
  )
}
