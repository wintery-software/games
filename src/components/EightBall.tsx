import { EvilIcon, HashtagIcon, HourglassIcon, NeutralIcon, NextIcon, PlayIcon, Refresh01Icon, SkullIcon, SmileIcon, Target02Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useCallback, useEffect, useRef, useState } from 'react'

import { GlassButton, GlassCard, GlassLens } from '@/components/liquid-glass'
import { useLandscapePhone } from '@/components/layout'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import { GlassActionButton } from '@/components/liquid-glass/glass-action-button'
import { GlassPopover, GlassPopoverContent, GlassPopoverTrigger } from '@/components/liquid-glass/glass-popover'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { GlassMenu, GlassMenuCheckboxItem, GlassMenuContent, GlassMenuGroup, GlassMenuLabel, GlassMenuRadioGroup, GlassMenuRadioItem, GlassMenuSeparator, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { notify, useReconnecting } from '@/components/status'
import Confetti from '@/components/Confetti'
import GameBase from '@/components/GameBase'
import { billiardsTuning } from '@/game/tuning'
import type { DevConfig } from '@/game/tunable'
import TableCanvas from '@/components/TableCanvas'
import { BallIcon } from '@/components/ui'
import { LEVEL_NAME, LEVELS, type Level } from '@/game/ai'
import type { Match, Note, Ui } from '@/game/match'
import type { FromRoom, Table } from '@/game/net'
import { parseSeed, position } from '@/game/position'
import { createRoom, lastRoom, RoomLink, roomToGoBackTo, userId } from '@/game/room'
import type { Group } from '@/game/rules'
import { tilt } from '@/game/tilt'
import { useCoarse } from '@/components/useCoarse'
import { CLOCKS, type Settings } from '@/game/settings'
import { useSettings } from '@/components/useSettings'
import { go as goTo } from '@/components/nav'
import { enableMusic, preloadMusic, setEffects, setMusic, sound, unlock } from '@/game/sound'

/** Dark with the system, or always where the page is (class="dark" on <html>, see Layout). */
function useDark() {
  const [dark, setDark] = useState(false)
  useEffect(() => {
    const q = matchMedia('(prefers-color-scheme: dark)')
    const night = document.documentElement.classList.contains('dark')
    setDark(night || q.matches)
    const on = () => setDark(night || q.matches)
    q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [])
  return dark
}

/**
 * The shot clock, in the shooter's pill: a pale fill that runs down, and the seconds left. It runs on
 * its own frames, off React.
 */
function ShotClock({ deadline, total }: { deadline: number; total: number }) {
  const fill = useRef<HTMLSpanElement>(null)
  const secs = useRef<HTMLSpanElement>(null)
  useEffect(() => {
    let raf = 0
    const tick = () => {
      // React lets go of the refs before this effect's cleanup runs: a frame can land in between.
      if (!fill.current || !secs.current) return
      const left = Math.max(0, Math.min(total * 1000, deadline - performance.now()))
      fill.current.style.clipPath = `inset(0 ${100 - left / (total * 10)}% 0 0 round 9999px)`
      const n = Math.ceil(left / 1000)
      secs.current.textContent = String(n)
      secs.current.toggleAttribute('data-low', n <= 5)
      raf = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(raf)
  }, [deadline, total])
  return (
    <>
      <span ref={fill} className="absolute inset-0 z-10 rounded-full bg-sky-100 transition-opacity [[data-glass-moving]_&]:opacity-0 dark:bg-sky-900/70" />
      <span ref={secs} className="relative z-20 w-[2ch] text-right text-[15px] font-semibold text-sky-700 tabular-nums data-[low]:text-red-600 dark:text-sky-300 dark:data-[low]:text-red-400" />
    </>
  )
}

/**
 * Whose turn it is: the kit's travelling lens moves to the shooter. A player's pill carries the shot
 * clock; on the computer's turn, till it strikes, a light passes along its name.
 */
function Turn({ names, marks, tones, groups, turn, deadline, total, thinking, upright }: { names: [string, string]; marks: [React.ReactNode, React.ReactNode]; tones: [string, string]; groups: [Group | null, Group | null]; turn: 0 | 1 | null; deadline: number | null; total: number; thinking: boolean; upright?: boolean }) {
  // `upright`: the two players one over the other (a phone held sideways).
  return (
    <div role="radiogroup" aria-label="轮次" data-glass-host="" className={`pointer-events-none relative isolate inline-flex gap-1 bg-black/[0.05] p-1 dark:bg-white/[0.08] ${upright ? 'flex-col items-stretch rounded-[24px]' : 'items-center rounded-full'}`}>
      <GlassLens value={turn} />
      {names.map((name, i) => (
        <span key={i} role="radio" aria-checked={turn === i} aria-busy={turn === i && thinking} className={`relative flex h-10 items-center gap-2 rounded-full ${upright ? 'justify-center px-3' : 'px-4 sm:px-5'}`}>
          {turn === i && <span data-glass-highlight="" className="absolute inset-0 rounded-full bg-white shadow-sm transition-opacity [[data-glass-moving]_&]:opacity-0 dark:bg-neutral-700" />}
          {/* The computer thinking: the pill in the shot clock's pale blue, all of it. */}
          {turn === i && thinking && <span className="absolute inset-0 z-10 rounded-full bg-sky-100 transition-opacity [[data-glass-moving]_&]:opacity-0 dark:bg-sky-900/70" />}
          {/* Red 3 and 11 stand for the groups: red reads on white and on dark glass, where yellow is lost on white. */}
          {groups[i] && <BallIcon n={groups[i] === 'solid' ? 3 : 11} size={16} className="relative z-20" />}
          {marks[i] && <span className={`relative z-20 flex ${tones[i]}`}>{marks[i]}</span>}
          <span className={`relative z-20 text-[15px] font-semibold whitespace-nowrap ${turn === i && thinking ? 'thinking' : tones[i]}`}>{name}</span>
          {turn === i && deadline !== null && total > 0 && <ShotClock deadline={deadline} total={total} />}
        </span>
      ))}
    </div>
  )
}

/** The balls the shooter may play, in number order: in a row, or `upright`, in a column (two, past eight balls). */
function Targets({ balls, upright }: { balls: number[]; upright?: boolean }) {
  return (
    <GlassCard
      className={upright ? 'grid grid-flow-col grid-rows-[repeat(8,auto)] gap-1 rounded-full px-2.5 py-3' : 'flex h-10 items-center gap-1 rounded-full px-3 sm:gap-1.5'}
      aria-label="目标球"
      role="list"
    >
      {balls.map((n) => (
        <span key={n} role="listitem" aria-label={String(n)} className="ball-in">
          <BallIcon n={n} number size={22} className={upright ? 'size-[19px]' : 'max-sm:size-[19px]'} />
        </span>
      ))}
    </GlassCard>
  )
}

/**
 * The power slider. Letting go of it strikes, unless the player asked for a strike button (a stray
 * touch then only sets the power): the button strikes, once there is power to strike with.
 * `upright` (a phone held sideways): the slider turned to run down the controls' column, more power the
 * further down (a finger pulled up from the bottom edge is the phone's own gesture), under the strike button.
 */
function Power({ power, enabled, dark, button, upright, onPower, onShoot }: { power: number; enabled: boolean; dark: boolean; button: boolean; upright: boolean; onPower: (p: number) => void; onShoot: () => void }) {
  // Held sideways, the slider is turned upright and its box reads the finger (UprightPower): what the slider reads
  // itself, across, is wrong, so a value it sets is put right at once (a value passed in anew sets it back).
  const [nudge, setNudge] = useState(0)
  const slider = (
    <RangeSlider
      label="力度"
      showValue={false}
      size="sm"
      color={dark ? '#38bdf8' : '#0369a1'}
      theme={dark ? 'dark' : 'light'}
      value={Math.round(power * 100) + (upright ? (nudge % 2) * 1e-6 : 0)}
      onChange={upright ? () => setNudge((n) => n + 1) : (v) => onPower(v / 100)}
    />
  )
  // Marks at 25, 50 and 75 under the track (the value runs the track's full width).
  const marks = [25, 50, 75].map((n) => <span key={n} aria-hidden className="pointer-events-none absolute bottom-0 h-1 w-px -translate-x-1/2 rounded-full bg-slate-400/70 dark:bg-slate-500" style={{ left: `${n}%` }} />)
  return (
    <div className={`flex items-center gap-4 transition-opacity duration-300 ${upright ? 'flex-col' : ''} ${enabled ? '' : 'pointer-events-none opacity-50'}`}>
      {upright ? (
        <UprightPower power={power} onPower={onPower} onShoot={button ? undefined : onShoot}>
          {slider}
          {marks}
        </UprightPower>
      ) : (
        <div
          // The label is for screen readers only: the cue drawing back on the table says what this is.
          className={`relative ${button ? 'w-[min(42vw,360px)]' : 'w-[min(56vw,420px)]'} [&>div>div:first-child]:sr-only`}
          onPointerDown={() => unlock()}
          onPointerUp={button ? undefined : onShoot}
        >
          {slider}
          {marks}
        </div>
      )}
    </div>
  )
}

/**
 * The power slider turned to run downwards (`children`: the slider, as it is laid out across), in a box as tall
 * as its length that reads the finger itself, up and down, as the slider reads it across: from the thumb, a
 * drag from where it is; elsewhere, straight there. A finger on the slider is the slider's too, so its thumb
 * turns to glass while held; the value is this box's alone (the slider's own, read across, is put right: Power).
 */
function UprightPower({ power, onPower, onShoot, children }: { power: number; onPower: (p: number) => void; onShoot?: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const drag = useRef<{ id: number; y0: number; from: number } | null>(null)
  const at = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    return { f: (e.clientY - r.top) / r.height, h: r.height }
  }
  const clamp = (f: number) => Math.min(1, Math.max(0, f))
  return (
    <div
      ref={box}
      className="relative w-12 cursor-grab touch-none select-none [--len:min(220px,calc(100dvh-160px))]"
      style={{ height: 'var(--len)' }}
      onPointerDown={(e) => {
        if (e.button !== 0 || drag.current) return
        unlock()
        // Held by the slider (it takes the finger on its track), or else by this box.
        if (!(e.target as Element).hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId)
        const { f, h } = at(e)
        const near = Math.abs(f - power) * h < 24
        drag.current = { id: e.pointerId, y0: f, from: near ? power : clamp(f) }
        if (!near) onPower(clamp(f))
      }}
      // Before the slider hears it (its moves are read across, a frame late): the finger's move is this box's alone.
      onPointerMoveCapture={(e) => {
        const d = drag.current
        if (!d || e.pointerId !== d.id) return
        e.stopPropagation()
        onPower(clamp(d.from + at(e).f - d.y0))
      }}
      onPointerUp={(e) => {
        if (drag.current?.id !== e.pointerId) return
        drag.current = null
        onShoot?.()
      }}
      onPointerCancel={() => (drag.current = null)}
    >
      {/* Its start at the top. The label is for screen readers only. */}
      <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rotate-90 [&>div>div:first-child]:sr-only" style={{ width: 'var(--len)' }}>
        {children}
      </div>
    </div>
  )
}

type SpinXY = { x: number; y: number }

/**
 * The face of the cue ball, with the dot where the cue will strike it. Set by pressing or dragging
 * on it, if `onSpin` is given. While a drag is on, the dot is moved here, straight on the page, and
 * follows the pointer at once; the match hears of it once a frame (each time the page's controls
 * are drawn again, too slow to wait for).
 */
function SpinFace({ spin, size, onSpin }: { spin: SpinXY; size: number; onSpin?: (s: SpinXY) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const dotRef = useRef<HTMLSpanElement>(null)
  const [held, setHeld] = useState(false)
  const pending = useRef<SpinXY | null>(null)
  const frame = useRef(0)
  useEffect(() => () => cancelAnimationFrame(frame.current), [])
  const tell = (s: SpinXY) => {
    pending.current = s
    if (frame.current) return
    frame.current = requestAnimationFrame(() => {
      frame.current = 0
      if (pending.current) onSpin!(pending.current)
      pending.current = null
    })
  }
  const end = () => {
    if (!held) return
    cancelAnimationFrame(frame.current)
    frame.current = 0
    if (pending.current) onSpin!(pending.current)
    pending.current = null
    setHeld(false)
  }
  const set = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    let x = ((e.clientX - r.left) / r.width) * 2 - 1
    let y = ((e.clientY - r.top) / r.height) * 2 - 1
    const d = Math.hypot(x, y)
    if (d > 0.78) {
      x = (x / d) * 0.78
      y = (y / d) * 0.78
    }
    // Screen up is a hit above centre: follow.
    const el = dotRef.current!
    el.style.left = `${50 + x * 50}%`
    el.style.top = `${50 + y * 50}%`
    tell({ x, y: -y })
  }
  const dot = size >= 100 ? 'size-5 ring-[3px]' : 'size-2.5 ring-2'
  return (
    <div
      ref={ref}
      role={onSpin ? 'slider' : undefined}
      aria-label={onSpin ? '杆法' : undefined}
      aria-valuetext={onSpin ? `${Math.round(spin.x * 100)}, ${Math.round(spin.y * 100)}` : undefined}
      className={`relative shrink-0 rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffffff,#e2e8f0_55%,#94a3b8)] shadow-[inset_0_-2px_6px_rgba(15,23,42,0.25)] ${onSpin ? 'cursor-crosshair touch-none' : 'pointer-events-none'}`}
      style={{ width: size, height: size }}
      onPointerDown={
        onSpin &&
        ((e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          setHeld(true)
          set(e)
        })
      }
      onPointerMove={onSpin && ((e) => held && set(e))}
      onPointerUp={end}
      onPointerCancel={end}
      onDoubleClick={onSpin && (() => onSpin({ x: 0, y: 0 }))}
    >
      {/* Faint rings at a third and two thirds of the way out, to place the dot by. */}
      {size >= 100 && (
        <>
          <span className="absolute inset-[37%] rounded-full border border-slate-400/40" />
          <span className="absolute inset-[24%] rounded-full border border-slate-400/30" />
        </>
      )}
      {/* Eased only when it moves by itself (back to the centre after a shot), never behind the pointer. */}
      <span
        ref={dotRef}
        className={`absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-sky-700 ring-white ${held ? '' : 'transition-[left,top] duration-150 ease-out'} ${dot}`}
        style={{ left: `${50 + spin.x * 50}%`, top: `${50 - spin.y * 50}%` }}
      />
    </div>
  )
}

function SpinPad({ spin, enabled, onSpin, onCover }: { spin: SpinXY; enabled: boolean; onSpin: (s: SpinXY) => void; onCover: (open: boolean) => void }) {
  // Touch screens: a finger is too big for the small ball, so a tap opens a large one.
  const coarse = useCoarse()
  const dim = `transition-opacity duration-300 ${enabled ? '' : 'pointer-events-none opacity-50'}`
  if (!coarse) {
    return (
      <div className={dim}>
        <SpinFace spin={spin} size={44} onSpin={onSpin} />
      </div>
    )
  }
  // A round glass button, as the kit's docs write an icon alone, with the ball in it.
  return (
    <GlassPopover onOpenChange={onCover}>
      <GlassPopoverTrigger className="w-12 px-0" aria-label="杆法" disabled={!enabled}>
        <SpinFace spin={spin} size={32} />
      </GlassPopoverTrigger>
      <GlassPopoverContent over="edge" side="top" align="start">
        <div className="flex justify-center">
          <SpinFace spin={spin} size={Math.min(220, Math.round(innerWidth * 0.56))} onSpin={onSpin} />
        </div>
      </GlassPopoverContent>
    </GlassPopover>
  )
}

/**
 * The game's action buttons (ready, another game), in the accent. The glass body starts 24px
 * before the label but ends 17px after it: 7px more after the label (its box has -16px margins)
 * puts the label in the middle.
 */
const ACTION = 'bg-sky-700 text-white dark:bg-sky-400 dark:text-sky-950 [&>span:has(>.invisible)]:!mr-[-9px]'

/** A note, coloured: a foul in red, a group by its ball. */
function NoteText({ note }: { note: Note }) {
  const red = 'text-red-600 dark:text-red-400'
  switch (note.kind) {
    case 'foul':
      return (
        <span>
          {note.who} <span className={red}>犯规</span> · {note.detail}
        </span>
      )
    case 'assign':
      return (
        <span className="inline-flex items-center gap-1.5">
          {note.who} 打
          <BallIcon n={note.group === 'solid' ? 3 : 11} size={16} />
          {note.group === 'solid' ? '全色' : '花色'}
        </span>
      )
    case 'rerack':
      return (
        <span>
          <span className={red}>开球无效</span> · 对方重新开球
        </span>
      )
    case 'eight':
      return (
        <span className="inline-flex items-center gap-1.5">
          <BallIcon n={8} size={16} />
          黑八复位
        </span>
      )
  }
}

/** Resolves once the other side is ready: the computer takes a moment, a second player on the same device already is. */
function waitForOpponent(vs: 'ai' | 'duo') {
  return new Promise<void>((done) => window.setTimeout(done, vs === 'ai' ? 600 : 0))
}

/** Comes in the way the controls do (.enter in global.css) while `show` is on, and goes the way it came. */
function Pop({ show, delay = '0ms', children }: { show: boolean; delay?: string; children: React.ReactNode }) {
  const [mounted, setMounted] = useState(show)
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!show) {
      setOn(false)
      const t = window.setTimeout(() => setMounted(false), 800)
      return () => clearTimeout(t)
    }
    setMounted(true)
    // Drawn once as it starts, then moved in, so the transition has somewhere to start from.
    let raf = requestAnimationFrame(() => (raf = requestAnimationFrame(() => setOn(true))))
    return () => cancelAnimationFrame(raf)
  }, [show])
  if (!mounted) return null
  return (
    <div inert={!show} className={`enter ${on ? 'enter-in' : ''}`} style={{ '--enter-delay': on ? delay : '0ms' } as React.CSSProperties}>
      {children}
    </div>
  )
}

