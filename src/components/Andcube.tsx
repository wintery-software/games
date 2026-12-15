import { useCallback, useEffect, useRef, useState } from 'react'
import { NextIcon, Refresh01Icon, RotateCcwSquareIcon, RotateCwSquareIcon, Undo02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { ACCENT } from '@/components/accent'
import AndcubeCanvas from '@/components/AndcubeCanvas'
import GameBase from '@/components/GameBase'
import { cssPx, isLandscapePhone, useLandscapePhone } from '@/components/layout'
import { GlassButton } from '@/components/liquid-glass'
import { GlassMenu, GlassMenuContent, GlassMenuGroup, GlassMenuLabel, GlassMenuRadioGroup, GlassMenuRadioItem, GlassMenuSub, GlassMenuSubContent, GlassMenuSubTrigger, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { notify } from '@/components/status'
import { useSettings } from '@/components/useSettings'
import type { Direction } from '@/puzzles/andcube/game'
import { LEVELS, loadProgress, passed, type Progress } from '@/puzzles/andcube/levels'
import { setSound } from '@/puzzles/andcube/sound'
import type { Stage } from '@/puzzles/andcube/stage'
import { andcubeTuning } from '@/puzzles/andcube/tuning'
import type { DevConfig } from '@/shared/tunable'

// andcube: a cube slid across a board of columns to the exit (puzzles/andcube/game.ts). A stroke across the
// screen, or an arrow key, sends it the way the stroke goes as the camera sees it; the camera turns round the
// board a quarter at a time. Each level passed opens the next; the levels open are chosen at the top.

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

const DEV_CONFIG: DevConfig = { tunables: [andcubeTuning] }

const levelName = (i: number) => `第 ${i + 1} 关`

/** The most rows a menu has held sideways (a phone's height): more levels than this go into submenus of as many. */
const MENU_ROWS = 6

const chunks = <T,>(all: T[], n: number) => Array.from({ length: Math.ceil(all.length / n) }, (_, i) => all.slice(i * n, i * n + n))

export default function Andcube() {
  const stage = useRef<Stage | null>(null)
  // Where the player last was: the last level open to them. (A game is made only in the browser: App.tsx.)
  const [progress, setProgress] = useState<Progress>(loadProgress)
  const [level, setLevel] = useState(() => progress.open - 1)
  const [moves, setMoves] = useState(0)
  const [won, setWon] = useState(false)
  const [busy, setBusy] = useState(false)
  const sideways = useLandscapePhone()
  const [{ effects }] = useSettings()
  useEffect(() => setSound(effects), [effects])
  /** The foot of the top bar, for the status under it. */
  const barFoot = useRef<HTMLDivElement>(null)
  const now = useRef({ level, won })
  now.current = { level, won }

  const onReady = useCallback((s: Stage) => {
    stage.current = s
    s.setLevel(LEVELS[now.current.level])
  }, [])

  const choose = (i: number) => {
    setLevel(i)
    setMoves(0)
    setWon(false)
    stage.current?.setLevel(LEVELS[i])
  }

  const onRest = useCallback(({ moves, won }: { moves: number; won: boolean }) => {
    setMoves(moves)
    setBusy(false)
    if (!won || now.current.won) return
    setWon(true)
    setProgress((p) => passed(p, now.current.level, moves))
    notify(`过关 · ${moves} 步`)
  }, [])

  const send = (dir: Direction) => {
    if (now.current.won) return
    setBusy(true)
    stage.current?.push(dir)
  }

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
      else if (e.code === 'Enter' && now.current.won && now.current.level + 1 < LEVELS.length) choose(now.current.level + 1)
      else return
      e.preventDefault()
    }
    addEventListener('keydown', onKey)
    return () => removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // A stroke: a move once it is long enough, one a stroke.
  const stroke = useRef<{ id: number; x: number; y: number; done: boolean } | null>(null)
  const onDown = (e: React.PointerEvent) => {
    if (stroke.current) return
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
  const onUp = (e: React.PointerEvent) => {
    if (stroke.current?.id === e.pointerId) stroke.current = null
  }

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

  const last = level + 1 >= LEVELS.length
  const round = 'w-12 !px-0'
  const undo = <GlassButton size="lg" material="clear" className={round} icon={<HugeiconsIcon icon={Undo02Icon} />} aria-label="撤销" disabled={!moves || won} onClick={() => stage.current?.undo()} />
  const restart = <GlassButton size="lg" material="clear" className={round} icon={<HugeiconsIcon icon={Refresh01Icon} />} aria-label="重来" disabled={(!moves && !won) || busy} onClick={() => choose(level)} />
  const turns = (
    <>
      <GlassButton size="lg" material="clear" className={round} icon={<HugeiconsIcon icon={RotateCcwSquareIcon} />} aria-label="向左转" onClick={() => stage.current?.turn(-1)} />
      <GlassButton size="lg" material="clear" className={round} icon={<HugeiconsIcon icon={RotateCwSquareIcon} />} aria-label="向右转" onClick={() => stage.current?.turn(1)} />
    </>
  )
  const next = (alone: boolean) =>
    alone ? (
      <GlassButton size="lg" material="tinted" className={`${round} ${ACCENT}`} icon={<HugeiconsIcon icon={NextIcon} />} aria-label="下一关" onClick={() => choose(level + 1)} />
    ) : (
      <GlassButton size="lg" material="tinted" className={`min-w-[120px] ${ACCENT}`} onClick={() => choose(level + 1)}>
        下一关
      </GlassButton>
    )
  const options = LEVELS.map((_, i) => ({ value: String(i), label: levelName(i), disabled: i >= progress.open }))
  const opened = options.filter((o) => !o.disabled)
  const levelRadios = (part: typeof options) => (
    <GlassMenuRadioGroup value={String(level)} onValueChange={(v) => v && choose(Number(v))}>
      {part.map((o) => (
        <GlassMenuRadioItem key={o.value} value={o.value} closeOnSelect>
          {o.label}
        </GlassMenuRadioItem>
      ))}
    </GlassMenuRadioGroup>
  )

  return (
    <GameBase
      dev={DEV_CONFIG}
      statusBelow={sideways ? undefined : barFoot}
      inGame={null}
      top={{
        upright: <GlassSelect label="关卡" className="!w-36 gap-0 [&>:first-child]:sr-only" options={options} value={String(level)} onValueChange={(v) => v && choose(Number(v))} />,
        sideways: (
          <GlassMenu>
            <GlassMenuTrigger aria-label={levelName(level)} className="w-12 px-0 font-semibold tabular-nums">
              {level + 1}
            </GlassMenuTrigger>
            <GlassMenuContent side="right" align="center">
              <GlassMenuGroup>
                <GlassMenuLabel>关卡</GlassMenuLabel>
                {/* A short screen: the levels open, a few at a time, each few in a menu of its own past the first few. */}
                {opened.length <= MENU_ROWS ? (
                  levelRadios(opened)
                ) : (
                  chunks(opened, MENU_ROWS).map((part) => (
                    <GlassMenuSub key={part[0].value}>
                      <GlassMenuSubTrigger>{`第 ${Number(part[0].value) + 1}–${Number(part[part.length - 1].value) + 1} 关`}</GlassMenuSubTrigger>
                      <GlassMenuSubContent>{levelRadios(part)}</GlassMenuSubContent>
                    </GlassMenuSub>
                  ))
                )}
              </GlassMenuGroup>
            </GlassMenuContent>
          </GlassMenu>
        ),
      }}
      bottomLeft={{ upright: undo, sideways: undo }}
      bottom={{ upright: <div className="flex items-center gap-2">{won && !last ? next(false) : turns}</div>, sideways: won && !last ? next(true) : turns }}
      bottomRight={{ upright: restart, sideways: restart }}
    >
      <div className="relative h-dvh overflow-hidden bg-black" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        <AndcubeCanvas onReady={onReady} onRest={onRest} insets={insets} label="andcube" />
        <div ref={barFoot} aria-hidden className="pointer-events-none absolute inset-x-0 top-(--bar) h-0" />
      </div>
    </GameBase>
  )
}
