import {
  ArrowDown02Icon,
  ArrowLeft02Icon,
  ArrowRight02Icon,
  ArrowUp02Icon,
  BlackHole01Icon,
  Door01Icon,
  DoorClosedIcon,
  PickaxeIcon,
  PrayerRugIcon,
  Pulse01Icon,
  PulseIcon,
  SmileIcon,
  SplitIcon,
  ToggleOffIcon,
  Tornado01Icon,
  TrampolineIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { useEffect, useRef, useState } from 'react'

import { type Cell, type Draft, MAX_HEIGHT, SIZE, type TileChar, paintCells } from '@/puzzles/anycube/workshop/draft'

// The workshop's board seen from above, a square a cell: a column's height and what is on its top, the start and the
// exit. A tap picks a cell. A press held on a column lifts it, to be dragged to another cell (the two swap); a stroke
// begun at once on the picked cell shows its column over every cell it crosses, put there only when let go on the grid.

/** What is on a top: its name and its icon (none for a plain top). */
export const TILES: { char: TileChar; name: string; icon?: IconSvgElement }[] = [
  { char: '.', name: '无' },
  { char: '>', name: '传送带', icon: ArrowRight02Icon },
  { char: 'v', name: '传送带', icon: ArrowDown02Icon },
  { char: '<', name: '传送带', icon: ArrowLeft02Icon },
  { char: '^', name: '传送带', icon: ArrowUp02Icon },
  { char: 'o', name: '地毯', icon: PrayerRugIcon },
  { char: 'j', name: '弹簧', icon: TrampolineIcon },
  { char: 'a', name: '传送门 A', icon: Tornado01Icon },
  { char: 'b', name: '传送门 B', icon: Tornado01Icon },
  { char: 's', name: '开关', icon: ToggleOffIcon },
  { char: 'g', name: '闸门（降下）', icon: DoorClosedIcon },
  { char: 'G', name: '闸门（升起）', icon: Door01Icon },
  { char: 'c', name: '裂缝柱', icon: SplitIcon },
  { char: 'q', name: '地震柱（降下）', icon: PulseIcon },
  { char: 'Q', name: '地震柱（升起）', icon: Pulse01Icon },
  { char: 'x', name: '碎石柱', icon: PickaxeIcon },
]

export const tileOf = (c: TileChar) => TILES.find((t) => t.char === c) ?? TILES[0]

/** The tops as the editor's menu lists them: one alone, or a few of a kind under one name (each with its own, there). */
export const TILE_GROUPS: (TileChar | { name: string; chars: TileChar[]; names?: string[] })[] = [
  '.',
  { name: '传送带', chars: ['>', 'v', '<', '^'], names: ['向右', '向下', '向左', '向上'] },
  'o',
  'j',
  { name: '传送门', chars: ['a', 'b'], names: ['A', 'B'] },
  's',
  { name: '闸门', chars: ['g', 'G'], names: ['降下', '升起'] },
  { name: '岩柱', chars: ['c', 'q', 'Q', 'x'] },
]

/** The gap between cells (px). */
const GAP_PX = 4

/** A column's colour by its height: the slate scale, from its darkest low to its lightest high. */
function shade(h: number) {
  const k = h / MAX_HEIGHT
  const l = 38 + k * 52
  return `oklch(${l}% 0.03 257)`
}

/** How long a press holds before the column lifts, to be moved (ms). */
const LIFT_MS = 300
/** How far a press may stray and still be a tap or a press (px). */
const SLOP_PX = 8
/** The ease of the grid's motions: quick, then out, never to a stop at once. */
const EASE = 'cubic-bezier(0.22, 1, 0.36, 1)'

type Gesture =
  | { kind: 'press'; id: number; from: number; x: number; y: number; wasPicked: boolean; timer: number }
  | { kind: 'move'; id: number; from: number; to: number; x: number; y: number }
  | { kind: 'paint'; id: number; from: number; on: number[]; inside: boolean }
  | { kind: 'none'; id: number }

export default function AnycubeWorkshopGrid({
  draft,
  picked,
  cellPx,
  onPick,
  onTap,
  onPaint,
  onMove,
}: {
  draft: Draft
  picked: number
  cellPx: number
  onPick: (i: number) => void
  /** Cell `i` tapped: pressed and let go where it was, not dragged nor held. */
  onTap?: (i: number) => void
  /** The picked cell's column put on each of `on`, at once (a stroke, let go on the grid). */
  onPaint: (on: number[]) => void
  /** Cell `from`'s column moved to `to` (a long press, dragged and let go there). */
  onMove: (from: number, to: number) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const [g, setG] = useState<Gesture | null>(null)
  const gRef = useRef<Gesture | null>(null)
  const set = (next: Gesture | null) => {
    if (gRef.current?.kind === 'press') clearTimeout(gRef.current.timer)
    gRef.current = next
    setG(next)
  }
  useEffect(() => () => set(null), [])
  const cellAt = (x: number, y: number) => {
    const r = box.current!.getBoundingClientRect()
    const cx = Math.floor(((x - r.left) / r.width) * SIZE)
    const cz = Math.floor(((y - r.top) / r.height) * SIZE)
    return cx >= 0 && cz >= 0 && cx < SIZE && cz < SIZE ? cx + cz * SIZE : -1
  }
  const cells = useRef<(HTMLDivElement | null)[]>([])
  // (A cell taken into a stroke pops a little, into its place.)
  const pop = (i: number) => cells.current[i]?.animate([{ transform: 'scale(0.86)' }, { transform: 'scale(1)' }], { duration: 260, easing: EASE })
  const side = SIZE * cellPx + (SIZE - 1) * GAP_PX
  // What the grid shows: a stroke's cells as they would be, not yet so.
  const shown = g?.kind === 'paint' ? paintCells(draft, g.from, g.on) : draft
  const pending = new Set(g?.kind === 'paint' ? g.on : [])
  const body = (d: Draft, i: number) => {
    const c = d.cells[i]
    const tile = tileOf(c.t)
    const icon = i === d.start ? SmileIcon : i === d.exit ? BlackHole01Icon : tile.icon
    return (
      <>
        {c.h >= 0 && <span className="absolute top-0.5 left-1 text-[10px] leading-none font-semibold tabular-nums">{c.h}</span>}
        {icon && <HugeiconsIcon icon={icon} size={Math.round(cellPx * 0.45)} aria-hidden />}
        {(c.t === 'a' || c.t === 'b') && i !== d.start && i !== d.exit && <span className="absolute right-1 bottom-0.5 text-[10px] leading-none font-semibold">{c.t.toUpperCase()}</span>}
      </>
    )
  }
  const look = (c: Cell) => `${c.h < 0 ? 'border border-dashed border-white/30 bg-white/10' : ''} ${c.h >= 5 ? 'text-slate-900' : 'text-slate-50'}`
  const r = box.current?.getBoundingClientRect()
  return (
    <div
      ref={box}
      role="grid"
      aria-label="棋盘"
      data-pressable=""
      className={`relative grid touch-none select-none ${g?.kind === 'move' ? 'cursor-grabbing' : ''}`}
      // (Every cell square, whatever is in it: the pointer's cell is read by equal parts, cellAt.)
      style={{ width: side, height: side, gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${SIZE}, minmax(0, 1fr))`, gap: GAP_PX }}
      onPointerDown={(e) => {
        if (gRef.current) return
        const i = cellAt(e.clientX, e.clientY)
        if (i < 0) return
        e.currentTarget.setPointerCapture(e.pointerId)
        const wasPicked = i === picked
        if (!wasPicked) onPick(i)
        const { pointerId: id, clientX: x, clientY: y } = e
        // A press held on a column lifts it, to be moved.
        const timer = draft.cells[i].h >= 0 ? window.setTimeout(() => set({ kind: 'move', id, from: i, to: i, x, y }), LIFT_MS) : 0
        set({ kind: 'press', id, from: i, x, y, wasPicked, timer })
      }}
      onPointerMove={(e) => {
        const s = gRef.current
        if (!s || s.id !== e.pointerId) return
        const i = cellAt(e.clientX, e.clientY)
        if (s.kind === 'press') {
          if (Math.hypot(e.clientX - s.x, e.clientY - s.y) < SLOP_PX) return
          // Dragged at once from the picked cell: a stroke; from another, nothing.
          if (!s.wasPicked) return set({ kind: 'none', id: s.id })
          const on = i >= 0 && i !== s.from ? [i] : []
          if (on.length) pop(i)
          return set({ kind: 'paint', id: s.id, from: s.from, on, inside: i >= 0 })
        }
        if (s.kind === 'move') return set({ ...s, to: i, x: e.clientX, y: e.clientY })
        if (s.kind === 'paint') {
          const inside = i >= 0
          if (inside && i !== s.from && !s.on.includes(i)) {
            pop(i)
            return set({ ...s, on: [...s.on, i], inside })
          }
          if (inside !== s.inside) set({ ...s, inside })
        }
      }}
      onPointerUp={(e) => {
        const s = gRef.current
        if (!s || s.id !== e.pointerId) return
        set(null)
        // (Let go off the grid: nothing.)
        if (s.kind === 'press') onTap?.(s.from)
        if (s.kind === 'move' && s.to >= 0 && s.to !== s.from) onMove(s.from, s.to)
        if (s.kind === 'paint' && s.inside && s.on.length) onPaint(s.on)
      }}
      onPointerCancel={() => set(null)}
    >
      {shown.cells.map((c, i) => {
        const lifted = g?.kind === 'move' && g.from === i
        const target = g?.kind === 'move' && g.to === i && g.to !== g.from
        return (
          <div
            key={i}
            ref={(el) => {
              cells.current[i] = el
            }}
            role="gridcell"
            aria-selected={i === picked}
            aria-label={c.h < 0 ? '空' : `${c.h} 层${tileOf(c.t).icon ? ` ${tileOf(c.t).name}` : ''}${i === shown.start ? ' 起点' : ''}${i === shown.exit ? ' 虫洞' : ''}`}
            className={`relative flex min-h-0 items-center justify-center overflow-hidden rounded-[6px] transition-opacity duration-200 ${look(c)} ${
              target || pending.has(i) ? 'ring-2 ring-sky-300' : i === picked ? 'ring-2 ring-sky-300' : ''
            } ${pending.has(i) ? 'opacity-60' : lifted ? 'opacity-30' : ''} ${target ? 'bg-sky-300/30' : ''}`}
            style={c.h >= 0 ? { background: shade(c.h) } : undefined}
          >
            {body(shown, i)}
          </div>
        )
      })}
      {g?.kind === 'move' && r && (
        // The column lifted: a copy of its cell under the finger, a little larger.
        <div
          aria-hidden
          className="pointer-events-none absolute top-0 left-0 z-10"
          style={{ width: cellPx, height: cellPx, transform: `translate(${g.x - r.left - cellPx / 2}px, ${g.y - r.top - cellPx / 2}px)` }}
        >
          <div
            ref={(el) => {
              if (el && !el.dataset.lifted) {
                el.dataset.lifted = '1'
                el.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.18)' }], { duration: 320, easing: EASE, fill: 'forwards' })
              }
            }}
            className={`relative flex size-full items-center justify-center overflow-hidden rounded-[6px] ring-2 ring-sky-300 ${look(draft.cells[g.from])}`}
            style={{ background: shade(draft.cells[g.from].h) }}
          >
            {body(draft, g.from)}
          </div>
        </div>
      )}
    </div>
  )
}