type Refusal = 'missing' | 'full' | 'replaced' | 'failed' | 'ended'
const REFUSAL: Record<Refusal, string> = {
  missing: '房间不存在',
  full: '房间已满',
  replaced: '已在其他页面打开',
  failed: '无法创建房间',
  ended: '对方已退出游戏',
}

/** A level's own colour, where it has one: the unbeatable computer's name is a deep red. */
const LEVEL_TONE: Partial<Record<Level, string>> = { unbeatable: 'text-red-700 dark:text-red-600' }

/** The computer's face at each level, from a smile to a skull. */
const LEVEL_FACE = { easy: SmileIcon, normal: NeutralIcon, insane: EvilIcon, unbeatable: SkullIcon } satisfies Record<Level, unknown>

function LevelFace({ level }: { level: Level }) {
  return <HugeiconsIcon icon={LEVEL_FACE[level]} size={16} className="shrink-0" aria-hidden />
}

/** A level's face and name, in its colour. */
function levelLabel(l: Level, text: string) {
  return (
    <span className={`inline-flex items-center gap-2 ${LEVEL_TONE[l] ?? ''}`}>
      <LevelFace level={l} />
      {text}
    </span>
  )
}

/** The computer's seat before the game, as a lobby has it: who sits there, at what level. */
/** One width for every level, wide enough for the longest: the list opens as wide as the control. */
function LevelSelect({ level, onLevel }: { level: Level; onLevel: (l: Level) => void }) {
  return (
    <GlassSelect
      label="电脑难度"
      className={`!w-52 gap-0 [&>:first-child]:sr-only [&>button]:gap-2 ${level === 'unbeatable' ? '[&>button]:!text-red-700 dark:[&>button]:!text-red-600' : ''}`}
      options={LEVELS.map((l) => ({ value: l, label: levelLabel(l, `电脑 (${LEVEL_NAME[l]})`) }))}
      value={level}
      onValueChange={(v) => v && onLevel(v as Level)}
    />
  )
}

