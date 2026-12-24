import { type ReactNode, useEffect, useRef, useState } from 'react'
import { ArrowExpand01Icon, BubbleChatIcon, Cancel01Icon, Cursor01Icon, Touch05Icon } from '@hugeicons/core-free-icons'
import type { IconSvgElement } from '@hugeicons/react'
import { cn } from 'cn'

import { Icon } from '@/components/Icon'
import { ACCENT, CHOSEN } from '@/components/accent'
import { Disc } from '@/components/Disc'
import { DialogHead } from '@/components/DialogHead'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassDialog, GlassDialogContent } from '@/components/kit'
import { PAD_BUTTONS } from '@/components/Pad'
import { useMap } from '@/components/useWeatMap'
import { CHANNEL_COLOURS } from '@/components/WeatChat'
import { useLandscapePhone } from '@/components/layout'
import { useSettings } from '@/components/useSettings'
import { Keyed } from '@/components/WeatKey'
import { Compass, type TurnCompass } from '@/components/WeatCompass'
import { ZoomBar } from '@/components/WeatMap'
import { MenuPicture } from '@/components/WeatMenu'
import { PackBar, type PictureOf, Slot } from '@/components/WeatPack'
import { TimeRing } from '@/components/WeatRing'
import { t } from '@/i18n'
import type { Camera } from '@/shared/settings'
import { CHANNELS } from '@/weat/chat'
import { type GearKind, gunAt, HAND_SLOTS, type Stack } from '@/weat/gear'
import type { Land } from '@/weat/land'
import { BULLET_ICON } from '@/weat/bulletIcon'
import { type Control, LESSON_REST, LessonPlay, type LessonShown, thing } from '@/weat/lessonPlay'
import { capName, type Lesson, LESSONS, lessonText } from '@/weat/lessons'
import { mapTurnOf, NORTH_UP, northOnMap } from '@/weat/map'
import { glideZoom, landScale, ZOOM_LEAST, ZOOM_MOST } from '@/weat/mapZoom'
import { NOTHING, type Play } from '@/weat/play'
import { doingName, doingNames } from '@/weat/say'
import { BLOCK, BODY, GROUND, KEY, LABEL, NAME, OFFER } from '@/weat/style'

// How Weat is played: a small stage where the thing chosen is done over and over (weat/lessons.ts), as anycube's lessons
// are, with the keys, the mouse or the finger that does it shown over it. Its controls are pictures of the game's.

/** What a keyboard's or the mouse's button looks like, and one held; a control of the screen, and one under the finger. */
const CAP = cn(LABEL, 'flex h-7 min-w-7 items-center justify-center px-1.5 py-0')
const CAP_HELD = `translate-y-px ${ACCENT}`
const BUTTON = `${BLOCK} flex size-11 items-center justify-center transition-transform duration-100`
const BUTTON_PRESSED = `scale-90 ${ACCENT}`
/** What points: its line, and its fill. */
const POINTER = 'text-shade [&>:last-child]:fill-foreground'
const STICK_PX = 20
const OPEN_MAP_SCALE = 0.7
const IN_FRIDGE: GearKind[] = ['apple', 'water', 'sandwich', 'soda']

export function LessonsDialog({ open, onOpenChange, ...rest }: { open: boolean; onOpenChange: (is: boolean) => void } & Parameters<typeof Lessons>[0]) {
  return (
    <GlassDialog data-window="lessons" open={open} onOpenChange={onOpenChange}>
      <GlassDialogContent className="flex h-[min(84dvh,640px)] max-h-none w-[min(92vw,600px)] max-w-none flex-col gap-4 overflow-y-auto sm:max-w-none landscape-phone:h-[calc(100dvh-1rem)] landscape-phone:gap-2 landscape-phone:py-3">
        <DialogHead title={t('weat.menu.keys')} />
        <Lessons {...rest} />
      </GlassDialogContent>
    </GlassDialog>
  )
}

