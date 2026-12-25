import { useCallback, useEffect, useRef, useState } from 'react'
import { BulbIcon, Refresh01Icon, RotateCcwSquareIcon, RotateCwSquareIcon, ThreeDViewIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { loadStock, stockUp, takeOne, useAccount } from '@/components/account'
import AnycubeCanvas from '@/components/AnycubeCanvas'
import AnycubeCubico from '@/components/AnycubeCubico'
import AnycubeHint, { type Hint } from '@/components/AnycubeHint'
import AnycubeLesson from '@/components/AnycubeLesson'
import GameBase from '@/components/GameBase'
import { cssPx, isLandscapePhone, useLandscapePhone } from '@/components/layout'
import { GlassButton, GlassCard, GlassButtonGroup, GlassButtonGroupItem, GlassMenuItem, GlassSelect, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/kit'
import { go } from '@/components/nav'
import { useSettings } from '@/components/useSettings'
import { CLOCKWISE, COUNTERCLOCKWISE } from '@/puzzles/anycube/game'
import { HINT_ITEM, HINT_PACKS, HINT_PRICE } from '@/puzzles/anycube/hint'
import { ANYCUBE, type Course, chapterOf, setPlaying, worldAt, worldIn } from '@/puzzles/anycube/courses'
import { type Lesson, forgetLessons, learned, lessonsAgain, lessonsFor } from '@/puzzles/anycube/lessons'
import { loadProgress, passed, reached } from '@/puzzles/anycube/levels'
import { setSound } from '@/puzzles/anycube/sound'
import type { Stage } from '@/puzzles/anycube/stage'
import { anycubeTuning } from '@/puzzles/anycube/tuning'
import { numberText } from '@/shared/formats'
import type { DevConfig } from '@/shared/tunable'

// anycube: a head slid across a board of columns into a black hole (puzzles/anycube/game.ts). A stroke across the
// screen, or an arrow key, sends it the way the stroke goes as the camera sees it. A stroke along the bar at the foot,
// or a tap on one of its ends, turns the view a quarter round the board (Q and E too). A level passed, the next comes in; the last passed, back to
// the puzzles. Some levels are timed.
// Where to begin is chosen in the puzzles' menu (PuzzlesMenu.tsx): on from the level last reached, from the first
// (?level=1), or from a level chosen here before it begins (?pick); there is no choosing in the game.

/** How far a finger goes before its stroke is a move (CSS px). */
const STROKE_PX = 18

/** The arrow keys (and W A S D): the way each goes on the screen. */
const KEYS: Record<string, [number, number]> = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
}

const DEV_CONFIG: DevConfig = { tunables: [anycubeTuning] }

/** The level of `c` to begin on: the first asked for (?level=1), or on from where the player was. */
function startLevel(c: Course) {
  const p = loadProgress(c)
  const asked = Number(new URLSearchParams(location.search).get('level'))
  return asked >= 1 ? Math.min(p.open, asked) - 1 : p.at
}

/** `course`: the set of levels played (courses.ts), the same all the while: anycube's own, Anycube Mirage, or one made elsewhere. */
export default function Anycube({ course = ANYCUBE }: { course?: Course }) {
  const levels = course.levels
  // The set played made known to the stage (its world): before the board's first level is set out, which the canvas
  // does as it comes up, ahead of this component's own effects.
  useState(() => setPlaying(course))
  useEffect(() => setPlaying(course), [])
  const stage = useRef<Stage | null>(null)
  // Where the player last was: the last level open to them. (A game is made only in the browser: App.tsx.)
  const [level, setLevel] = useState(() => startLevel(course))
  const [picking, setPicking] = useState(() => new URLSearchParams(location.search).has('pick'))
  /** What this level brings in, still to be shown, one card at a time. */
  const [lessons, setLessons] = useState<Lesson[]>([])
  /** What level `i` brings in, still to be shown (none, where the set shows no lessons). */
  const lessonsAt = (i: number) => (course.hasLessons === false ? [] : lessonsFor(course, i))
  const [choosing, setChoosing] = useState(false)
  /**
   * The hints' card: asked for by the button with none left (its step worked out first: null if there is none from
   * here), or from the settings, to buy more (`step` undefined).
   */
  const [asking, setAsking] = useState<{ step?: Hint['step'] | null; isOn?: () => boolean } | null>(null)
  /** How many hints the account has left (null: not known). */
  const [hints, setHints] = useState<number | null>(null)
  const [hint, setHint] = useState<Hint | null>(null)
  const [buying, setBuying] = useState(false)
  const [refused, setRefused] = useState<'chips' | 'failed' | null>(null)
  const { user } = useAccount()
  /** Whether a card is up (a level being chosen, or a lesson): a timed level's clock waits for it. */
  const heldNow = useRef(false)
  heldNow.current = picking || lessons.length > 0
  const pickingNow = useRef(picking)
  pickingNow.current = picking
  const sideways = useLandscapePhone()
  const [{ effects }] = useSettings()
  useEffect(() => setSound(effects), [effects])
  // The address names the level played (?level=N), so a reload or a shared link comes back to it.
  useEffect(() => {
    const url = new URL(location.href)
    url.searchParams.set('level', String(level + 1))
    history.replaceState(history.state, '', url)
  }, [level])
  const now = useRef({ level })
  now.current = { level }
  /** When a timed level's time runs out (ms, performance.now's), once it has begun. */
  const deadline = useRef<number | null>(null)
  /** A timed level's time left while its lessons are looked at again: the clock stopped meanwhile. */
  const paused = useRef<number | null>(null)

  const onReady = useCallback((s: Stage) => {
    stage.current = s
    s.setLevel(levels[now.current.level], now.current.level)
  }, [])

  const onBegin = useCallback(() => {
    reached(now.current.level, course)
    const seconds = levels[now.current.level].seconds
    // (Not while a level is being chosen: the clock starts once the choice is made, or given up.)
    // (What it brings in shown once it is in, the way in not covered; the clock waits for it.)
    const fresh = pickingNow.current ? [] : lessonsAt(now.current.level)
    if (fresh.length) setLessons(fresh)
    deadline.current = seconds && !heldNow.current && !fresh.length ? performance.now() + seconds * 1000 : null
  }, [])

  const onRest = useCallback(({ moves, won }: { moves: number; won: boolean }) => {
    if (!won) return
    // Passed: on to the next level, or after the last back to the puzzles (unless the set takes over).
    const i = now.current.level
    passed(loadProgress(course), i, moves, course)
    deadline.current = null
    paused.current = null
    if (course.onPassed?.(i, moves, stage.current?.way ?? [])) return
    if (i + 1 >= levels.length) return go(course.back)
    setLevel(i + 1)
    stage.current?.setLevel(levels[i + 1], i + 1)
  }, [])

  // A timed level's clock, not shown: the lava welling up and the black hole hungrier as it runs, and at none the lava over all.
  useEffect(() => {
    let raf = 0
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const end = deadline.current
      const seconds = levels[now.current.level].seconds
      if (end === null || !seconds) return
      const ms = end - performance.now()
      stage.current?.setUrgency(1 - Math.max(0, ms) / (seconds * 1000))
      if (ms <= 0) {
        deadline.current = null
        stage.current?.flood()
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  /** A level chosen before the game: it comes in. */
  const pick = (i: number) => {
    setPicking(false)
    setLevel(i)
    now.current.level = i
    deadline.current = null
    paused.current = null
    stage.current?.setLevel(levels[i], i)
  }
  /** The card in front shown: the next, or the clock started (or going on) once none is left. */
  const nextLesson = () => {
    const [first, ...rest] = lessons
    if (first) learned(first.key)
    setLessons(rest)
    if (rest.length) return
    if (paused.current !== null) {
      deadline.current = performance.now() + paused.current
      paused.current = null
      return
    }
    const seconds = levels[now.current.level].seconds
    if (seconds && deadline.current === null) deadline.current = performance.now() + seconds * 1000
  }
  /** The level's clock stopped (while something from the settings is up). */
  const pause = () => {
    if (deadline.current === null) return
    paused.current = Math.max(0, deadline.current - performance.now())
    deadline.current = null
  }
  /** Lessons shown from the settings, the level's clock stopped while they show. */
  const teach = (shown: Lesson[]) => {
    if (!shown.length) return
    pause()
    setLessons(shown)
  }
  /** The settings' 查看教学: this level's lessons again. */
  const showLessons = () => teach(lessonsAgain(course, now.current.level))
  const lesson = lessons[0]
  const teacher = (
    <GlassDialog open={!!lesson && !picking} onOpenChange={(on) => !on && nextLesson()}>
      <GlassDialogContent className="w-[min(92vw,360px)] landscape-phone:w-[min(92vw,620px)]">
        <div className="flex flex-col gap-4 landscape-phone:grid landscape-phone:h-[min(62vh,260px)] landscape-phone:grid-cols-2">
          {lesson && <AnycubeLesson key={lesson.key} demo={lesson.demo} index={now.current.level} label={lesson.title} />}
          <div className="flex flex-col gap-4">
            <GlassDialogTitle>{lesson?.title}</GlassDialogTitle>
            <GlassDialogDescription>{lesson?.text}</GlassDialogDescription>
            <GlassDialogFooter className="mt-auto pt-2">
              <GlassDialogClose variant="solid">知道了</GlassDialogClose>
            </GlassDialogFooter>
          </div>
        </div>
      </GlassDialogContent>
    </GlassDialog>
  )
  const open = loadProgress(course).open
  // The world the picker shows: the level's own, until another is chosen.
  const [shown, setShown] = useState<number | null>(null)
  const chapter = shown ?? chapterOf(course, level).chapter
  const chapterFrom = course.chapters.slice(0, chapter).reduce((n, ch) => n + ch.count, 0)
  const picker = (
    <GlassDialog
      open={picking}
      onOpenChange={(on) => {
        setPicking(on)
        setShown(null)
        if (on) return
        // Given up: the level behind it goes on, after what it brings in, its clock started.
        const fresh = lessonsAt(now.current.level)
        setLessons(fresh)
        const seconds = levels[now.current.level].seconds
        if (!fresh.length && seconds && deadline.current === null) deadline.current = performance.now() + seconds * 1000
      }}
    >
      <GlassDialogContent className="w-[min(92vw,360px)] landscape-phone:w-[min(92vw,620px)]">
        <GlassDialogTitle>选择世界线</GlassDialogTitle>
        {course.chapters.length > 1 && (
          <GlassSelect
            label="世界"
            className="mt-3 w-full [&>:first-child]:sr-only"
            options={course.chapters.map((ch, c) => ({ value: String(c), label: worldAt(ch.world).name }))}
            value={String(chapter)}
            onValueChange={(v) => v && setShown(Number(v))}
          />
        )}
        {/* The world's levels, five a row (held sideways, ten). */}
        <div className="mt-3 grid grid-cols-5 justify-items-center gap-2 landscape-phone:grid-cols-10">
          {Array.from({ length: course.chapters[chapter].count }, (_, k) => chapterFrom + k).map((i) => (
            <GlassButton key={i} size="md" material="clear" className="w-10 !px-0 tabular-nums" disabled={i >= open} aria-label={`世界线 ${i + 1}`} onClick={() => pick(i)}>
              {String(i + 1)}
            </GlassButton>
          ))}
        </div>
      </GlassDialogContent>
    </GlassDialog>
  )

  // The keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLElement && e.target.closest('input, textarea, [role=listbox], [role=menu]'))) return
      const s = stage.current
      if (!s) return
      // (A key held down does its thing again only once the last is over. Kept for its turn, as a press is, its repeats
      // would pile up and go on after it is let go. Enter: held on a button of the bars, it presses it again and again.)
      const way = KEYS[e.code]
      if (e.repeat && !s.isStill && (way || ['KeyR', 'KeyQ', 'KeyE', 'Enter'].includes(e.code))) return e.preventDefault()
      if (way) s.stroke(way[0], way[1])
      else if (e.code === 'KeyR') s.restart()
      else if (e.code === 'KeyQ' && now.current.level >= course.turnFrom) s.turn(COUNTERCLOCKWISE)
      else if (e.code === 'KeyE' && now.current.level >= course.turnFrom) s.turn(CLOCKWISE)
      else return
      e.preventDefault()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  // A stroke: a move once it is long enough, one a stroke. (On the window: a finger lifted over a button, or off the
  // screen, ends it too.)
  const stroke = useRef<{ id: number; x: number; y: number; done: boolean } | null>(null)
  const onDown = (e: PointerEvent) => {
    // (Over the page's own controls, or with a dialog up, a touch is theirs.)
    if (document.querySelector('[role=dialog], [role=alertdialog]') || (e.target instanceof Element && e.target.closest('button, a, input, [role=menu], [role=listbox], [data-spin]'))) return
    if (stroke.current && !stroke.current.done) return
    stroke.current = { id: e.pointerId, x: e.clientX, y: e.clientY, done: false }
  }
  const onMove = (e: PointerEvent) => {
    const s = stroke.current
    if (!s || s.id !== e.pointerId || s.done) return
    const dx = e.clientX - s.x
    const dy = e.clientY - s.y
    if (Math.hypot(dx, dy) < STROKE_PX || !stage.current) return
    s.done = true
    stage.current.stroke(dx, dy)
  }
  useEffect(() => {
    addEventListener('pointerdown', onDown)
    addEventListener('pointermove', onMove)
    const up = (e: PointerEvent) => {
      if (stroke.current?.id !== e.pointerId) return
      stroke.current = null
    }
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    return () => {
      removeEventListener('pointerdown', onDown)
      removeEventListener('pointermove', onMove)
      removeEventListener('pointerup', up)
      removeEventListener('pointercancel', up)
    }
  }, [])

  // The board framed again as the bars round it change (their size: var(--foot) is set as the foot is laid out).
  useEffect(() => {
    const again = () => requestAnimationFrame(() => stage.current?.refit())
    const mo = new MutationObserver(again)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] })
    addEventListener('resize', again)
    again()
    return () => {
      mo.disconnect()
      removeEventListener('resize', again)
    }
  }, [sideways])

  const insets = useCallback(
    () =>
      isLandscapePhone()
        ? { top: cssPx('var(--bar)'), right: cssPx('var(--end)'), bottom: 0, left: cssPx('var(--side)') }
        : { top: cssPx('var(--bar)'), right: 0, bottom: cssPx('var(--foot, 0px)'), left: 0 },
    [],
  )

  const restart = <GlassButton size="lg" material="clear" className="w-12 !px-0" icon={<HugeiconsIcon icon={Refresh01Icon} />} aria-label="重来" onClick={() => stage.current?.restart()} />
  const home = <GlassButton size="lg" material="clear" className="w-12 !px-0" icon={<HugeiconsIcon icon={ThreeDViewIcon} />} aria-label="回到初始视角" onClick={() => stage.current?.turnHome()} />
  // The turning bar at the foot: a stroke along it takes the board's side by the bar (the near one; held sideways, the
  // right one) a quarter round with the finger; a tap on an end turns the board the way its icon goes.
  const spin = useRef<{ id: number; x: number; y: number; done: boolean; rect: DOMRect } | null>(null)
  // (Followed on the window, ahead of everything: the kit's buttons on the bar must not keep the stroke from it.)
  const spinDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const id = e.pointerId
    spin.current = { id, x: e.clientX, y: e.clientY, done: false, rect: e.currentTarget.getBoundingClientRect() }
    const move = (m: PointerEvent) => {
      const s = spin.current
      if (!s || s.id !== m.pointerId || s.done) return
      const dx = m.clientX - s.x
      const dy = m.clientY - s.y
      if (Math.hypot(dx, dy) < STROKE_PX) return
      s.done = true
      const isCounterclockwise = Math.abs(dx) >= Math.abs(dy) ? dx > 0 : dy < 0
      stage.current?.turn(isCounterclockwise ? COUNTERCLOCKWISE : CLOCKWISE)
    }
    const up = (u: PointerEvent) => {
      if (u.pointerId !== id) return
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', up, true)
      const s = spin.current
      spin.current = null
      if (!s || s.done || u.type === 'pointercancel') return
      const isFirstEnd = sideways ? u.clientY < s.rect.top + s.rect.height / 2 : u.clientX < s.rect.left + s.rect.width / 2
      stage.current?.turn(isFirstEnd ? COUNTERCLOCKWISE : CLOCKWISE)
    }
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', up, true)
  }
  const spinBar = (
    <div data-spin className="touch-none select-none" onPointerDownCapture={spinDown}>
      <GlassButtonGroup
        material="clear"
        size="lg"
        orientation={sideways ? 'vertical' : 'horizontal'}
        aria-label="转动视角"
        className={sideways ? 'h-[min(40vh,180px)]' : 'w-[min(60vw,260px)]'}
      >
        {/* (A finger is the bar's: these take the keyboard.) */}
        <GlassButtonGroupItem className="flex-1" aria-label="向左转" onClick={(e) => e.detail === 0 && stage.current?.turn(COUNTERCLOCKWISE)}>
          <HugeiconsIcon icon={RotateCcwSquareIcon} />
        </GlassButtonGroupItem>
        <GlassButtonGroupItem className="flex-1" aria-label="向右转" onClick={(e) => e.detail === 0 && stage.current?.turn(CLOCKWISE)}>
          <HugeiconsIcon icon={RotateCwSquareIcon} />
        </GlassButtonGroupItem>
      </GlassButtonGroup>
    </div>
  )
  // Hints, bought with chips and kept on the account until used: each the next step of the fewest way from where the
  // head is, shown by it until it moves or the view turns.
  useEffect(() => {
    if (user === undefined) return
    let live = true
    void loadStock().then((s) => live && setHints(s ? (s[HINT_ITEM] ?? 0) : null))
    return () => {
      live = false
    }
  }, [user?.id])
  // (One taken at a time: a second tap while the first is on its way would use up another for the same step.)
  const taking = useRef(false)
  /** One used, and its step shown: false if none was left. */
  const showHint = async (found: Hint) => {
    if (taking.current) return true
    taking.current = true
    const r = await takeOne(HINT_ITEM)
    taking.current = false
    if (typeof r !== 'object') return false
    setHints(r.stock[HINT_ITEM] ?? 0)
    setHint(found)
    return true
  }
  // (Asked for while it moves: once it rests.)
  const waiting = useRef(0)
  useEffect(() => () => cancelAnimationFrame(waiting.current), [level])
  const askHint = async () => {
    cancelAnimationFrame(waiting.current)
    if (taking.current) return
    const found = stage.current?.hint()
    if (!found) {
      waiting.current = requestAnimationFrame(() => void askHint())
      return
    }
    // (One left and a step to show: shown at once. None from here, or none left: the card.)
    if (found.step !== null && hints && (await showHint({ step: found.step, isOn: found.isOn }))) return
    pause()
    setRefused(null)
    setAsking(found)
  }
  const closeHint = () => {
    setAsking(null)
    if (paused.current === null) return
    deadline.current = performance.now() + paused.current
    paused.current = null
  }
  const buyHints = async (n: number) => {
    if (!asking || buying) return
    setBuying(true)
    const r = await stockUp(HINT_ITEM, n)
    if (typeof r !== 'object') {
      setBuying(false)
      return setRefused(r)
    }
    setHints(r.stock[HINT_ITEM] ?? 0)
    // (Bought for the step asked for: one used for it at once.)
    const { step, isOn } = asking
    if (step !== undefined && step !== null && isOn) await showHint({ step, isOn })
    setBuying(false)
    closeHint()
  }
  // (Not while one is shown: the same step would be used up again.)
  const hintButton = (
    <span className="relative inline-flex">
      <GlassButton size="lg" material="clear" className="w-12 !px-0" icon={<HugeiconsIcon icon={BulbIcon} />} aria-label={hints ? `提示（剩余 ${hints} 个）` : '提示'} disabled={!!hint} onClick={() => void askHint()} />
      {!!hints && (
        <span className="pointer-events-none absolute -top-1 -right-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-sky-200 px-1 text-xs font-semibold text-sky-950 tabular-nums dark:bg-sky-300">
          {hints > 99 ? '99+' : hints}
        </span>
      )}
    </span>
  )
  const chips = user?.chips ?? 0
  const left = numberText(hints ?? 0)
  const hintDialog = (
    <GlassDialog open={!!asking} onOpenChange={(on) => !on && !buying && closeHint()}>
      <GlassDialogContent className="w-[min(92vw,360px)]">
        <GlassDialogTitle>提示</GlassDialogTitle>
        <GlassDialogDescription className="tabular-nums">
          {asking?.step === null
            ? '从这里已无法到达虫洞。'
            : !user
              ? `登录后可用筹码购买提示，每个 ${HINT_PRICE} 筹码。`
              : `${refused === 'chips' ? '筹码不足。' : refused ? '购买失败，未扣除筹码。' : ''}每个 ${HINT_PRICE} 筹码。现有筹码 ${numberText(chips)}${hints ? `，提示 ${left} 个` : ''}。`}
        </GlassDialogDescription>
        {/* (The kit's submit buttons: the card stays up until the hints are paid for.) */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            const n = Number((e.nativeEvent as SubmitEvent).submitter?.getAttribute('value'))
            if (n > 0) void buyHints(n)
          }}
        >
          <GlassDialogFooter>
            <GlassDialogClose disabled={buying}>取消</GlassDialogClose>
            {asking?.step === null ? (
              <GlassDialogClose variant="solid" onClick={() => stage.current?.restart()}>
                重来
              </GlassDialogClose>
            ) : (
              // (Stacked from the bottom up, Cancel lowest: the smaller pack last, so at the top.)
              [...HINT_PACKS].reverse().map((n) => (
                <GlassDialogClose key={n} type="submit" value={String(n)} variant="solid" className="tabular-nums" disabled={buying || !user || chips < n * HINT_PRICE}>
                  {`${n} 个`}
                </GlassDialogClose>
              ))
            )}
          </GlassDialogFooter>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  )
  // (A workshop level, a set of one kept nowhere, goes by its own name.)
  const place = course.key === null ? course.name : `${worldIn(course, level).name} · 世界线 ${level + 1}`
  // (A long name cut short: upright, within the bar's middle; held sideways, set upright in the column, as wide as its buttons.)
  const where = (
    <GlassCard className="pointer-events-none flex h-10 max-w-[50vw] items-center gap-2 rounded-full px-4 text-[15px] font-semibold whitespace-nowrap" aria-live="polite">
      <span className="truncate">{place}</span>
    </GlassCard>
  )
  const whereSideways = (
    <GlassCard className="pointer-events-none flex flex-col items-center gap-0.5 rounded-[24px] px-2 py-2 text-[15px] font-semibold" aria-label={place}>
      {course.key === null ? (
        <span className="max-h-[40vh] w-8 truncate text-center leading-8 [text-orientation:upright] [writing-mode:vertical-rl]">{course.name}</span>
      ) : (
        <span className="tabular-nums">{level + 1}</span>
      )}
    </GlassCard>
  )

  return (
    <GameBase
      dev={DEV_CONFIG}
      inGame={null}
      report={{ kinds: ['progress'], about: () => ({ course: course.id, level: level + 1, levels: levels.length }) }}
      top={{ upright: where, sideways: whereSideways }}
      // (Up in the top bar, the player asked: at the foot, by the turns, it was too easily hit.)
      topRight={{ upright: restart, sideways: restart }}
      // (A bar of its own to stroke, the player asked: a stroke anywhere along the foot was too easily made by mistake.)
      // (No turning before the level that teaches it.)
      bottom={level >= course.turnFrom ? { upright: spinBar, sideways: spinBar } : undefined}
      bottomLeft={level >= course.turnFrom ? { upright: home, sideways: home } : undefined}
      bottomRight={{ upright: hintButton, sideways: hintButton }}
      menu={
        <>
          <GlassMenuItem value="choose" onSelect={() => {
              pause()
              setChoosing(true)
            }}>
            选择你的 Cubico
          </GlassMenuItem>
          <GlassMenuItem value="buyHints" onSelect={() => {
              pause()
              setRefused(null)
              setAsking({})
            }}>
            购买提示
          </GlassMenuItem>
          {course.hasLessons !== false && (
            <>
              <GlassMenuItem value="showLessons" onSelect={showLessons}>
                查看教学
              </GlassMenuItem>
              <GlassMenuItem
                value="forgetLessons"
                onSelect={() => {
                  forgetLessons()
                  teach(lessonsAt(now.current.level))
                }}
              >
                重置教学
              </GlassMenuItem>
            </>
          )}
        </>
      }
    >
      <div className="relative h-dvh overflow-hidden bg-black">
        <AnycubeCanvas onReady={onReady} onRest={onRest} onBegin={onBegin} insets={insets} label={course.name} paused={!!lesson && !picking} />
        {hint && <AnycubeHint hint={hint} stage={stage} insets={insets} onOver={() => setHint(null)} />}
      </div>
      {picker}
      {teacher}
      {hintDialog}
      <AnycubeCubico open={choosing} onClose={() => {
          setChoosing(false)
          if (paused.current === null) return
          deadline.current = performance.now() + paused.current
          paused.current = null
        }} onChoose={(skin) => stage.current?.setSkin(skin)} />
    </GameBase>
  )
}