/** The strike button, for a player who asked for one (the power slider's release then strikes no more). Held sideways, the icon alone. */
function Shoot({ power, enabled, upright, onShoot }: { power: number; enabled: boolean; upright: boolean; onShoot: () => void }) {
  return (
    <GlassButton
      size="lg"
      material="tinted"
      className={`bg-sky-700 text-white dark:bg-sky-400 dark:text-sky-950 ${upright ? 'w-12 !px-0' : ''}`}
      icon={upright ? <HugeiconsIcon icon={Target02Icon} /> : undefined}
      aria-label={upright ? '击球' : undefined}
      disabled={!enabled || power < 0.02}
      onClick={() => {
        unlock()
        onShoot()
      }}
    >
      {upright ? null : '击球'}
    </GlassButton>
  )
}

/** Held sideways, the computer's level as its face alone, in a round button in the bar's column; the levels in a menu. */
function LevelMenu({ level, onLevel, onCover }: { level: Level; onLevel: (l: Level) => void; onCover: (open: boolean) => void }) {
  return (
    <GlassMenu onOpenChange={onCover}>
      <GlassMenuTrigger aria-label={`电脑难度 ${LEVEL_NAME[level]}`} className={`w-12 px-0 ${LEVEL_TONE[level] ?? ''}`}>
        <HugeiconsIcon icon={LEVEL_FACE[level]} />
      </GlassMenuTrigger>
      <GlassMenuContent side="right" align="center">
        <GlassMenuGroup>
          <GlassMenuLabel>电脑难度</GlassMenuLabel>
          <GlassMenuRadioGroup value={level} onValueChange={(v) => v && onLevel(v as Level)}>
            {LEVELS.map((l) => (
              // A level picked closes the menu, as the select does held upright.
              <GlassMenuRadioItem key={l} value={l} closeOnSelect>
                {levelLabel(l, LEVEL_NAME[l])}
              </GlassMenuRadioItem>
            ))}
          </GlassMenuRadioGroup>
        </GlassMenuGroup>
      </GlassMenuContent>
    </GlassMenu>
  )
}

