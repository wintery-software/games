import { useCallback, useEffect, useRef, useState } from 'react'
import { Refresh01Icon, RotateCcwSquareIcon, RotateCwSquareIcon, Undo02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import AndcubeCanvas from '@/components/AndcubeCanvas'
import GameBase from '@/components/GameBase'
import { cssPx, isLandscapePhone, useLandscapePhone } from '@/components/layout'
import { GlassButton, GlassCard } from '@/components/liquid-glass'
import { go } from '@/components/nav'
import { useSettings } from '@/components/useSettings'
import type { Direction } from '@/puzzles/andcube/game'
import { LEVELS, loadProgress, passed } from '@/puzzles/andcube/levels'
import { playSound, setSound } from '@/puzzles/andcube/sound'
import type { Stage } from '@/puzzles/andcube/stage'
import { andcubeTuning } from '@/puzzles/andcube/tuning'
import { worldOf } from '@/puzzles/andcube/worlds'
import type { DevConfig } from '@/shared/tunable'

// andcube: a head slid across a board of columns into a black hole (puzzles/andcube/game.ts). A stroke across the
// screen, or an arrow key, sends it the way the stroke goes as the camera sees it; the view turns round the board a
// quarter at a time. A level passed, the next comes in; the last passed, back to the puzzles. Some levels are timed.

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

/** The seconds left from which the clock ticks, and is red. */
const HURRY_S = 10

const DEV_CONFIG: DevConfig = { tunables: [andcubeTuning] }

const clockText = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`

export default function Andcube() {
  const stage = useRef<Stage | null>(null)
  // Where the player last was: the last level open to them. (A game is made only in the browser: App.tsx.)
  const [level, setLevel] = useState(() => loadProgress().open - 1)
  const [moves, setMoves] = useState(0)
  /** A timed level's seconds left, once it has come in (null: not timed, or not yet). */
  const [left, setLeft] = useState<number | null>(null)
  const sideways = useLandscapePhone()
  const [{ effects }] = useSettings()
  useEffect(() => setSound(effects), [effects])
  const now = useRef({ level })
  now.current = { level }
  /** When a timed level's time runs out (ms, performance.now's), once it has begun. */
  const deadline = useRef<number | null>(null)

  const onReady = useCallback((s: Stage) => {
    stage.current = s
    s.setLevel(LEVELS[now.current.level], now.current.level)
  }, [])

  const onBegin = useCallback(() => {
    const seconds = LEVELS[now.current.level].seconds
    deadline.current = seconds ? performance.now() + seconds * 1000 : null
    setLeft(seconds ?? null)
    setMoves(0)
  }, [])

  const onRest = useCallback(({ moves, won }: { moves: number; won: boolean }) => {
    setMoves(moves)
    if (!won) return
    // Passed: on to the next level, or after the last back to the puzzles.
    const i = now.current.level
    passed(loadProgress(), i, moves)
    deadline.current = null
    setLeft(null)
    if (i + 1 >= LEVELS.length) return go('/puzzles/')
    setLevel(i + 1)
    setMoves(0)
    stage.current?.setLevel(LEVELS[i + 1], i + 1)
  }, [])

  // A timed level's clock: the seconds left shown, ticking at the end, the black hole hungrier, and at none the level lost.
  useEffect(() => {
    let raf = 0
    let shown = -1
    const loop = () => {
      raf = requestAnimationFrame(loop)
      const end = deadline.current
      const seconds = LEVELS[now.current.level].seconds
      if (end === null || !seconds) return
      const ms = end - performance.now()
      const s = Math.max(0, Math.ceil(ms / 1000))
      if (s !== shown) {
        shown = s
        setLeft(s)
        if (s <= HURRY_S && s > 0) playSound('tick', 1 - s / HURRY_S)
      }
      stage.current?.setUrgency(1 - Math.max(0, ms) / (seconds * 1000))
      if (ms <= 0) {
        deadline.current = null
        stage.current?.setUrgency(0)
        stage.current?.lose()
      }
    }
    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
  }, [])

  const send = (dir: Direction) => stage.current?.push(dir)

  // The keys.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || (e.target instanceof HTMLElement && e.target.closest('input, textarea, [role=listbox], [role=menu]'))) return
      const s = stage.current
      if (!s) return
      const way = KEYS[e.code]
      if (way) send(s.directionOf(way[0], way[1]))
      else if (e.code === 'KeyZ' || e.code === 'Backspace') s.undo()
      else if (e.code === 'KeyR') s.restart()
      else if (e.code === 'KeyQ') s.turn(-1)
      else if (e.code === 'KeyE') s.turn(1)
      else return
      e.preventDefault()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
  }, [])

  // A stroke: a move once it is long enough, one a stroke. (Its end is listened for on the window: a finger lifted
  // over a button, or off the screen, ends it too.)
  const stroke = useRef<{ id: number; x: number; y: number; done: boolean } | null>(null)
  const onDown = (e: React.PointerEvent) => {
    if (stroke.current && !stroke.current.done) return
    stroke.current = { id: e.pointerId, x: e.clientX, y: e.clientY, done: false }
  }
  const onMove = (e: React.PointerEvent) => {
    const s = stroke.current
    if (!s || s.id !== e.pointerId || s.done) return
    const dx = e.clientX - s.x
    const dy = e.clientY - s.y
    if (Math.hypot(dx, dy) < STROKE_PX || !stage.current) return
    s.done = true
    send(stage.current.directionOf(dx, dy))
  }
  useEffect(() => {
    const up = (e: PointerEvent) => {
      if (stroke.current?.id === e.pointerId) stroke.current = null
    }
    addEventListener('pointerup', up)
    addEventListener('pointercancel', up)
    return () => {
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

  const round = 'w-12 !px-0'
  const undo = <GlassButton size="lg" material="clear" className={round} icon={<HugeiconsIcon icon={Undo02Icon} />} aria-label="撤销" disabled={!moves} onClick={() => stage.current?.undo()} />
  const restart = <GlassButton size="lg" material="clear" className={round} icon={<HugeiconsIcon icon={Refresh01Icon} />} aria-label="重来" onClick={() => stage.current?.restart()} />
  const turns = (
    <>
      <GlassButton size="lg" material="clear" className={round} icon={<HugeiconsIcon icon={RotateCcwSquareIcon} />} aria-label="向左转" onClick={() => stage.current?.turn(-1)} />
      <GlassButton size="lg" material="clear" className={round} icon={<HugeiconsIcon icon={RotateCwSquareIcon} />} aria-label="向右转" onClick={() => stage.current?.turn(1)} />
    </>
  )
  const hurry = left !== null && left <= HURRY_S
  const clock = left !== null && <span className={`tabular-nums ${hurry ? 'text-red-600 dark:text-red-400' : ''}`}>{clockText(left)}</span>
  const world = worldOf(level).name
  const where = (
    <GlassCard className="pointer-events-none flex h-10 items-center gap-2 rounded-full px-4 text-[15px] font-semibold whitespace-nowrap" aria-live="polite">
      <span>{`${world} · 第 ${level + 1} 关`}</span>
      {clock}
    </GlassCard>
  )
  const whereSideways = (
    <GlassCard className="pointer-events-none flex flex-col items-center gap-0.5 rounded-[24px] px-2 py-2 text-[15px] font-semibold" aria-label={`${world} · 第 ${level + 1} 关`}>
      <span className="tabular-nums">{level + 1}</span>
      {clock && <span className="text-[13px]">{clock}</span>}
    </GlassCard>
  )

  return (
    <GameBase
      dev={DEV_CONFIG}
      inGame={null}
      top={{ upright: where, sideways: whereSideways }}
      bottomLeft={{ upright: undo, sideways: undo }}
      bottom={{ upright: <div className="flex items-center gap-2">{turns}</div>, sideways: turns }}
      bottomRight={{ upright: restart, sideways: restart }}
    >
      <div className="relative h-dvh overflow-hidden bg-black" onPointerDown={onDown} onPointerMove={onMove}>
        <AndcubeCanvas onReady={onReady} onRest={onRest} onBegin={onBegin} insets={insets} label="andcube" />
      </div>
    </GameBase>
  )
}