/** As large as there is room for it. */
function Lessons({ play, isTouch, pictureOf }: { play: Play; isTouch: boolean; pictureOf: PictureOf }) {
  const [at, setAt] = useState(LESSONS[0])
  const [{ useBy }] = useSettings()
  const isHeld = useBy === 'hold'
  const lesson: Lesson = isHeld && at.scriptByHolding ? { ...at, script: at.scriptByHolding } : at
  const isSideways = useLandscapePhone()
  const text = lessonText(at, { isTouch, isSideways, isHeld })
  return (
    <div className="flex flex-1 flex-col gap-4 landscape-phone:grid landscape-phone:grid-cols-[1.2fr_1fr] landscape-phone:[&:not(:lang(zh))]:grid-cols-[1fr_1.4fr]">
      <div className="relative min-h-56 w-full flex-1 overflow-hidden bg-secondary max-sm:min-h-42 landscape-phone:min-h-0">{play.land && <Picture {...{ play, land: play.land, lesson, isTouch, pictureOf }} />}</div>
      <div className="flex flex-col gap-4 landscape-phone:gap-2">
        {/* (As tall for a short one as for a long one: nothing under it moves.) */}
        <p className={cn(BODY, 'min-h-42 whitespace-pre-line max-sm:min-h-21 landscape-phone:min-h-0 landscape-phone:leading-5')}>{isTouch ? text : <Keyed text={text} />}</p>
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
      <Icon icon={icon} />
    </span>
  )
  const slots = (stacks: (Stack | null)[], from: number) => (
    <GlassButtonGroup size="lg" className="grid h-auto w-full grid-cols-9 gap-0">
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
        {has('map') && <SmallMap play={play} turnOf={() => scene.current?.stage.turning.at ?? 0} cameraOf={() => scene.current?.camera} zoom={shown.mapZoom} isOpen={shown.panel === 'map'} />}
        {shown.fill && <TimeRing time={shown.fill} picture={BULLET_ICON} className="absolute -translate-1/2" style={{ left: shown.fill.x, top: shown.fill.y }} />}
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
          <div key={i} ref={p} className="group absolute top-0 left-0 opacity-0">
            {dragged && !i && <img src={pictureOf(dragged.kind)} alt="" className="absolute size-9 max-w-none -translate-1/2 [image-rendering:pixelated]" />}
            <span className="absolute hidden size-9 -translate-1/2 opacity-70 group-data-two:block">
              <Disc d={36} body="fill-foreground" />
            </span>
            {!i && (
              <Icon icon={isTouch ? Touch05Icon : Cursor01Icon} className={cn(POINTER, 'absolute transition-transform duration-100 group-data-down:scale-85 group-data-two:hidden', isTouch ? '-left-2.5 origin-top' : 'origin-top-left')} />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/** One of the game's panels, come up over the picture. */
const Panel = ({ children }: { children: ReactNode }) => <div className={'pixel-panel animate-in fade-in zoom-in-95 absolute inset-x-2 top-1/2 flex -translate-y-[62%] flex-col gap-3 p-2 text-popover-foreground duration-150'}>{children}</div>

function Stick({ at }: { at: LessonShown['stick'] }) {
  return (
    <span className="relative size-20">
      <Disc d={80} className="opacity-60" />
      <span className="absolute top-1/2 left-1/2 size-9 -translate-1/2 transition-[translate] duration-150" style={at ? { translate: `calc(-50% + ${at[0] * STICK_PX}px) calc(-50% - ${at[1] * STICK_PX}px)` } : undefined}>
        <Disc d={36} body={at ? 'fill-chosen' : 'fill-foreground'} className="opacity-85" />
      </span>
      {at && <Icon icon={Touch05Icon} className={cn(POINTER, 'absolute top-1/2 left-1/2 transition-[translate] duration-150')} style={{ translate: `calc(-10px + ${at[0] * STICK_PX}px) ${-at[1] * STICK_PX}px` }} />}
    </span>
  )
}

/** A thing by its name and what there is to do with it, or, its menu open, that round it, as in the game (WeatRoom.tsx, ThingMenu). */
function Thing({ name, x, y, top, doings, isOpen, isKeyed }: NonNullable<LessonShown['thing']> & { isKeyed: boolean }) {
  const key = isKeyed && <kbd className={KEY}>F</kbd>
  return (
    <>
      <span data-place="thing" className="absolute" style={{ left: x, top: y }} />
      {!isOpen && (
        <span className={cn(LABEL, 'absolute flex -translate-x-1/2 -translate-y-full items-center')} style={{ left: x, top: top - 6 }}>
          {name}
          <span className={cn(OFFER, 'flex items-center gap-1.5')}>
            {doingNames(doings)}
            {key}
          </span>
        </span>
      )}
      {isOpen && doings.map((doing, i) => (
        <span key={doingName(doing)} data-place={i ? undefined : 'doing'} className={cn(BLOCK, 'animate-in fade-in zoom-in-75 absolute flex h-9 -translate-x-1/2 items-center gap-1.5 px-3.5 text-[13px] font-medium whitespace-nowrap duration-200', !i && ACCENT)} style={{ left: x, top: i ? y + 26 : y - 62 }}>
          {doingName(doing)}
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
      <p className={cn(GROUND, 'self-start px-3 py-1.5 text-[13px] leading-5')}>
        <span className={CHANNEL_COLOURS[channel]}>[{t(`weat.chat.channel.${channel}`)}] {t('weat.lesson.player')}</span>{t('weat.chat.says')}{said}
      </p>
    )
  return (
    <div className={cn(GROUND, 'animate-in fade-in flex w-full max-w-80 flex-col gap-2 self-start p-2 duration-150')}>
      <GlassButtonGroup className="grid w-full grid-cols-3">
        {CHANNELS.map((c) => (
          <GlassButtonGroupItem key={c} data-place={c === 'city' ? 'channel' : undefined} disabled={c === 'team'} className={cn('w-full', c === channel ? CHOSEN : CHANNEL_COLOURS[c])}>
            {t(`weat.chat.channel.${c}`)}
          </GlassButtonGroupItem>
        ))}
      </GlassButtonGroup>
      <span className={cn(BODY, 'pixel-cell flex h-10 items-center px-3')}>
        {text}
        <span className="ml-px h-5 w-px animate-pulse bg-current" />
      </span>
    </div>
  )
}

/** The small map in its corner, turned and zoomed as the lesson has it, with the bar beside it; `isOpen`, all of the picture. */
function SmallMap({ play, turnOf, cameraOf, zoom, isOpen }: { play: Play; turnOf: () => number; cameraOf: () => Camera | undefined; zoom: number; isOpen: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const needle = useRef<TurnCompass>(null)
  const now = useRef({ isOpen, zoom })
  now.current = { isOpen, zoom }
  const near = useRef(zoom)
  const next = (dt: number) => {
    const { x, z } = play.where()!
    const turn = mapTurnOf(turnOf())
    needle.current?.(northOnMap(turn), cameraOf())
    near.current = glideZoom(near.current, now.current.zoom, dt)
    const { isOpen } = now.current
    return { x, z, scale: isOpen ? OPEN_MAP_SCALE : landScale(near.current), turn: isOpen ? NORTH_UP : turn, isWhole: isOpen }
  }
  useMap(play, canvas, next, null)
  return (
    <div className={cn('absolute z-10 transition-[top,right,width,height] duration-250 ease-out', isOpen ? 'top-3 right-3 size-[calc(100%-24px)]' : 'top-2 right-9 size-24')}>
      <canvas ref={canvas} data-place="map" className={cn('block size-full [image-rendering:pixelated]', isOpen && 'bg-popover ring-2 ring-pixel-edge')} />
      <span className={cn(BLOCK, 'absolute top-2 right-13 flex size-9 items-center justify-center', !isOpen && 'opacity-0')}>
        <Icon icon={ArrowExpand01Icon} />
      </span>
      <span data-place="close" className={cn(BLOCK, 'absolute top-2 right-2 flex size-9 items-center justify-center', !isOpen && 'opacity-0')}>
        <Icon icon={Cancel01Icon} />
      </span>
      <ZoomBar zoom={zoom} className={cn('transition-opacity', isOpen && 'opacity-0')} />
      {/* (Where its thumb is.) */}
      <span data-place="zoom" className="absolute -right-4.5" style={{ top: `${((ZOOM_MOST - zoom) / (ZOOM_MOST - ZOOM_LEAST)) * 100}%` }} />
      <span data-place="compass" className={cn('absolute top-[85.4%] left-[14.6%] -translate-x-1/2 -translate-y-1/2 transition-opacity', isOpen && 'opacity-0')}>
        <Compass needle={needle} square={1.5} />
      </span>
    </div>
  )
}
