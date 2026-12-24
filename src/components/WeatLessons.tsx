import { type ReactNode, useEffect, useRef, useState } from 'react'
import { ArrowExpand01Icon, BubbleChatIcon, Cancel01Icon, Cursor01Icon, Touch05Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { cn } from 'cn'

import { ACCENT, CHOSEN } from '@/components/accent'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem } from '@/components/kit'
import { PAD_BUTTONS } from '@/components/Pad'
import { useMap } from '@/components/useWeatMap'
import { CHANNEL_COLOURS } from '@/components/WeatChat'
import { useLandscapePhone } from '@/components/layout'
import { useSettings } from '@/components/useSettings'
import { Keyed } from '@/components/WeatKey'
import { Compass, type TurnCompass } from '@/components/WeatCompass'
import { MenuPicture } from '@/components/WeatMenu'
import { PackBar, type PictureOf, Slot } from '@/components/WeatPack'
import { t } from '@/i18n'
import { CHANNELS } from '@/weat/chat'
import { type GearKind, gunAt, HAND_SLOTS, type Stack } from '@/weat/gear'
import type { Land } from '@/weat/land'
import { BULLET_ICON } from '@/weat/bulletIcon'
import { type Control, LESSON_REST, LessonPlay, type LessonShown, thing } from '@/weat/lessonPlay'
import { capName, type Lesson, LESSONS, lessonText } from '@/weat/lessons'
import { mapTurnOf, NORTH_UP, northOnMap } from '@/weat/map'
import { NOTHING, type Play } from '@/weat/play'
import { ringIn } from '@/weat/ring'
import { BODY, CONTROL, GROUND, KEY, LABEL, NAME } from '@/weat/style'

// How Weat is played: a small stage where the thing chosen is done over and over (weat/lessons.ts), as anycube's lessons
// are, with the keys, the mouse or the finger that does it shown over it. Its controls are pictures of the game's.

/** What a keyboard's or the mouse's button looks like, and one held; a control of the screen, and one under the finger. */
const CAP = cn(LABEL, 'flex h-7 min-w-7 items-center justify-center px-1.5 py-0')
const CAP_HELD = `translate-y-px ${ACCENT}`
const BUTTON = `flex size-11 items-center justify-center ${CONTROL} bg-secondary text-secondary-foreground transition-transform duration-100 [&_svg]:size-5`
const BUTTON_PRESSED = `scale-90 ${ACCENT}`
const STICK_PX = 20
const SMALL_MAP_SCALE = 1.1
const OPEN_MAP_SCALE = 0.7
const IN_FRIDGE: GearKind[] = ['apple', 'water', 'sandwich', 'soda']

/** As large as there is room for it. */
export function Lessons({ play, isTouch, pictureOf }: { play: Play; isTouch: boolean; pictureOf: PictureOf }) {
  const [at, setAt] = useState(LESSONS[0])
  const [{ useBy }] = useSettings()
  const isHeld = useBy === 'hold'
  const lesson: Lesson = isHeld && at.scriptByHolding ? { ...at, script: at.scriptByHolding } : at
  const isSideways = useLandscapePhone()
  const text = lessonText(at, { isTouch, isSideways, isHeld })
  return (
    <div className="flex flex-1 flex-col gap-4 landscape-phone:grid landscape-phone:grid-cols-[1.2fr_1fr] landscape-phone:[&:not(:lang(zh))]:grid-cols-[1fr_1.4fr]">
      <div className="relative min-h-56 w-full flex-1 overflow-hidden rounded-2xl bg-secondary landscape-phone:min-h-0">{play.land && <Picture {...{ play, land: play.land, lesson, isTouch, pictureOf }} />}</div>
      <div className="flex flex-col gap-4 landscape-phone:gap-2">
        {/* (As tall for a short one as for a long one: nothing under it moves.) */}
        <p className={cn(BODY, 'min-h-36 whitespace-pre-line landscape-phone:min-h-0 landscape-phone:leading-5')}>{isTouch ? text : <Keyed text={text} />}</p>
        <div role="group" aria-label={t('weat.lesson.how')} className="grid grid-cols-6 gap-2 max-sm:[&:not(:lang(zh))]:grid-cols-4 landscape-phone:mt-auto landscape-phone:grid-cols-4 landscape-phone:[&:not(:lang(zh))]:grid-cols-3">
          {LESSONS.map((l) => (
            <GlassButton key={l.key} aria-pressed={l === at} className={cn('min-w-0 !px-1', l === at && CHOSEN)} onClick={() => setAt(l)}>
              {t(`weat.lesson.${l.key}.title`)}
            </GlassButton>
          ))}
        </div>
      </div>
    </div>
  )
}