/**
 * Held sideways, an action in a round button, its icon alone (GlassActionButton has no upright form): while it
 * runs an hourglass, once done a check.
 */
function RoundAction({ label, icon, onAction }: { label: string; icon: typeof PlayIcon; onAction: () => unknown }) {
  const [state, setState] = useState<'idle' | 'pending' | 'done'>('idle')
  return (
    <GlassButton
      size="lg"
      material="tinted"
      className="w-12 !px-0 bg-sky-700 text-white dark:bg-sky-400 dark:text-sky-950"
      icon={<HugeiconsIcon icon={state === 'pending' ? HourglassIcon : state === 'done' ? Tick02Icon : icon} />}
      aria-label={label}
      disabled={state !== 'idle'}
      onClick={async () => {
        setState('pending')
        try {
          await onAction()
          setState('done')
        } catch {
          setState('idle')
        }
      }}
    />
  )
}

/**
 * Before the game: a seed, to play its table (position.ts) instead of a fresh rack. Nothing changes
 * till it is confirmed (the button, or Enter); an empty seed is a fresh rack. The button shows the
 * seed in force.
 */
function SeedPicker({ text, seed, onText, onApply, onCover }: { text: string; seed: number | null; onText: (t: string) => void; onApply: () => void; onCover: (open: boolean) => void }) {
  const [open, setOpen] = useState(false)
  const bad = text !== '' && parseSeed(text) === null
  const show = (o: boolean) => {
    setOpen(o)
    onCover(o)
  }
  const apply = () => {
    if (bad) return
    onApply()
    show(false)
  }
  return (
    <GlassPopover open={open} onOpenChange={show}>
      <GlassPopoverTrigger aria-label="种子" className={seed === null ? 'w-12 px-0' : ''}>
        <HugeiconsIcon icon={HashtagIcon} />
        {seed}
      </GlassPopoverTrigger>
      <GlassPopoverContent over="edge" side="top" align="end">
        <GlassInput
          aria-label="种子"
          placeholder="种子"
          inputMode="numeric"
          autoComplete="off"
          maxLength={10}
          aria-invalid={bad}
          className="w-full"
          clearLabel="清除"
          value={text}
          onValueChange={(v: string) => onText(v.replace(/\D/g, '').slice(0, 10))}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return
            e.preventDefault()
            apply()
          }}
        />
        <GlassButton material="tinted" disabled={bad} className="w-full bg-sky-700 text-white dark:bg-sky-400 dark:text-sky-950" onClick={apply}>
          确定
        </GlassButton>
      </GlassPopoverContent>
    </GlassPopover>
  )
}

/**
 * The game's own items in the settings menu (GameBase), after the ones every game shares: this player's
 * strike button, then the game's settings (the lines after contact, the shot clock; the computer's level
 * is chosen above the table, before the game). The game's hold still while a game is played, in every
 * mode; online they are the room's, which only its creator can change.
 */
