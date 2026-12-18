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
import { useRef } from 'react'

import { type Draft, MAX_HEIGHT, SIZE, type TileChar } from '@/puzzles/anycube/workshop/draft'

// The workshop's board seen from above, a square a cell: a column's height and what is on its top, the start and the
// exit. A tap picks a cell; a stroke begun on the picked cell paints its column over every cell it crosses.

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

export default function AnycubeWorkshopGrid({
  draft,
  picked,
  cellPx,
  onPick,
  onPaint,
}: {
  draft: Draft
  picked: number
  cellPx: number
  onPick: (i: number) => void
  /** The picked cell's column put on cell `i`. */
  onPaint: (i: number) => void
}) {
  const box = useRef<HTMLDivElement>(null)
  const stroke = useRef<{ id: number; last: number } | null>(null)
  const cellAt = (e: React.PointerEvent) => {
    const r = box.current!.getBoundingClientRect()
    const x = Math.floor(((e.clientX - r.left) / r.width) * SIZE)
    const z = Math.floor(((e.clientY - r.top) / r.height) * SIZE)
    return x >= 0 && z >= 0 && x < SIZE && z < SIZE ? x + z * SIZE : -1
  }
  const side = SIZE * cellPx + (SIZE - 1) * GAP_PX
  return (
    <div
      ref={box}
      role="grid"
      aria-label="棋盘"
      className="grid touch-none select-none"
      // (Every cell square, whatever is in it: the pointer's cell is read by equal parts, cellAt.)
      style={{ width: side, height: side, gridTemplateColumns: `repeat(${SIZE}, minmax(0, 1fr))`, gridTemplateRows: `repeat(${SIZE}, minmax(0, 1fr))`, gap: GAP_PX }}
      onPointerDown={(e) => {
        const i = cellAt(e)
        if (i < 0) return
        if (i !== picked) return onPick(i)
        e.currentTarget.setPointerCapture(e.pointerId)
        stroke.current = { id: e.pointerId, last: i }
      }}
      onPointerMove={(e) => {
        const s = stroke.current
        if (!s || s.id !== e.pointerId) return
        const i = cellAt(e)
        if (i < 0 || i === s.last) return
        s.last = i
        onPaint(i)
      }}
      onPointerUp={() => (stroke.current = null)}
      onPointerCancel={() => (stroke.current = null)}
    >
      {draft.cells.map((c, i) => {
        const tile = tileOf(c.t)
        const icon = i === draft.start ? SmileIcon : i === draft.exit ? BlackHole01Icon : tile.icon
        const isLight = c.h >= 5
        return (
          <div
            key={i}
            role="gridcell"
            aria-selected={i === picked}
            aria-label={c.h < 0 ? '空' : `${c.h} 层${tile.icon ? ` ${tile.name}` : ''}${i === draft.start ? ' 起点' : ''}${i === draft.exit ? ' 虫洞' : ''}`}
            className={`relative flex min-h-0 items-center justify-center overflow-hidden rounded-[6px] ${c.h < 0 ? 'border border-dashed border-white/30 bg-white/10' : ''} ${i === picked ? 'ring-2 ring-sky-300' : ''} ${isLight ? 'text-slate-900' : 'text-slate-50'}`}
            style={c.h >= 0 ? { background: shade(c.h) } : undefined}
          >
            {c.h >= 0 && <span className="absolute top-0.5 left-1 text-[10px] leading-none font-semibold tabular-nums">{c.h}</span>}
            {icon && <HugeiconsIcon icon={icon} size={Math.round(cellPx * 0.45)} aria-hidden />}
            {(c.t === 'a' || c.t === 'b') && i !== draft.start && i !== draft.exit && (
              <span className="absolute right-1 bottom-0.5 text-[10px] leading-none font-semibold">{c.t.toUpperCase()}</span>
            )}
          </div>
        )
      })}
    </div>
  )
}