function Picture({ play, land, lesson, isTouch, pictureOf }: { play: Play; land: Land; lesson: Lesson; isTouch: boolean; pictureOf: PictureOf }) {
  const [shown, setShown] = useState<LessonShown>(LESSON_REST)
  const box = useRef<HTMLDivElement>(null)
  const pointers = [useRef<HTMLDivElement>(null), useRef<HTMLDivElement>(null)]
  const canvas = useRef<HTMLCanvasElement>(null)
  const scene = useRef<LessonPlay | null>(null)
  useEffect(() => {
    const el = box.current!
    const made = new LessonPlay(canvas.current!, land, isTouch, {
      show: setShown,
      point: (points, isDown) =>
        pointers.forEach(({ current: p }, i) => {
          if (!p) return
          const at = points?.[i]
          p.style.opacity = at ? '1' : '0'
          p.toggleAttribute('data-down', isDown)
          p.toggleAttribute('data-two', points?.length === 2)
          if (at) p.style.translate = `${at.x}px ${at.y}px`
        }),
      placeOf: (name) => {
        const thing = el.querySelector(`[data-place="${name}"]`)?.getBoundingClientRect()
        const over = el.getBoundingClientRect()
        return thing ? { x: thing.left + thing.width / 2 - over.left, y: thing.top + thing.height / 2 - over.top } : null
      },
    })
    scene.current = made
    // (The stage sizes the canvas by itself, a little over the box.)
    const fit = () => made.resize(el.clientWidth, el.clientHeight)
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(el)
    made.start()
    return () => {
      ro.disconnect()
      made.end()
      scene.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [land, isTouch])
  useEffect(() => scene.current?.teach(lesson.script), [lesson.script, land, isTouch])
  const has = (what: Lesson['has'][number]) => lesson.has.includes(what)
  const own = { ...NOTHING, pack: shown.pack, hand: shown.hand }
  const isGun = !!gunAt(shown.pack, shown.hand)
  const button = (control: Control, icon: IconSvgElement) => (
    <span data-place={control} className={cn(BUTTON, shown.pressed === control && BUTTON_PRESSED)}>
      <HugeiconsIcon icon={icon} />
    </span>
  )
  const slots = (stacks: (Stack | null)[], from: number) => (
    <GlassButtonGroup size="lg" className="grid h-auto w-full grid-cols-9 gap-0 overflow-hidden">
      {stacks.map((stack, k) => (
        <Slot key={k} stack={stack} i={from + k} isOn={shown.picked.includes(from + k)} drag={{ from: shown.dragged, under: null }} isNumbered={!isTouch && !from} pictureOf={pictureOf} onPick={() => {}} />
      ))}
    </GlassButtonGroup>
  )
  const dragged = shown.dragged === null ? null : shown.pack[shown.dragged]
  return (
    <div ref={box} role="img" aria-label={t(`weat.lesson.${lesson.key}.title`)} className="absolute inset-0 select-none">
      <canvas ref={canvas} className="absolute top-0 left-0 max-w-none [image-rendering:pixelated]" />
      <div inert className="absolute inset-0">
        {has('map') && <SmallMap play={play} turnOf={() => scene.current?.stage.turning.at ?? 0} isOpen={shown.panel === 'map'} />}
        {shown.fill && <FillRing {...shown.fill} />}
        {shown.thing && !shown.panel && <Thing {...shown.thing} isKeyed={!isTouch} />}
        {shown.panel === 'pack' && (
          <Panel>
            {slots(shown.pack.slice(0, HAND_SLOTS), 0)}
            {slots(shown.pack.slice(HAND_SLOTS, HAND_SLOTS * 2), HAND_SLOTS)}
          </Panel>
        )}
        {shown.panel === 'store' && (
          <Panel>
            <span className={NAME}>{t('weat.thing.fridge')}</span>
            {slots([...IN_FRIDGE.map((k) => thing(k)), ...Array<null>(HAND_SLOTS - IN_FRIDGE.length).fill(null)], HAND_SLOTS)}
          </Panel>
        )}
        <div className="absolute inset-x-2 bottom-2 flex flex-col items-center gap-2">
          {shown.chat && <ChatNow {...shown.chat} />}
          {isTouch && (
            <div className="flex w-full items-end gap-3">
              {has('chat') && shown.chat === null && button('chat', BubbleChatIcon)}
              {has('stick') && <Stick at={shown.stick} />}
              <span className="flex-1" />
              {has('bag') && !shown.panel && (
                <span data-place="bag" className={cn(BUTTON, shown.pressed === 'bag' && BUTTON_PRESSED)}>
                  <MenuPicture of="pack" />
                </span>
              )}
              {/* (The game's too are there only at the wheel.) */}
              {has('car') && shown.isDriving && button('getOut', PAD_BUTTONS.getOut)}
              {has('car') && shown.isDriving && button('brake', PAD_BUTTONS.brake)}
              {has('jump') && button('jump', PAD_BUTTONS.jump)}
              {has('attack') && isGun && button('reload', PAD_BUTTONS.reload)}
              {has('attack') && button('attack', PAD_BUTTONS[isGun ? 'fire' : 'attack'])}
            </div>
          )}
          {!isTouch && (
            <div className="flex flex-col items-end gap-1">
              {lesson.caps.map((row, i) => (
                <div key={i} className="flex gap-1">
                  {row.map((cap, j) => (
                    <kbd key={j} className={cn(CAP, !cap && 'invisible', shown.held.includes(cap) && CAP_HELD)}>
                      {capName(cap)}
                    </kbd>
                  ))}
                </div>
              ))}
            </div>
          )}
          {has('bar') && (
            <div className="relative w-full">
              <PackBar own={own} using={shown.using} isNumbered={!isTouch} pictureOf={pictureOf} onTake={() => {}} className="w-full" />
            </div>
          )}
        </div>
        {pointers.map((p, i) => (
          <div key={i} ref={p} className="group absolute top-0 left-0 text-foreground opacity-0 drop-shadow-md">
            {dragged && !i && <img src={pictureOf(dragged.kind)} alt="" className="absolute size-9 max-w-none -translate-1/2 [image-rendering:pixelated]" />}
            <span className="absolute hidden size-9 -translate-1/2 rounded-full border-2 border-foreground bg-foreground/40 group-data-two:block" />
            {!i && (
              <HugeiconsIcon
                icon={isTouch ? Touch05Icon : Cursor01Icon}
                size={isTouch ? 38 : 26}
                className={cn('absolute transition-transform duration-100 group-data-down:scale-85 group-data-two:hidden', isTouch ? '-top-0.5 -left-3.5 origin-top' : '-top-1 -left-1 origin-top-left [&_path]:fill-foreground [&_path]:stroke-shade')}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/** One of the game's panels, come up over the picture. */
const Panel = ({ children }: { children: ReactNode }) => <div className={cn(GROUND, 'animate-in fade-in zoom-in-95 absolute inset-x-2 top-1/2 flex -translate-y-[62%] flex-col gap-2 rounded-3xl p-2 shadow-lg duration-150')}>{children}</div>

function Stick({ at }: { at: LessonShown['stick'] }) {
  return (
    <span className="relative size-20 rounded-full bg-shade/40">
      <span className={cn('absolute top-1/2 left-1/2 size-9 -translate-1/2 rounded-full bg-secondary transition-[translate] duration-150', at && 'bg-chosen')} style={at ? { translate: `calc(-50% + ${at[0] * STICK_PX}px) calc(-50% - ${at[1] * STICK_PX}px)` } : undefined} />
      {at && <HugeiconsIcon icon={Touch05Icon} size={38} className="absolute top-1/2 left-1/2 text-foreground drop-shadow-md transition-[translate] duration-150" style={{ translate: `calc(-14px + ${at[0] * STICK_PX}px) ${-at[1] * STICK_PX}px` }} />}
    </span>
  )
}

/** A thing of the room by its name, or what there is to do with it round it, as in the game (WeatRoom.tsx, ThingMenu). */
function Thing({ name, x, y, top, doings, isKeyed }: NonNullable<LessonShown['thing']> & { isKeyed: boolean }) {
  const key = isKeyed && <kbd className={KEY}>F</kbd>
  return (
    <>
      <span data-place="thing" className="absolute" style={{ left: x, top: y }} />
      {!doings && (
        <span className={cn(LABEL, 'absolute flex -translate-x-1/2 -translate-y-full items-center gap-1.5')} style={{ left: x, top: top - 6 }}>
          {name}
          {key}
        </span>
      )}
      {doings?.map((doing, i) => (
        <span key={doing} data-place={i ? undefined : 'doing'} className={cn(CONTROL, 'animate-in fade-in zoom-in-75 absolute flex h-9 -translate-x-1/2 items-center gap-1.5 px-3.5 text-[13px] font-medium whitespace-nowrap shadow-lg duration-200', i ? 'bg-secondary text-secondary-foreground' : ACCENT)} style={{ left: x, top: i ? y + 26 : y - 62 }}>
          {doing}
          {!i && key}
        </span>
      ))}
    </>
  )
}

/** The chat as it is open, or what was said in it, as in the game (WeatChat.tsx). */
function ChatNow({ channel, text, said }: NonNullable<LessonShown['chat']>) {
  if (text === null)
    return (
      <p className={cn(CONTROL, GROUND, 'self-start px-3 py-1.5 text-[13px] leading-5')}>
        <span className={CHANNEL_COLOURS[channel]}>[{t(`weat.chat.channel.${channel}`)}] {t('weat.lesson.player')}</span>{t('weat.chat.says')}{said}
      </p>
    )
  return (
    <div className={cn(CONTROL, GROUND, 'animate-in fade-in flex w-full max-w-80 flex-col gap-2 self-start p-2 duration-150')}>
      <GlassButtonGroup className="grid w-full grid-cols-3">
        {CHANNELS.map((c) => (
          <GlassButtonGroupItem key={c} data-place={c === 'city' ? 'channel' : undefined} disabled={c === 'team'} className={cn('w-full', c === channel ? CHOSEN : CHANNEL_COLOURS[c])}>
            {t(`weat.chat.channel.${c}`)}
          </GlassButtonGroupItem>
        ))}
      </GlassButtonGroup>
      <span className={cn(CONTROL, BODY, 'flex h-10 items-center bg-secondary px-3')}>
        {text}
        <span className="ml-px h-5 w-px animate-pulse bg-current" />
      </span>
    </div>
  )
}

/** The ring of a gun being filled, beside whoever fills it. */
function FillRing({ s, x, y }: NonNullable<LessonShown['fill']>) {
  const at = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const e = document.createElement('div')
    at.current!.append(e)
    ringIn(e, BULLET_ICON, s)
    return () => e.remove()
  }, [s])
  return <div ref={at} className="absolute -translate-1/2" style={{ left: x, top: y }} />
}

/** The small map in its corner, turned as the lesson's camera is; `isOpen`, all of the picture. */
function SmallMap({ play, turnOf, isOpen }: { play: Play; turnOf: () => number; isOpen: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const needle = useRef<TurnCompass>(null)
  const open = useRef(isOpen)
  open.current = isOpen
  const next = () => {
    const { x, z } = play.where()!
    const turn = mapTurnOf(turnOf())
    needle.current?.(northOnMap(turn))
    return { x, z, scale: open.current ? OPEN_MAP_SCALE : SMALL_MAP_SCALE, turn: open.current ? NORTH_UP : turn, isWhole: open.current }
  }
  useMap(play, canvas, next, null, 8)
  return (
    <div className={cn('absolute z-10 transition-[top,right,width,height] duration-250 ease-out', isOpen ? 'top-3 right-3 size-[calc(100%-24px)]' : 'top-2 right-2 size-24')}>
      <canvas ref={canvas} data-place="map" className={cn('block size-full [image-rendering:pixelated]', isOpen && `bg-popover ring-1 ring-foreground/10 ${CONTROL}`)} />
      <span className={cn(CONTROL, 'absolute top-2 right-13 flex size-9 items-center justify-center bg-secondary text-secondary-foreground', !isOpen && 'opacity-0')}>
        <HugeiconsIcon icon={ArrowExpand01Icon} className="size-5" />
      </span>
      <span data-place="close" className={cn(CONTROL, 'absolute top-2 right-2 flex size-9 items-center justify-center bg-secondary text-secondary-foreground', !isOpen && 'opacity-0')}>
        <HugeiconsIcon icon={Cancel01Icon} className="size-5" />
      </span>
      <span data-place="compass" className={cn('absolute top-[85.4%] left-[14.6%] -translate-x-1/2 -translate-y-1/2 transition-opacity', isOpen && 'opacity-0')}>
        <Compass needle={needle} square={1.5} />
      </span>
    </div>
  )
}