function GameItems({
  settings,
  onChange,
  assist,
  onAssist,
  clock,
  onClock,
  roomLocked,
}: {
  settings: Settings
  onChange: (s: Partial<Settings>) => void
  /** The lines after contact, in force. */
  assist: boolean
  onAssist: (on: boolean) => void
  /** The clock in force: seconds, 0 for none. */
  clock: number
  onClock: (seconds: number) => void
  roomLocked: boolean
}) {
  return (
    <>
      <GlassMenuCheckboxItem value="shootButton" checked={settings.shootButton} onCheckedChange={(v) => onChange({ shootButton: v })}>
        击球按钮
      </GlassMenuCheckboxItem>
      <GlassMenuSeparator />
      <GlassMenuCheckboxItem value="assist" disabled={roomLocked} checked={assist} onCheckedChange={onAssist}>
        击球辅助线
      </GlassMenuCheckboxItem>
      <GlassMenuSeparator />
      <GlassMenuGroup>
        <GlassMenuLabel>倒计时</GlassMenuLabel>
        <GlassMenuRadioGroup value={String(clock)} onValueChange={(v) => onClock(Number(v))}>
          <GlassMenuRadioItem value="0" disabled={roomLocked}>
            关
          </GlassMenuRadioItem>
          {CLOCKS.map((n) => (
            <GlassMenuRadioItem key={n} value={String(n)} disabled={roomLocked}>
              {n} 秒
            </GlassMenuRadioItem>
          ))}
        </GlassMenuRadioGroup>
      </GlassMenuGroup>
    </>
  )
}

/** The pool hall's look, and its marks made at will, on the dev server's panel. */
const DEV: DevConfig = {
  tunables: [billiardsTuning],
  actions: [
    {
      label: '模拟 100 杆击球痕迹',
      title: '在台呢上生成 100 杆的击球痕迹（刷新页面后清除）',
      run: () => (window as unknown as { stage?: { simulateMarks(n: number): void } }).stage?.simulateMarks(100),
    },
  ],
}

