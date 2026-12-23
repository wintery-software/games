import { type ReactNode, useEffect, useRef, useState } from 'react'
import { Backpack01Icon, Cursor01Icon, Touch05Icon, TriangleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { DialogHead } from '@/components/DialogHead'
import { GlassButton, GlassButtonGroup, GlassDialogContent, GlassDialogDescription } from '@/components/kit'
import { PAD_BUTTONS } from '@/components/Pad'
import { useMap } from '@/components/useWeatMap'
import { CHOSEN, PackBar, type PictureOf, Slot } from '@/components/WeatPack'
import { type GearKind, HAND_SLOTS, type Stack } from '@/weat/gear'
import type { Land } from '@/weat/land'
import { type Control, LESSON_REST, LessonPlay, type LessonShown, thing } from '@/weat/lessonPlay'
import { type Lesson, LESSONS } from '@/weat/lessons'
import { mapTurnOf, NORTH_UP, northOnMap } from '@/weat/map'
import { NOTHING, type Play } from '@/weat/play'

// How Weat is played: a small stage where the thing chosen is done over and over (weat/lessons.ts), as anycube's lessons
// are, with the keys, the mouse or the finger that does it shown over it. Its controls are pictures of the game's.

/** What a keyboard's or the mouse's button looks like, and one held; a control of the screen, and one under the finger. */
const CAP = 'flex h-7 min-w-7 items-center justify-center rounded-md bg-slate-950/70 px-1.5 text-[13px] leading-none font-medium text-white'
const CAP_HELD = 'translate-y-px bg-sky-300 text-sky-950'
const BUTTON = 'flex size-11 items-center justify-center rounded-full bg-secondary text-secondary-foreground transition-transform duration-100 [&_svg]:size-5'
const BUTTON_PRESSED = 'scale-90 bg-sky-200 text-sky-950 dark:bg-sky-300'
const STICK_PX = 20
const SMALL_MAP_SCALE = 1.1
const OPEN_MAP_SCALE = 0.7
const IN_FRIDGE: GearKind[] = ['apple', 'water', 'sandwich', 'soda']

export function LessonsDialog({ play, isTouch, pictureOf }: { play: Play; isTouch: boolean; pictureOf: PictureOf }) {
  const [lesson, setLesson] = useState(LESSONS[0])
  return (
    <GlassDialogContent className="w-[min(92vw,480px)] sm:max-w-none landscape-phone:w-[min(92vw,720px)]">
      <DialogHead title="操作方式" />
      <div className="flex flex-col gap-4 landscape-phone:grid landscape-phone:h-[min(72dvh,320px)] landscape-phone:grid-cols-[1.15fr_1fr]">
        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-slate-900 landscape-phone:aspect-auto landscape-phone:h-full">
          {play.land && <Picture {...{ play, land: play.land, lesson, isTouch, pictureOf }} />}
        </div>
        <div className="flex min-h-0 flex-col gap-4 landscape-phone:gap-3">
          {/* (As tall for a short one as for a long one: nothing under it moves.) */}
          <GlassDialogDescription className="min-h-18 text-[15px] leading-6 text-foreground landscape-phone:min-h-0">{isTouch ? lesson.touch : lesson.keys}</GlassDialogDescription>
          <div role="group" aria-label="操作" className="grid grid-cols-3 gap-2 landscape-phone:mt-auto">
            {LESSONS.map((l) => (
              <GlassButton key={l.key} aria-pressed={l === lesson} className={cn(l === lesson && CHOSEN)} onClick={() => setLesson(l)}>
                {l.title}
              </GlassButton>
            ))}
          </div>
        </div>
      </div>
    </GlassDialogContent>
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
  useEffect(() => scene.current?.teach(lesson.script), [lesson, land, isTouch])
  const has = (what: Lesson['has'][number]) => lesson.has.includes(what)
  const own = { ...NOTHING, pack: shown.pack, hand: shown.hand }
  const button = (control: Control, icon: IconSvgElement) => (
    <span data-place={control} className={cn(BUTTON, shown.pressed === control && BUTTON_PRESSED)}>
      <HugeiconsIcon icon={icon} />
    </span>
  )
  const slots = (stacks: (Stack | null)[], from: number) => (
    <GlassButtonGroup size="lg" className="grid h-auto w-full grid-cols-9 gap-0 overflow-hidden">
      {stacks.map((stack, k) => (
        <Slot key={k} stack={stack} i={from + k} isOn={false} isDragged={from + k === shown.dragged} isNumbered={!isTouch && !from} pictureOf={pictureOf} onPick={() => {}} />
      ))}
    </GlassButtonGroup>
  )
  const dragged = shown.dragged === null ? null : shown.pack[shown.dragged]
  return (
    <div ref={box} role="img" aria-label={lesson.title} className="absolute inset-0 select-none">
      <canvas ref={canvas} className="absolute top-0 left-0 max-w-none [image-rendering:pixelated]" />
      <div inert className="absolute inset-0">
        {has('map') && <SmallMap play={play} turnOf={() => scene.current?.stage.turning.at ?? 0} isOpen={shown.panel === 'map'} />}
        {shown.thing && !shown.panel && <Thing {...shown.thing} isKeyed={!isTouch} />}
        {shown.panel === 'pack' && (
          <Panel>
            {slots(shown.pack.slice(0, HAND_SLOTS), 0)}
            {slots(shown.pack.slice(HAND_SLOTS, HAND_SLOTS * 2), HAND_SLOTS)}
          </Panel>
        )}
        {shown.panel === 'store' && (
          <Panel>
            <span className="text-[15px] leading-5 font-semibold">冰箱</span>
            {slots([...IN_FRIDGE.map((k) => thing(k)), ...Array<null>(HAND_SLOTS - IN_FRIDGE.length).fill(null)], HAND_SLOTS)}
          </Panel>
        )}
        <div className="absolute inset-x-2 bottom-2 flex flex-col items-center gap-2">
          {isTouch && (
            <div className="flex w-full items-end gap-3">
              {has('stick') && <Stick at={shown.stick} />}
              <span className="flex-1" />
              {has('bag') && !shown.panel && button('bag', Backpack01Icon)}
              {has('jump') && button('jump', PAD_BUTTONS.jump.icon)}
              {has('attack') && button('attack', PAD_BUTTONS.attack.icon)}
            </div>
          )}
          {!isTouch && (
            <div className="flex flex-col items-end gap-1">
              {lesson.caps.map((row, i) => (
                <div key={i} className="flex gap-1">
                  {row.map((cap, j) => (
                    <kbd key={j} className={cn(CAP, !cap && 'invisible', shown.held.includes(cap) && CAP_HELD)}>
                      {cap}
                    </kbd>
                  ))}
                </div>
              ))}
            </div>
          )}
          {has('bar') && (
            <div className="relative w-full">
              {shown.fillS !== null && (
                <div className="absolute bottom-full left-1/2 mb-24 h-1.5 w-24 -translate-x-1/2 overflow-hidden rounded-full bg-slate-950/60">
                  <Fill s={shown.fillS} />
                </div>
              )}
              <PackBar own={own} isNumbered={!isTouch} pictureOf={pictureOf} onTake={() => {}} className="w-full" />
            </div>
          )}
        </div>
        {pointers.map((p, i) => (
          <div key={i} ref={p} className="group absolute top-0 left-0 text-white opacity-0 drop-shadow-md">
            {dragged && !i && <img src={pictureOf(dragged.kind)} alt="" className="absolute size-9 max-w-none -translate-1/2 [image-rendering:pixelated]" />}
            <span className="absolute hidden size-9 -translate-1/2 rounded-full border-2 border-white bg-white/40 group-data-two:block" />
            {!i && (
              <HugeiconsIcon
                icon={isTouch ? Touch05Icon : Cursor01Icon}
                size={isTouch ? 38 : 26}
                className={cn('absolute transition-transform duration-100 group-data-down:scale-85 group-data-two:hidden', isTouch ? '-top-0.5 -left-3.5 origin-top' : '-top-1 -left-1 origin-top-left [&_path]:fill-white [&_path]:stroke-slate-950')}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/** One of the game's panels, come up over the picture. */
const Panel = ({ children }: { children: ReactNode }) => <div className="animate-in fade-in zoom-in-95 absolute inset-x-2 top-1/2 flex -translate-y-[62%] flex-col gap-2 rounded-2xl bg-popover p-2 text-popover-foreground shadow-lg duration-150">{children}</div>

function Stick({ at }: { at: LessonShown['stick'] }) {
  return (
    <span className="relative size-20 rounded-full bg-slate-950/40">
      <span className={cn('absolute top-1/2 left-1/2 size-9 -translate-1/2 rounded-full bg-secondary transition-[translate] duration-150', at && 'bg-sky-200 dark:bg-sky-300')} style={at ? { translate: `calc(-50% + ${at[0] * STICK_PX}px) calc(-50% - ${at[1] * STICK_PX}px)` } : undefined} />
      {at && <HugeiconsIcon icon={Touch05Icon} size={38} className="absolute top-1/2 left-1/2 text-white drop-shadow-md transition-[translate] duration-150" style={{ translate: `calc(-14px + ${at[0] * STICK_PX}px) ${-at[1] * STICK_PX}px` }} />}
    </span>
  )
}

/** A thing of the room by its name, or what there is to do with it round it, as in the game (WeatRoom.tsx, ThingMenu). */
function Thing({ name, x, y, top, doings, isKeyed }: NonNullable<LessonShown['thing']> & { isKeyed: boolean }) {
  const key = (look: string) => isKeyed && <kbd className={cn('rounded-[4px] px-1 font-sans text-[11px] font-semibold', look)}>F</kbd>
  return (
    <>
      <span data-place="thing" className="absolute" style={{ left: x, top: y }} />
      {!doings && (
        <span className="absolute flex -translate-x-1/2 -translate-y-full items-center gap-1.5 rounded-full bg-slate-950/55 px-2 py-0.5 text-[12px] leading-4 text-white" style={{ left: x, top: top - 6 }}>
          {name}
          {key('bg-white/25')}
        </span>
      )}
      {doings?.map((doing, i) => (
        <span key={doing} data-place={i ? undefined : 'doing'} className={cn('animate-in fade-in zoom-in-75 absolute flex h-9 -translate-x-1/2 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium whitespace-nowrap shadow-lg duration-200', i ? 'bg-secondary text-secondary-foreground' : ACCENT)} style={{ left: x, top: i ? y + 26 : y - 62 }}>
          {doing}
          {!i && key('bg-sky-950/15')}
        </span>
      ))}
    </>
  )
}

/** A bar that fills in `s`. */
function Fill({ s }: { s: number }) {
  const bar = useRef<HTMLDivElement>(null)
  useEffect(() => void bar.current?.animate([{ width: '0%' }, { width: '100%' }], { duration: s * 1000, fill: 'forwards' }), [s])
  return <div ref={bar} className="h-full w-0 rounded-full bg-sky-300" />
}

/** The small map in its corner, turned as the lesson's camera is; `isOpen`, all of the picture. */
function SmallMap({ play, turnOf, isOpen }: { play: Play; turnOf: () => number; isOpen: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const needle = useRef<HTMLSpanElement>(null)
  const open = useRef(isOpen)
  open.current = isOpen
  const next = () => {
    const { x, z } = play.where()!
    const turn = mapTurnOf(turnOf())
    if (needle.current) needle.current.style.rotate = `${northOnMap(turn).toFixed(3)}rad`
    return { x, z, scale: open.current ? OPEN_MAP_SCALE : SMALL_MAP_SCALE, turn: open.current ? NORTH_UP : turn }
  }
  useMap(play, canvas, next, false, 8)
  return (
    <div className={cn('absolute z-10 transition-[top,right,width,height] duration-250 ease-out', isOpen ? 'top-0 right-0 size-full' : 'top-2 right-2 size-24')}>
      <canvas ref={canvas} data-place="map" className={cn('block size-full bg-slate-950', !isOpen && 'rounded-xl border-2 border-slate-950/70')} />
      <span data-place="close" className={cn('absolute top-2 right-2 rounded-lg bg-secondary px-3 py-1.5 text-[13px] leading-5 font-medium text-secondary-foreground', !isOpen && 'opacity-0')}>
        关闭
      </span>
      <span data-place="compass" className={cn('absolute -bottom-3 -left-3 flex size-9 items-center justify-center rounded-full bg-secondary text-secondary-foreground transition-opacity', isOpen && 'opacity-0')}>
        <span ref={needle} className="flex flex-col items-center gap-px text-[11px] leading-none font-semibold">
          <HugeiconsIcon icon={TriangleIcon} className="size-2.5 text-red-500 [&_path]:fill-current" />北
        </span>
      </span>
    </div>
  )
}
