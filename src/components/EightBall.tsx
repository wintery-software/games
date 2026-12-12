import { useCallback, useEffect, useRef, useState } from 'react'

import { GlassButton, GlassCard, GlassLens } from '@/components/liquid-glass'
import { RangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import { GlassActionButton } from '@/components/liquid-glass/glass-action-button'
import { GlassPopover, GlassPopoverContent, GlassPopoverTrigger } from '@/components/liquid-glass/glass-popover'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { GlassMenu, GlassMenuCheckboxItem, GlassMenuContent, GlassMenuGroup, GlassMenuLabel, GlassMenuRadioGroup, GlassMenuRadioItem, GlassMenuSeparator, GlassMenuTrigger } from '@/components/liquid-glass/glass-menu'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { GlassDropdownMenu, GlassDropdownMenuContent, GlassDropdownMenuItem, GlassDropdownMenuTrigger } from '@/components/liquid-glass/glass-dropdown-menu'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassToast, GlassToaster, GlassToastTitle, toast } from '@/components/liquid-glass/glass-toast'
import Confetti from '@/components/Confetti'
import TableCanvas from '@/components/TableCanvas'
import { BackButton, BackIcon, BallIcon } from '@/components/ui'
import { LEVEL_NAME, LEVELS, type Level } from '@/game/ai'
import type { Match, Note, Ui } from '@/game/match'
import type { FromRoom, Table } from '@/game/net'
import { parseSeed, position } from '@/game/position'
import { createRoom, lastRoom, RoomLink, roomToGoBackTo, userId } from '@/game/room'
import type { Group } from '@/game/rules'
import { askTilt, startTilt, tilt } from '@/game/tilt'
import { CLOCKS, loadSettings, saveSettings, type Settings } from '@/game/settings'
import { armAudio, enableMusic, preloadMusic, setEffects, setMusic, sound, unlock } from '@/game/sound'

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
function Turn({ names, marks, tones, groups, turn, deadline, total, thinking }: { names: [string, string]; marks: [React.ReactNode, React.ReactNode]; tones: [string, string]; groups: [Group | null, Group | null]; turn: 0 | 1 | null; deadline: number | null; total: number; thinking: boolean }) {
  return (
    <div role="radiogroup" aria-label="轮次" data-glass-host="" className="pointer-events-none relative isolate inline-flex items-center gap-1 rounded-full bg-black/[0.05] p-1 dark:bg-white/[0.08]">
      <GlassLens value={turn} />
      {names.map((name, i) => (
        <span key={i} role="radio" aria-checked={turn === i} aria-busy={turn === i && thinking} className="relative flex h-10 items-center gap-2 rounded-full px-4 sm:px-5">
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

/** The balls the shooter may play, in number order. */
function Targets({ balls }: { balls: number[] }) {
  return (
    <GlassCard className="flex h-10 items-center gap-1 rounded-full px-3 sm:gap-1.5" aria-label="可打的球" role="list">
      {balls.map((n) => (
        <span key={n} role="listitem" aria-label={String(n)} className="ball-in">
          <BallIcon n={n} number size={22} className="max-sm:size-[19px]" />
        </span>
      ))}
    </GlassCard>
  )
}

/**
 * The power slider. Letting go of it strikes, unless the player asked for a strike button (a stray
 * touch then only sets the power): the button strikes, once there is power to strike with.
 */
function Power({ power, enabled, dark, button, onPower, onShoot }: { power: number; enabled: boolean; dark: boolean; button: boolean; onPower: (p: number) => void; onShoot: () => void }) {
  return (
    <div className={`flex items-center gap-4 transition-opacity duration-300 ${enabled ? '' : 'pointer-events-none opacity-50'}`}>
      <div
        // The label is for screen readers only: the cue drawing back on the table says what this is.
        className={`relative ${button ? 'w-[min(42vw,360px)]' : 'w-[min(56vw,420px)]'} [&>div>div:first-child]:sr-only`}
        onPointerDown={() => unlock()}
        onPointerUp={button ? undefined : onShoot}
      >
        <RangeSlider label="力度" showValue={false} size="sm" color={dark ? '#38bdf8' : '#0369a1'} theme={dark ? 'dark' : 'light'} value={Math.round(power * 100)} onChange={(v) => onPower(v / 100)} />
        {/* Marks at 25, 50 and 75 under the track (the value runs the track's full width). */}
        {[25, 50, 75].map((n) => (
          <span key={n} aria-hidden className="pointer-events-none absolute bottom-0 h-1 w-px -translate-x-1/2 rounded-full bg-slate-400/70 dark:bg-slate-500" style={{ left: `${n}%` }} />
        ))}
      </div>
      {button && (
        <GlassButton
          size="lg"
          material="tinted"
          className="bg-sky-700 text-white dark:bg-sky-400 dark:text-sky-950"
          disabled={power < 0.02}
          onClick={() => {
            unlock()
            onShoot()
          }}
        >
          击球
        </GlassButton>
      )}
    </div>
  )
}

/** Touch screens: a finger is too big for the small ball, so a tap opens a large one. */
function useCoarse() {
  const [coarse, setCoarse] = useState(() => matchMedia('(pointer: coarse)').matches)
  useEffect(() => {
    const q = matchMedia('(pointer: coarse)')
    const on = () => setCoarse(q.matches)
    q.addEventListener('change', on)
    return () => q.removeEventListener('change', on)
  }, [])
  return coarse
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
          {note.who} ·
          <BallIcon n={note.group === 'solid' ? 3 : 11} size={16} />
          {note.group === 'solid' ? '全色' : '花色'}
        </span>
      )
    case 'rerack':
      return (
        <span>
          <span className={red}>开球无效</span> · 换人开球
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

function ShareIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 3v12" />
      <path d="M7.5 7.5L12 3l4.5 4.5" />
      <path d="M5 12v6a2 2 0 002 2h10a2 2 0 002-2v-6" />
    </svg>
  )
}

/** The share sheet where there is one; else the link goes on the clipboard. */
async function share(url: string) {
  if (navigator.share) {
    try {
      await navigator.share({ url })
      return
    } catch (e) {
      if ((e as Error).name === 'AbortError') return
    }
  }
  try {
    await navigator.clipboard.writeText(url)
  } catch {
    // No clipboard API off https (a LAN address in development): the old way.
    const t = document.createElement('textarea')
    t.value = url
    t.style.position = 'fixed'
    t.style.opacity = '0'
    document.body.append(t)
    t.select()
    document.execCommand('copy')
    t.remove()
  }
  toast('已复制链接', { duration: 2000 })
}

function RoomCode({ code }: { code: string }) {
  return (
    <GlassButton size="lg" material="clear" icon={<ShareIcon />} aria-label={`分享房间 ${code}`} onClick={() => share(`${location.origin}/billiards/eight-ball/?room=${code}`)}>
      <span className="font-normal text-slate-500 dark:text-slate-400">房间</span>
      <span className="font-mono text-[17px] tracking-[0.12em]">{code}</span>
    </GlassButton>
  )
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

/**
 * Online, the back button asks first: step away (the game waits, and opening the online game
 * again goes back to it), or quit, which ends the room for both players.
 */
function LeaveMenu({ onQuit, onCover }: { onQuit: () => void; onCover: (open: boolean) => void }) {
  return (
    <GlassDropdownMenu over="edge" tempo="quick" onOpenChange={onCover}>
      <GlassDropdownMenuTrigger className="h-12 w-12 px-0" aria-label="返回">
        <BackIcon />
      </GlassDropdownMenuTrigger>
      {/* The harmless one first: it opens where the button was, under a second tap. */}
      <GlassDropdownMenuContent side="bottom" align="start">
        <GlassDropdownMenuItem onSelect={() => (location.href = '/billiards/')}>暂时离开</GlassDropdownMenuItem>
        <GlassDropdownMenuItem destructive onSelect={onQuit}>
          退出游戏
        </GlassDropdownMenuItem>
      </GlassDropdownMenuContent>
    </GlassDropdownMenu>
  )
}

/** A level's own colour, where it has one: the unbeatable computer's name is a deep red. */
const LEVEL_TONE: Partial<Record<Level, string>> = { unbeatable: 'text-red-700 dark:text-red-600' }

/** The computer's face at each level, from a smile to a devil, drawn as the site's other icons are. */
function LevelFace({ level }: { level: Level }) {
  const eyes = (y: number) => (
    <>
      <circle cx="9" cy={y} r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy={y} r="1" fill="currentColor" stroke="none" />
    </>
  )
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4 shrink-0" aria-hidden>
      {level === 'easy' && (
        <>
          <circle cx="12" cy="12" r="9" />
          {eyes(10)}
          <path d="M8.5 14a4 4 0 0 0 7 0" />
        </>
      )}
      {level === 'normal' && (
        <>
          <circle cx="12" cy="12" r="9" />
          {eyes(10)}
          <path d="M9 15h6" />
        </>
      )}
      {level === 'insane' && (
        <>
          <circle cx="12" cy="12" r="9" />
          <path d="m7.5 9 3 1.5M16.5 9l-3 1.5M8.5 16.5a4 4 0 0 1 7 0" />
        </>
      )}
      {level === 'unbeatable' && (
        <>
          <path d="M6.6 7.4C4.6 6.6 3.6 4.6 4 2.5c1 1.4 2.6 2.2 4.4 2.3M17.4 7.4c2-.8 3-2.8 2.6-4.9-1 1.4-2.6 2.2-4.4 2.3" />
          <circle cx="12" cy="13" r="8" />
          <path d="m8.5 10.5 2.5 1.3M15.5 10.5 13 11.8M8.5 15.5q3.5 3 7 0" />
        </>
      )}
    </svg>
  )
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
      tempo="quick"
      className={`!w-52 gap-0 [&>:first-child]:sr-only [&>button]:gap-2 ${level === 'unbeatable' ? '[&>button]:!text-red-700 dark:[&>button]:!text-red-600' : ''}`}
      options={LEVELS.map((l) => ({ value: l, label: levelLabel(l, `电脑 (${LEVEL_NAME[l]})`) }))}
      value={level}
      onValueChange={(v) => v && onLevel(v as Level)}
    />
  )
}

function HashIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden>
      <path d="M4 9h16M4 15h16M10 3L8 21M16 3l-2 18" />
    </svg>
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
        <HashIcon />
        {seed}
      </GlassPopoverTrigger>
      <GlassPopoverContent over="edge" side="bottom" align="end">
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

function GearIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12.22 2h-.44a2 2 0 00-2 2v.18a2 2 0 01-1 1.73l-.43.25a2 2 0 01-2 0l-.15-.08a2 2 0 00-2.73.73l-.22.38a2 2 0 00.73 2.73l.15.1a2 2 0 011 1.72v.51a2 2 0 01-1 1.74l-.15.09a2 2 0 00-.73 2.73l.22.38a2 2 0 002.73.73l.15-.08a2 2 0 012 0l.43.25a2 2 0 011 1.73V20a2 2 0 002 2h.44a2 2 0 002-2v-.18a2 2 0 011-1.73l.43-.25a2 2 0 012 0l.15.08a2 2 0 002.73-.73l.22-.39a2 2 0 00-.73-2.73l-.15-.08a2 2 0 01-1-1.74v-.5a2 2 0 011-1.74l.15-.09a2 2 0 00.73-2.73l-.22-.38a2 2 0 00-2.73-.73l-.15.08a2 2 0 01-2 0l-.43-.25a2 2 0 01-1-1.73V4a2 2 0 00-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  )
}

/**
 * The game's settings, in a menu from the header: this player's, then the game's (the lines after
 * contact, the shot clock; the computer's level is chosen above the table, before the game). The
 * game's hold still while a game is played, in every mode; online they are the room's, which only
 * its creator can change.
 */
function SettingsMenu({
  settings,
  onChange,
  assist,
  onAssist,
  clock,
  onClock,
  roomLocked,
  onCover,
}: {
  onCover: (open: boolean) => void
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
  const coarse = useCoarse()
  return (
    <GlassMenu onOpenChange={(open) => onCover(open)}>
      <GlassMenuTrigger aria-label="设置" className="w-12 px-0">
        <GearIcon />
      </GlassMenuTrigger>
      <GlassMenuContent align="end">
        <GlassMenuCheckboxItem value="music" checked={settings.music} onCheckedChange={(v) => onChange({ music: v })}>
          音乐
        </GlassMenuCheckboxItem>
        <GlassMenuCheckboxItem value="effects" checked={settings.effects} onCheckedChange={(v) => onChange({ effects: v })}>
          音效
        </GlassMenuCheckboxItem>
        <GlassMenuCheckboxItem value="shootButton" checked={settings.shootButton} onCheckedChange={(v) => onChange({ shootButton: v })}>
          击球按钮
        </GlassMenuCheckboxItem>
        {coarse && (
          <GlassMenuCheckboxItem value="tilt" checked={settings.tilt} onCheckedChange={(v) => onChange({ tilt: v })}>
            重力感应
          </GlassMenuCheckboxItem>
        )}
        <GlassMenuSeparator />
        <GlassMenuCheckboxItem value="assist" disabled={roomLocked} checked={assist} onCheckedChange={onAssist}>
          碰撞后走向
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
      </GlassMenuContent>
    </GlassMenu>
  )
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

  const [settings, setSettings] = useState(loadSettings)
  const change = (p: Partial<Settings>) =>
    setSettings((s) => {
      const next = { ...s, ...p }
      saveSettings(next)
      return next
    })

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

  useEffect(() => armAudio(), [])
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
        history.replaceState(null, '', `?room=${c}`)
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
  const rematchWait = useRef<(() => void) | null>(null)
  const restartClock = (left: number | null) => setDeadline(left === null ? null : performance.now() + left)
  const seen = (online: [boolean, boolean]) => {
    const on = online[seatRef.current === 0 ? 1 : 0]
    const was = theirsOnline.current
    theirsOnline.current = on
    if (was === null || was === on) return
    toast(on ? '对手上线' : '对手离线', { duration: 2000 })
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
        if (quitting.current) location.href = '/billiards/'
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
        if (!up && !linkDown.current) toast('连接中断', { duration: 2000 })
        linkDown.current = !up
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
  const quit = () => {
    quitting.current = true
    lastRoom.clear()
    link.current?.send({ t: 'end' })
    window.setTimeout(() => (location.href = '/billiards/'), 1500)
  }

  const rematch = () =>
    new Promise<void>((done) => {
      rematchWait.current = done
      link.current?.send({ t: 'rematch' })
    })

  useEffect(() => setMusic(settings.music), [settings.music])
  // The 3D camera leans with the phone. iOS asks first, and only from a tap: the first one after this.
  useEffect(() => {
    if (!settings.tilt || !matchMedia('(pointer: coarse)').matches) return
    let end = () => {}
    let gone = false
    const go = () =>
      void askTilt().then((ok) => {
        if (ok && !gone) end = startTilt()
      })
    const asks = typeof (globalThis.DeviceMotionEvent as { requestPermission?: unknown } | undefined)?.requestPermission === 'function'
    if (asks) addEventListener('touchend', go, { once: true })
    else go()
    return () => {
      gone = true
      removeEventListener('touchend', go)
      end()
    }
  }, [settings.tilt])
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

  const onReady = useCallback((m: Match) => {
    match.current = m
    m.soundOn = settings.effects
    m.assist = assist
    m.tilt = tilt
    m.level = settings.level
    if (vs !== 'online') m.setClock(settings.clockOn ? settings.clock : 0)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // A note passes: it leaves after 2 s and lets touches through to the table.
  const onNote = useCallback((n: Note) => toast(<NoteText note={n} />, { duration: 2000 }), [])

  // Notes land just under the target row, clear of the turn indicator.
  const row = useRef<HTMLDivElement>(null)
  const [toastAt, setToastAt] = useState(16)
  useEffect(() => {
    const el = row.current
    if (!el) return
    const fit = () => setToastAt(Math.round(el.getBoundingClientRect().bottom + 12))
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(document.documentElement)
    return () => ro.disconnect()
  }, [])

  const winText =
    ui?.winner == null ? '' : (
      <>
        {names[ui.winner]}<span className="text-green-600 dark:text-green-400">赢了</span>
      </>
    )
  const over = started && ui?.winner != null

  // A game won at this screen: confetti and the crowd's cheer. Won by the computer or the other
  // player online: the crowd boos. (Not when a finished game is merely loaded.)
  const [confetti, setConfetti] = useState(0)
  const lastUi = useRef<Ui | null>(null)
  const onUi = (u: Ui) => {
    const was = lastUi.current
    lastUi.current = u
    setUi(u)
    if (!was || was.winner !== null || was.phase !== 'moving' || u.winner === null) return
    const mine = vs === 'duo' || u.winner === (vs === 'ai' ? 0 : seatRef.current)
    if (!mine) {
      sound.boo()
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

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <GlassToaster side="top" align="center" offset={toastAt} maxVisible={1} labels={{ less: '收起', clear: '清除' }} gather={false} className="pointer-events-none">
        {() => (
          <GlassToast className="pointer-events-none [&>button[aria-label=Close]]:hidden">
            <GlassToastTitle />
          </GlassToast>
        )}
      </GlassToaster>

      <header className="flex items-center gap-3 px-[max(3vw,12px)] pt-[max(14px,env(safe-area-inset-top))]">
        {vs === 'online' ? <LeaveMenu onQuit={quit} onCover={(o) => match.current?.setCovered(o)} /> : <BackButton href="/billiards/" label="返回" size="lg" />}
        <div className="flex min-w-0 flex-1 justify-center">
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
            />
          </div>
        </div>
        <SettingsMenu onCover={(o) => match.current?.setCovered(o)} settings={settings} onChange={change} clock={clock} assist={assist} onAssist={setAssist} onClock={setClock} roomLocked={roomLocked} />
      </header>

      {/* The status (turn and target balls) and the controls below come in together when the game starts. */}
      <div ref={row} className="mt-3 grid h-12 items-center justify-items-center px-3 [&>*]:col-start-1 [&>*]:row-start-1">
        <div className={`enter ${started ? 'enter-in' : ''}`} style={{ '--enter-delay': '340ms' } as React.CSSProperties}>
          {ui && ui.winner === null && <Targets balls={ui.targets} />}
        </div>
        <Pop show={over} delay="250ms">
          <GlassCard className="flex h-10 items-center rounded-full px-5 text-[15px] font-semibold">{winText}</GlassCard>
        </Pop>
        {vs !== 'online' && readyShown && (
          <div inert={started} className={`leave flex items-center gap-2 ${started ? 'leave-out' : ''}`}>
            {vs === 'ai' && <LevelSelect level={settings.level} onLevel={(level) => change({ level })} />}
            <SeedPicker text={seedText} seed={seed} onText={setSeedText} onApply={applySeed} onCover={(o) => match.current?.setCovered(o)} />
          </div>
        )}
        {/* Online, before the game: the room's code and its link, to send to the other player. */}
        {vs === 'online' && code && readyShown && (
          <div inert={started} className={`leave ${started ? 'leave-out' : ''}`}>
            <RoomCode code={code} />
          </div>
        )}
      </div>

      <main className="relative min-h-0 flex-1 px-[max(2vw,8px)] pt-1">
        <div className="pointer-events-none absolute inset-x-0 bottom-4 z-10 flex justify-center [&_button]:pointer-events-auto">
          <Pop show={!started && !!ui?.replay}>
            <div className="flex items-center gap-2">
              <GlassCard className="flex h-10 items-center rounded-full px-4">
                <span className="text-[15px] font-semibold tabular-nums">
                  {replay.shot} / {replay.of}
                </span>
              </GlassCard>
              <GlassButton size="md" material="clear" onClick={() => match.current?.skipReplay()}>
                跳过
              </GlassButton>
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

      {/* One place at the bottom: the ready button first; once both sides are ready, it leaves and the controls come in (.enter, .leave in global.css). */}
      <div className="grid px-3 pt-1 pb-2 [&>*]:col-start-1 [&>*]:row-start-1">
        <div inert={!started || over} className={`leave flex items-center justify-center gap-5 ${over ? 'leave-out' : ''}`}>
          <div className={`enter ${started ? 'enter-in' : ''}`} style={{ '--enter-delay': '380ms' } as React.CSSProperties}>
            <SpinPad spin={ui?.spin ?? { x: 0, y: 0 }} enabled={canControl} onSpin={(s) => match.current?.setSpin(s)} onCover={(o) => match.current?.setCovered(o)} />
          </div>
          <div className={`enter ${started ? 'enter-in' : ''}`} style={{ '--enter-delay': '460ms' } as React.CSSProperties}>
            <Power power={ui?.power ?? 0} enabled={canControl} dark={dark} button={settings.shootButton} onPower={(p) => match.current?.setPower(p)} onShoot={() => match.current?.shoot()} />
          </div>
        </div>
        {readyShown && (
          <div inert={started} className={`leave self-center justify-self-center ${started ? 'leave-out' : ''}`}>
            {/* No `sweep`: the page stays still, as it does for the notes. */}
            <GlassActionButton size="lg" material="tinted" className={ACTION} pendingLabel="等待对手" successLabel="开始" onAction={ready}>
              准备
            </GlassActionButton>
          </div>
        )}
        {/* The game is over: the controls step aside for another game. */}
        <div className="self-center justify-self-center">
          <Pop show={over} delay="700ms">
            <GlassActionButton size="lg" material="tinted" className={ACTION} pendingLabel="等待对手" onAction={again}>
              再来一局
            </GlassActionButton>
          </Pop>
        </div>
      </div>

      <Confetti shots={confetti} />

      <footer className="px-[max(3vw,12px)] pb-[max(12px,env(safe-area-inset-bottom))] text-[13px] text-slate-500 dark:text-slate-400">
        <a href="https://wintery.io" className="underline-offset-[3px] hover:text-slate-900 hover:underline dark:hover:text-slate-100">
          wintery.io
        </a>
      </footer>

      <GlassDialog alert open={refusal !== null}>
        <GlassDialogContent>
          <GlassDialogTitle>{refusal ? REFUSAL[refusal] : ''}</GlassDialogTitle>
          <GlassDialogFooter>
            <GlassDialogClose onClick={() => (location.href = '/billiards/')}>返回</GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </div>
  )
}