export default function EightBall() {
  const [vs] = useState<'ai' | 'duo' | 'online'>(() => {
    const q = new URLSearchParams(location.search)
    if (q.get('room') || q.get('vs') === 'online') return 'online'
    return q.get('vs') === 'duo' ? 'duo' : 'ai'
  })
  // Online: the room, this player's seat in it, and who sits where.
  const [code, setCode] = useState<string | null>(() => new URLSearchParams(location.search).get('room')?.toUpperCase() ?? null)
  const [seat, setSeat] = useState<0 | 1>(0)
  const [ids, setIds] = useState<[string | null, string | null]>([null, null])
  /** When the shot clock runs out, on performance.now()'s clock. */
  const [deadline, setDeadline] = useState<number | null>(null)
  const [refusal, setRefusal] = useState<Refusal | null>(null)
  const link = useRef<RoomLink | null>(null)

  const [settings, change] = useSettings()

  // Who is who, and no more: the turn pill shows whose turn it is (the computer's level is chosen
  // before the game, and its colour marks the hardest).
  const names: [string, string] = (() => {
    if (vs === 'ai') return ['你', '电脑']
    if (vs === 'duo') return ['玩家 1', '玩家 2']
    const n: [string, string] = ['', '']
    const them = ids[seat === 0 ? 1 : 0]
    n[seat] = '你'
    n[seat === 0 ? 1 : 0] = them ? '对手' : ''
    return n
  })()
  const match = useRef<Match | null>(null)
  useEffect(() => {
    if (!match.current) return
    match.current.names = names
    match.current.level = settings.level
  })
  const [ui, setUi] = useState<Ui | null>(null)
  /** Online: the room's shot clock, in seconds; 0 for none. */
  const [roomClock, setRoomClock] = useState(30)
  /** Online: whether the room shows the lines after contact. */
  const [roomAssist, setRoomAssist] = useState(true)
  const dark = useDark()
  const sideways = useLandscapePhone()

  // Glass measures its control with the page's transforms in, and only again when the control's
  // size changes: one measured while it scaled or slid in (.enter, .leave in global.css) would be
  // drawn too big and off centre for good. When such a move ends, every glass measures again.
  useEffect(() => {
    const settled = (e: TransitionEvent) => {
      const el = e.target as Element
      if ((e.propertyName === 'scale' || e.propertyName === 'translate') && (el.classList.contains('enter') || el.classList.contains('leave'))) dispatchEvent(new Event('resize'))
    }
    document.addEventListener('transitionend', settled)
    return () => document.removeEventListener('transitionend', settled)
  }, [])
  useEffect(() => preloadMusic(), [])

  // The match waits for the ready button. Its press is the tap that lets audio play (on iOS a drag
  // never does); the game starts once the other side is ready too.
  const [started, setStarted] = useState(false)
  const begun = useRef(false)
  const [readyShown, setReadyShown] = useState(true)
  const stopMusic = useRef<(() => void) | null>(null)
  useEffect(() => () => stopMusic.current?.(), [])
  const begin = () => {
    if (begun.current) return
    begun.current = true
    stopMusic.current = enableMusic()
    match.current?.begin()
    setStarted(true)
    // The button drops away (.leave in global.css), then is removed.
    window.setTimeout(() => setReadyShown(false), 1000)
  }
  const readyWait = useRef<(() => void) | null>(null)
  const ready = async () => {
    unlock()
    if (vs === 'online') {
      await new Promise<void>((done) => {
        readyWait.current = done
        link.current?.send({ t: 'ready' })
      })
    } else {
      await waitForOpponent(vs)
    }
    // The check draws itself in, then the game starts.
    window.setTimeout(begin, 450)
  }

  // ── Online ────────────────────────────────────────────────────────────────

  // "?vs=online" goes back to the room this player is still in (left by a reload or a back by
  // mistake), or makes a new one; either way the address becomes the room's link.
  useEffect(() => {
    if (vs !== 'online' || code) return
    let gone = false
    roomToGoBackTo()
      .then((c) => c ?? createRoom(settings.clockOn ? settings.clock : 0, settings.assist))
      .then((c) => {
        if (gone) return
        history.replaceState(history.state, '', `?room=${c}`)
        lastRoom.set(c)
        setCode(c)
      })
      .catch(() => !gone && setRefusal('failed'))
    return () => {
      gone = true
    }
  }, [vs, code])

  const seatRef = useRef<0 | 1>(0)
  const theirsOnline = useRef<boolean | null>(null)
  const linkDown = useRef(false)
  const [down, setDown] = useState(false)
  useReconnecting(down)
  const rematchWait = useRef<(() => void) | null>(null)
  const restartClock = (left: number | null) => setDeadline(left === null ? null : performance.now() + left)
  const seen = (online: [boolean, boolean]) => {
    const on = online[seatRef.current === 0 ? 1 : 0]
    const was = theirsOnline.current
    theirsOnline.current = on
    if (was === null || was === on) return
    notify(on ? '对手已上线' : '对手已离线')
  }
  const fromRoom = (m: FromRoom) => {
    const mt = match.current
    switch (m.t) {
      case 'clock':
        setRoomClock(m.clock)
        break
      case 'assist':
        setRoomAssist(m.on)
        break
      case 'state':
        if (code) lastRoom.set(code)
        setRoomClock(m.clock)
        setRoomAssist(m.assist ?? true)
        seatRef.current = m.seat
        setSeat(m.seat)
        setIds(m.ids)
        seen(m.online)
        if (mt) {
          mt.seat = m.seat
          mt.load(m)
        }
        restartClock(m.left)
        // Back in a game under way: straight in. Ready pressed before the link was up: say it again.
        if (m.started) {
          if (readyWait.current) {
            readyWait.current()
            readyWait.current = null
          } else {
            begin()
          }
        } else if (readyWait.current && !m.ready) {
          link.current?.send({ t: 'ready' })
        }
        break
      case 'seats':
        setIds(m.ids)
        seen(m.online)
        break
      case 'start':
        mt?.load(m)
        restartClock(m.left)
        if (readyWait.current) {
          readyWait.current()
          readyWait.current = null
        } else {
          begin()
        }
        rematchWait.current?.()
        rematchWait.current = null
        break
      case 'live':
        mt?.fromRoom(m)
        break
      case 'shot':
      case 'timeout':
        mt?.fromRoom(m)
        restartClock(m.left)
        break
      case 'ended':
        lastRoom.clear()
        if (quitting.current) goTo('/billiards/')
        else setRefusal('ended')
        break
      case 'error':
        if (m.code !== 'replaced' && code === lastRoom.get()) lastRoom.clear()
        setRefusal(m.code)
        break
    }
  }
  const onRoom = useRef(fromRoom)
  onRoom.current = fromRoom

  useEffect(() => {
    if (vs !== 'online' || !code) return
    const l = new RoomLink(
      code,
      userId(),
      (m) => onRoom.current(m),
      (up) => {
        linkDown.current = !up
        setDown(!up)
      },
    )
    link.current = l
    return () => {
      l.close()
      link.current = null
    }
  }, [vs, code])

  // Quit: the room tells both players it has gone; this one leaves when it hears so (or soon anyway, off the network).
  const quitting = useRef(false)
  // (Not to the menu from wherever the player has gone since.)
  const here = useRef(true)
  useEffect(() => () => void (here.current = false), [])
  const quit = () => {
    quitting.current = true
    lastRoom.clear()
    link.current?.send({ t: 'end' })
    window.setTimeout(() => here.current && goTo('/billiards/'), 1500)
  }

  const rematch = () =>
    new Promise<void>((done) => {
      rematchWait.current = done
      link.current?.send({ t: 'rematch' })
    })

  useEffect(() => setMusic(settings.music), [settings.music])
  useEffect(() => {
    setEffects(settings.effects)
    if (match.current) match.current.soundOn = settings.effects
  }, [settings.effects])
  // The lines after contact in force: online the room's, else this player's.
  const assist = vs === 'online' ? roomAssist : settings.assist
  useEffect(() => {
    if (match.current) match.current.assist = assist
  }, [assist])
  const setAssist = (on: boolean) => {
    change({ assist: on })
    if (vs === 'online') link.current?.send({ t: 'assist', on })
  }
  // The clock in force: online the room's, else this player's.
  const clock = vs === 'online' ? roomClock : settings.clockOn ? settings.clock : 0
  useEffect(() => {
    if (vs !== 'online') match.current?.setClock(clock)
  }, [vs, clock])
  const setClock = (seconds: number) => {
    change(seconds ? { clockOn: true, clock: seconds } : { clockOn: false })
    if (vs === 'online') link.current?.send({ t: 'clock', clock: seconds })
  }
  // Online, only the room's creator sets the room's rules, and not while a game is on.
  const roomLocked = (started && ui?.winner == null) || (vs === 'online' && seat !== 0)

  const canControl = started && !!ui && ui.human && ui.phase === 'aim' && ui.winner === null

  // Off line, before the game: a seed, once confirmed, sets the table (position.ts); a played one
  // comes by its shots, played out fast. Another game starts from it again.
  const [seedText, setSeedText] = useState('')
  const [seed, setSeed] = useState<number | null>(null)
  const from = useRef<Table | undefined>(undefined)
  const applySeed = () => {
    const n = seedText === '' ? null : parseSeed(seedText)
    if (started || (seedText !== '' && n === null)) return
    const table = n === null ? undefined : position(n)
    from.current = table
    setSeed(n)
    if (table?.replay) match.current?.replay(table.replay, table)
    else match.current?.newGame(table)
  }

  // Keyboard: arrows aim, space charges and shoots.
  const charging = useRef<number | null>(null)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      const m = match.current
      if (!m) return
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault()
        m.nudge((e.key === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 0.02 : 0.003))
      } else if (e.key === ' ' && !e.repeat && m.canControl()) {
        e.preventDefault()
        unlock()
        const t0 = performance.now()
        const tick = () => {
          const p = Math.min(1, (performance.now() - t0) / 1400)
          m.setPower(p)
          charging.current = requestAnimationFrame(tick)
        }
        charging.current = requestAnimationFrame(tick)
      }
    }
    const up = (e: KeyboardEvent) => {
      if (e.key !== ' ' || charging.current === null) return
      cancelAnimationFrame(charging.current)
      charging.current = null
      match.current?.shoot()
    }
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
    }
  }, [])

  // Drawn without the graphics card: said once the toaster is up (it is not yet when the match is ready).
  const [software, setSoftware] = useState(false)
  useEffect(() => {
    if (software) notify('请开启浏览器的硬件加速', 6000)
  }, [software])

  const onReady = useCallback((m: Match) => {
    match.current = m
    m.soundOn = settings.effects
    m.assist = assist
    m.tilt = tilt
    m.level = settings.level
    if (vs !== 'online') m.setClock(settings.clockOn ? settings.clock : 0)
    setSoftware(m.renderer.software)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // A note passes: it leaves after 2 s and lets touches through to the table.
  const onNote = useCallback((n: Note) => notify(<NoteText note={n} />), [])

  // The status lands just under the target row, clear of the turn indicator (see GameBase).
  const row = useRef<HTMLDivElement>(null)

  const winText =
    ui?.winner == null ? '' : (
      <>
        {names[ui.winner]}<span className="text-green-600 dark:text-green-400">赢了</span>
      </>
    )
  const over = started && ui?.winner != null

  // A game won at this screen: confetti and the crowd's cheer. Won by the other player online: the
  // crowd boos. Won by the computer: nothing. (Not when a finished game is merely loaded.)
  const [confetti, setConfetti] = useState(0)
  const lastUi = useRef<Ui | null>(null)
  const onUi = (u: Ui) => {
    const was = lastUi.current
    lastUi.current = u
    setUi(u)
    if (!was || was.winner !== null || was.phase !== 'moving' || u.winner === null) return
    const mine = vs === 'duo' || u.winner === (vs === 'ai' ? 0 : seatRef.current)
    if (!mine) {
      if (vs === 'online') sound.boo()
      return
    }
    setConfetti((n) => n + 1)
    sound.cheer()
  }
  // The replay's progress, kept while its pill goes away.
  const lastReplay = useRef({ shot: 1, of: 1 })
  if (ui?.replay) lastReplay.current = ui.replay
  const replay = lastReplay.current

  const again = vs === 'online' ? rematch : async () => {
    unlock()
    window.setTimeout(() => match.current?.newGame(from.current), 450)
  }

  // Before a game against the computer, its level, where whose turn it is shows once the game is on (held sideways,
  // in the controls' column over the ready button instead).
  const levelEl = vs === 'ai' && readyShown && !sideways && (
    <div inert={started} className={`leave justify-self-center ${started ? 'leave-out' : ''}`}>
      <LevelSelect level={settings.level} onLevel={(level) => change({ level })} />
    </div>
  )
  /** Whose turn it is, and before the game the computer's level, in one place. */
  const top = (turn: React.ReactNode) => (
    <div className="grid items-center [&>*]:col-start-1 [&>*]:row-start-1">
      {turn}
      {levelEl}
    </div>
  )
  const turnEl = (upright: boolean) => (
    <div className={`enter ${started ? 'enter-in' : ''}`} style={{ '--enter-delay': '300ms' } as React.CSSProperties}>
            <Turn
              names={names}
              marks={[null, vs === 'ai' ? <LevelFace level={settings.level} /> : null]}
              tones={['', vs === 'ai' ? (LEVEL_TONE[settings.level] ?? '') : '']}
              groups={ui?.groups ?? [null, null]}
              turn={ui ? (ui.winner ?? ui.turn) : null}
              deadline={started && ui?.phase === 'aim' && ui.winner === null ? (vs === 'online' ? deadline : ui.deadline) : null}
              total={clock}
              thinking={started && !!ui?.thinking && ui.winner === null}
              upright={upright}
            />
          </div>
  )
  const seedEl = vs !== 'online' && <SeedPicker text={seedText} seed={seed} onText={setSeedText} onApply={applySeed} onCover={(o) => match.current?.setCovered(o)} />
  const spinEl = <SpinPad spin={ui?.spin ?? { x: 0, y: 0 }} enabled={canControl} onSpin={(s) => match.current?.setSpin(s)} onCover={(o) => match.current?.setCovered(o)} />
  const powerEl = (upright: boolean) => (
    <Power power={ui?.power ?? 0} enabled={canControl} dark={dark} button={settings.shootButton} upright={upright} onPower={(p) => match.current?.setPower(p)} onShoot={() => match.current?.shoot()} />
  )
  const enter = (delay: string, el: React.ReactNode) => (
    <div className={`enter ${started ? 'enter-in' : ''}`} style={{ '--enter-delay': delay } as React.CSSProperties}>
      {el}
    </div>
  )
  // The controls, in both their forms (GameBase): in one place, the ready button first; once both sides are ready, it
  // leaves and the spin and the power come in (.enter, .leave in global.css); once the game is over, they step aside
  // for another game. Each form keeps them all in one cell, so the place keeps its size throughout.
  const shootEl = (upright: boolean) => settings.shootButton && <Shoot power={ui?.power ?? 0} enabled={canControl} upright={upright} onShoot={() => match.current?.shoot()} />
  /** One place's things in one cell: before the game, during it, and once it is over, each coming in as the last leaves (.enter, .leave in global.css), so the place keeps its size. */
  const cell = (before: React.ReactNode, during: React.ReactNode, after: React.ReactNode, column: boolean) => (
    <div className="grid place-items-center [&>*]:col-start-1 [&>*]:row-start-1">
      {during && (
        <div inert={!started || over} className={`leave ${over ? 'leave-out' : ''}`}>
          {during}
        </div>
      )}
      {readyShown && before && (
        <div inert={started} className={`leave flex items-center gap-2 ${column ? 'flex-col' : ''} ${started ? 'leave-out' : ''}`}>
          {before}
        </div>
      )}
      {after}
    </div>
  )
  // The controls, in GameBase's places at the foot (held sideways, the column at the right): at its left the seed
  // (and skipping the replay of the last game), then the spin; in its middle the ready button, then the power, then
  // another game; at its right the strike button, for a player who asked for one.
  const skip = (round: boolean) => (
    <Pop show={!started && !!ui?.replay}>
      {round ? (
        <GlassButton size="lg" material="clear" className="w-12 !px-0" icon={<HugeiconsIcon icon={NextIcon} />} aria-label="跳过" onClick={() => match.current?.skipReplay()} />
      ) : (
        <GlassButton size="lg" material="clear" onClick={() => match.current?.skipReplay()}>
          跳过
        </GlassButton>
      )}
    </Pop>
  )
  const bottomLeft = {
    upright: cell(<>{skip(false)}{seedEl}</>, enter('380ms', spinEl), null, false),
    sideways: cell(<>{skip(true)}{seedEl}</>, enter('380ms', spinEl), null, true),
  }
  const bottom = {
    upright: cell(
      // No `sweep`: the page stays still, as it does for the notes.
      <GlassActionButton size="lg" material="tinted" className={ACTION} pendingLabel="等待对手" successLabel="开始" onAction={ready}>
        准备
      </GlassActionButton>,
      enter('460ms', powerEl(false)),
      <Pop show={over} delay="700ms">
        <GlassActionButton size="lg" material="tinted" className={ACTION} pendingLabel="等待对手" onAction={again}>
          再来一局
        </GlassActionButton>
      </Pop>,
      false,
    ),
    sideways: cell(
      <RoundAction label="准备" icon={PlayIcon} onAction={ready} />,
      enter('460ms', powerEl(true)),
      <Pop show={over} delay="700ms">
        <RoundAction label="再来一局" icon={Refresh01Icon} onAction={again} />
      </Pop>,
      true,
    ),
  }
  const bottomRight = settings.shootButton ? { upright: cell(null, enter('540ms', shootEl(false)), null, false), sideways: cell(null, enter('540ms', shootEl(true)), null, true) } : undefined

  return (
    <GameBase
      dev={DEV}
      statusBelow={sideways ? undefined : row}
      // Online, before the game: the room's code and its link, to send to the other player.
      room={vs === 'online' && code && !started ? { code, link: `${location.origin}/billiards/eight-ball/?room=${code}` } : null}
      music
      menu={<GameItems settings={settings} onChange={change} clock={clock} assist={assist} onAssist={setAssist} onClock={setClock} roomLocked={roomLocked} />}
      // In the bar's middle, whose turn (before a game against the computer, its level); held sideways, the bar's column
      // takes only the level, as a round button, and whose turn is at the top of the game's column beside it.
      top={{
        upright: top(<div className="justify-self-center">{turnEl(false)}</div>),
        sideways:
          vs === 'ai' && readyShown ? (
            <div inert={started} className={`leave ${started ? 'leave-out' : ''}`}>
              <LevelMenu level={settings.level} onLevel={(level) => change({ level })} onCover={(o) => match.current?.setCovered(o)} />
            </div>
          ) : null,
      }}
      bottomLeft={bottomLeft}
      bottom={bottom}
      bottomRight={bottomRight}
      // Online, the room is held for this player while they are gone; a game here, against the computer or two at one
      // screen, is not kept: quitting it is all there is.
      inGame={vs === 'online' ? { quit, away: true } : started && !over ? { quit: () => goTo('/billiards/'), away: false } : null}
      onCover={(o) => match.current?.setCovered(o)}
    >
      {/* A phone held sideways (landscape-phone, components/layout.ts): the table the screen's height, between the
          top bar's column (Bar.tsx) and the game's at the left (whose turn, the target balls, the choices before the
          game) and the controls' at the right (the spin, the power, the buttons). */}
      <div className="flex h-dvh flex-col overflow-hidden landscape-phone:relative landscape-phone:block">
        {/* Room for the top bar (Bar.tsx); in it, the two players in the middle (the rest is GameBase's). */}
        <div aria-hidden className="h-(--bar) shrink-0" />
        {/* Held sideways, whose turn: at the top of the game's column left of the table (right of the bar's, var(--side)). */}
        {sideways && <div className="absolute top-[max(8px,env(safe-area-inset-top))] left-[calc(var(--side)+8px)] z-10 flex w-24 justify-center">{turnEl(true)}</div>}

        {/* The status (turn and target balls) and the controls below come in together when the game starts. */}
        <div
          ref={row}
          className="mt-3 grid h-12 items-center justify-items-center px-3 [&>*]:col-start-1 [&>*]:row-start-1 landscape-phone:absolute landscape-phone:top-[calc(max(8px,env(safe-area-inset-top))+104px)] landscape-phone:left-[calc(var(--side)+8px)] landscape-phone:z-10 landscape-phone:mt-0 landscape-phone:h-auto landscape-phone:w-auto landscape-phone:min-w-24 landscape-phone:items-start landscape-phone:justify-items-center landscape-phone:px-0"
        >
          <div className={`enter ${started ? 'enter-in' : ''}`} style={{ '--enter-delay': '340ms' } as React.CSSProperties}>
            {ui && ui.winner === null && <Targets balls={ui.targets} upright={sideways} />}
          </div>
          <Pop show={over} delay="250ms">
            <GlassCard className="flex h-10 items-center rounded-full px-5 text-[15px] font-semibold">{winText}</GlassCard>
          </Pop>
        </div>

        <main className="relative min-h-0 flex-1 px-[max(2vw,8px)] pt-1 landscape-phone:absolute landscape-phone:top-(--bar) landscape-phone:bottom-0 landscape-phone:left-[calc(var(--side)+112px)] landscape-phone:right-[calc(var(--end)+8px)] landscape-phone:p-0">
          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center [&_button]:pointer-events-auto">
            <Pop show={!started && !!ui?.replay}>
              <div className="flex items-center gap-2">
                <GlassCard className="flex h-10 items-center rounded-full px-4">
                  <span className="text-[15px] font-semibold tabular-nums">
                    {replay.shot} / {replay.of}
                  </span>
                </GlassCard>
              </div>
            </Pop>
          </div>
          <TableCanvas
            mode={vs}
            names={names}
            held
            onReady={onReady}
            onUi={onUi}
            onNote={onNote}
            onLive={(l) => link.current?.send({ t: 'live', ...l })}
            onStroke={(st) => link.current?.send({ t: 'shot', ...st })}
            label="中式八球"
          />
        </main>

        {/* Room for the controls at the foot (GameBase). */}
        <div aria-hidden className="h-(--foot) shrink-0 landscape-phone:hidden" />

        <Confetti shots={confetti} />

        <GlassDialog alert open={refusal !== null}>
          <GlassDialogContent>
            <GlassDialogTitle>{refusal ? REFUSAL[refusal] : ''}</GlassDialogTitle>
            <GlassDialogFooter>
              <GlassDialogClose onClick={() => goTo('/billiards/')}>返回</GlassDialogClose>
            </GlassDialogFooter>
          </GlassDialogContent>
        </GlassDialog>
      </div>
    </GameBase>
  )
}
