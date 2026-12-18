import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDownBigIcon, ArrowUpBigIcon, BlackHole01Icon, Delete02Icon, FileAddIcon, Folder01Icon, PlayIcon, Redo02Icon, SmileIcon, SquareIcon, Undo02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'

import { ACCENT } from '@/components/accent'
import AnycubeCanvas from '@/components/AnycubeCanvas'
import AnycubeWorkshopGrid, { TILES, TILE_GROUPS, tileOf } from '@/components/AnycubeWorkshopGrid'
import GameBase from '@/components/GameBase'
import { cssPx, isLandscapePhone, useLandscapePhone } from '@/components/layout'
import { GlassButton } from '@/components/liquid-glass'
import { GlassButtonGroup, GlassButtonGroupItem } from '@/components/liquid-glass/glass-button-group'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import {
  GlassMenu,
  GlassMenuContent,
  GlassMenuGroup,
  GlassMenuItem,
  GlassMenuLabel,
  GlassMenuRadioGroup,
  GlassMenuRadioItem,
  GlassMenuSeparator,
  GlassMenuSub,
  GlassMenuSubContent,
  GlassMenuSubTrigger,
  GlassMenuTrigger,
} from '@/components/liquid-glass/glass-menu'
import { GlassSelect } from '@/components/liquid-glass/glass-select'
import { go } from '@/components/nav'
import { notify } from '@/components/status'
import { useSettings } from '@/components/useSettings'
import { setSound } from '@/puzzles/anycube/sound'
import type { Stage } from '@/puzzles/anycube/stage'
import { WORLDS } from '@/puzzles/anycube/worlds'
import { type Draft, type Fault, MAX_HEIGHT, SIZE, type TileChar, check, clearedWay, moveCell, paintCells, place, previewLevel, setCell } from '@/puzzles/anycube/workshop/draft'
import { NAME_MOST } from '@/puzzles/anycube/workshop/code'
import { createDraft, deleteDraft, loadDrafts, saveDraft } from '@/puzzles/anycube/workshop/store'

// anycube's level editor, the workshop's (AnycubeWorkshop.tsx): the board seen from above as a grid to edit
// (AnycubeWorkshopGrid.tsx), and over it the board in 3D as it will be played, set out again with every change.
// Held upright the grid lies at the foot, over the controls; on a wider screen, at the right. The picked cell is
// changed at the foot, by round icon buttons (the player's ask: no words on them): its height, what is on its top,
// and whether the start or the exit is on it. Every change is kept at once (store.ts).

/** What keeps a level from being played, as the player is told. */
export const FAULT_TEXT: Record<Fault, string> = {
  start: '还没有起点',
  exit: '还没有虫洞',
  portal: '传送门需要成对放置',
  crowded: '裂缝柱和碎石柱最多 6 个',
  unsolvable: '无法到达虫洞',
}

/** The name a new level is given. */
export const newName = (n: number) => `我的关卡 ${n}`

/** Between the grid and what is round it (px). */
/** The most changes to a draft that can be undone. */
const HISTORY = 100
const MARGIN_PX = 12
/** The largest a cell is drawn (px). */
const CELL_MAX_PX = 44

/** The draft asked for (?id=), else the last changed, else a new one. */
function firstDraft(): Draft {
  const all = loadDrafts()
  const id = new URLSearchParams(location.search).get('id')
  return all.find((d) => d.id === id) ?? all[0] ?? createDraft(newName)
}

/** Whether the grid goes at the side (a screen wider than it is high), not at the foot. */
function useWide() {
  const [wide, setWide] = useState(() => innerWidth > innerHeight)
  useEffect(() => {
    const on = () => setWide(innerWidth > innerHeight)
    addEventListener('resize', on)
    return () => removeEventListener('resize', on)
  }, [])
  return wide
}

export default function AnycubeWorkshopEditor() {
  const [draft, setDraft] = useState(firstDraft)
  const [drafts, setDrafts] = useState(loadDrafts)
  const [picked, setPicked] = useState(() => draft.start ?? 0)
  const [renaming, setRenaming] = useState(false)
  const [rules, setRules] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const stage = useRef<Stage | null>(null)
  // The cell the preview is centred on, the last tapped on the grid (null: the whole board).
  const centred = useRef<number | null>(null)
  const centre = (i: number | null) => {
    centred.current = i
    stage.current?.focusCell(i)
  }
  const grid = useRef<HTMLDivElement>(null)
  // (Where the top bar ends, for the status to stand under it: var(--bar) is a calc(), which GameBase cannot read as a number.)
  const barEdge = useRef<HTMLDivElement>(null)
  const sideways = useLandscapePhone()
  const wide = useWide()
  const [{ effects }] = useSettings()
  useEffect(() => setSound(effects), [effects])
  const [size, setSize] = useState({ w: innerWidth, h: innerHeight })
  useEffect(() => {
    const on = () => setSize({ w: innerWidth, h: innerHeight })
    addEventListener('resize', on)
    return () => removeEventListener('resize', on)
  }, [])

  /** A change: kept at once, and the list of drafts with it; a step in the history. */
  const change = (d: Draft) => {
    past.current = [...past.current.slice(1 - HISTORY), draft]
    future.current = []
    setDraft(d)
    setDrafts(saveDraft(d))
  }
  // The changes to the open draft, to undo and redo: kept while it is open.
  const past = useRef<Draft[]>([])
  const future = useRef<Draft[]>([])
  const back = (from: typeof past, to: typeof future) => {
    const d = from.current.at(-1)
    if (!d) return
    from.current = from.current.slice(0, -1)
    to.current = [...to.current, draft]
    setDraft(d)
    setDrafts(saveDraft(d))
  }
  const undo = () => back(past, future)
  const redo = () => back(future, past)
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || (e.target as HTMLElement | null)?.closest('input, textarea, [contenteditable]')) return
      const k = e.key.toLowerCase()
      if (k === 'z' && !e.shiftKey) undo()
      else if ((k === 'z' && e.shiftKey) || (k === 'y' && !e.metaKey)) redo()
      else return
      e.preventDefault()
    }
    addEventListener('keydown', on)
    return () => removeEventListener('keydown', on)
  })
  // The address names the draft, so a reload comes back to it.
  useEffect(() => {
    const url = new URL(location.href)
    url.searchParams.set('id', draft.id)
    history.replaceState(history.state, '', url)
  }, [draft.id])

  // The board in 3D, set out again as it changes (a moment after the last change: a stroke changes many cells).
  const show = useCallback((d: Draft) => {
    const level = previewLevel(d)
    // (A quarter round to the left: the grid's rows run down to the right in it, its columns up to the right.)
    if (level) {
      stage.current?.showLevel(level, d.world * 5, { quarter: -1, whole: true })
      // (The cell centred on as it now stands: its column higher or lower.)
      stage.current?.focusCell(centred.current)
    } else stage.current?.showEmpty()
  }, [])
  const onReady = useCallback(
    (s: Stage) => {
      stage.current = s
      show(draft)
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  )
  useEffect(() => {
    const t = setTimeout(() => show(draft), 120)
    return () => clearTimeout(t)
  }, [draft, show])

  // The grid's cells as large as fit: held upright across the screen's width, at the foot under the board; else
  // down the screen's height, at the side.
  const bar = cssPx('var(--bar)')
  const cellPx = Math.floor(
    Math.min(
      CELL_MAX_PX,
      wide ? (size.h - (sideways ? 0 : bar) - 2 * MARGIN_PX - 4 * (SIZE - 1)) / SIZE : (size.w - 2 * MARGIN_PX - 4 * (SIZE - 1)) / SIZE,
      wide ? Infinity : (size.h * 0.45 - 4 * (SIZE - 1)) / SIZE,
    ),
  )
  const insets = useCallback(() => {
    const r = grid.current?.getBoundingClientRect()
    if (isLandscapePhone()) return { top: cssPx('var(--bar)'), right: r ? innerWidth - r.left + MARGIN_PX : cssPx('var(--end)'), bottom: 0, left: cssPx('var(--side)') }
    if (innerWidth > innerHeight) return { top: cssPx('var(--bar)'), right: r ? innerWidth - r.left + MARGIN_PX : 0, bottom: cssPx('var(--foot, 0px)'), left: 0 }
    return { top: cssPx('var(--bar)'), right: 0, bottom: r ? innerHeight - r.top + MARGIN_PX : cssPx('var(--foot, 0px)'), left: 0 }
  }, [])
  // The board framed again as the grid and the bars round it change.
  useEffect(() => {
    const again = () => requestAnimationFrame(() => stage.current?.refit())
    const mo = new MutationObserver(again)
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['style'] })
    again()
    return () => mo.disconnect()
  }, [sideways, wide, cellPx])

  type Act = { label: string; icon: IconSvgElement; tone?: string; disabled: boolean; onClick: () => void }
  // The preview turned by a drag on it (not on the grid), nearer or further by a pinch or the wheel, home by a double tap.
  const touches = useRef(new Map<number, { x: number; y: number; t: number }>())
  const lastTap = useRef({ t: 0, x: 0, y: 0 })
  const downAt = useRef({ t: 0, x: 0, y: 0, moved: false })
  const onPreview = (e: React.PointerEvent | React.WheelEvent) => e.target instanceof HTMLCanvasElement
  const spread = () => {
    const [a, b] = [...touches.current.values()]
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0
  }
  const orbitHandlers = {
    onPointerDown: (e: React.PointerEvent) => {
      if (!onPreview(e)) return
      e.currentTarget.setPointerCapture(e.pointerId)
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp })
      if (touches.current.size === 1) downAt.current = { t: e.timeStamp, x: e.clientX, y: e.clientY, moved: false }
      stage.current?.orbitHold(true)
    },
    onPointerMove: (e: React.PointerEvent) => {
      const was = touches.current.get(e.pointerId)
      if (!was) return
      const before = spread()
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY, t: e.timeStamp })
      if (Math.hypot(e.clientX - downAt.current.x, e.clientY - downAt.current.y) > 8) downAt.current.moved = true
      if (touches.current.size >= 2) {
        const after = spread()
        if (before && after) stage.current?.zoomBy(after / before)
        return
      }
      stage.current?.orbitBy(e.clientX - was.x, e.clientY - was.y, (e.timeStamp - was.t) / 1000)
    },
    onPointerUp: (e: React.PointerEvent) => {
      if (!touches.current.delete(e.pointerId)) return
      if (touches.current.size) return
      stage.current?.orbitHold(false)
      // (Two taps close together, where they were: back home.)
      const d = downAt.current
      if (d.moved || e.timeStamp - d.t > 300) return
      // (A tap on it: the whole board centred again.)
      centre(null)
      const l = lastTap.current
      if (e.timeStamp - l.t < 350 && Math.hypot(e.clientX - l.x, e.clientY - l.y) < 30) {
        stage.current?.orbitHome()
        lastTap.current = { t: 0, x: 0, y: 0 }
      } else lastTap.current = { t: e.timeStamp, x: e.clientX, y: e.clientY }
    },
    onPointerCancel: (e: React.PointerEvent) => {
      touches.current.delete(e.pointerId)
      if (!touches.current.size) stage.current?.orbitHold(false)
    },
    onWheel: (e: React.WheelEvent) => onPreview(e) && stage.current?.zoomBy(Math.exp(-e.deltaY * 0.0015)),
  }
  const cell = draft.cells[picked]
  const setHeight = (h: number) => change(setCell(draft, picked, { h, t: h < 0 ? '.' : cell.t }))
  const setTile = (t: TileChar) => change(setCell(draft, picked, { h: Math.max(0, cell.h), t }))
  // (A stroke and a move, each one step.)
  const paint = (on: number[]) => change(paintCells(draft, picked, on))
  const move = (from: number, to: number) => {
    change(moveCell(draft, from, to))
    setPicked(to)
    if (centred.current !== null) centre(to)
  }

  // (Opened, it goes to the top of the list: the one a way back comes to.)
  const open = (d: Draft) => {
    past.current = []
    future.current = []
    centre(null)
    setDraft(d)
    setDrafts(saveDraft(d))
    setPicked(d.start ?? 0)
  }
  const play = () => {
    const verdict = check(draft)
    if ('fault' in verdict) return notify(FAULT_TEXT[verdict.fault])
    go(`/puzzles/anycube/workshop/edit/play/?draft=${draft.id}`)
  }
  // (Published only once its maker has won it as it stands: then both ways are seen before it goes.)
  const [mustWin, setMustWin] = useState(false)
  const share = () => {
    const verdict = check(draft)
    if ('fault' in verdict) return notify(FAULT_TEXT[verdict.fault])
    if (!clearedWay(draft)) return setMustWin(true)
    go(`/puzzles/anycube/workshop/edit/publish/?draft=${draft.id}`)
  }

  // (At the ground, a step lower takes the column away: a red bin, not an arrow.)
  const lower: Act =
    cell.h === 0
      ? { label: '移除岩柱', icon: Delete02Icon, tone: 'text-red-600 in-data-[glass-tone=dark]:text-red-400', disabled: false, onClick: () => setHeight(-1) }
      : { label: '降低一层', icon: ArrowDownBigIcon, disabled: cell.h < 0, onClick: () => setHeight(cell.h - 1) }
  const higher = { label: '升高一层', icon: ArrowUpBigIcon, disabled: cell.h >= MAX_HEIGHT, onClick: () => setHeight(cell.h + 1) }
  const undoAct = { label: '撤销', icon: Undo02Icon, disabled: !past.current.length, onClick: undo }
  const redoAct = { label: '重做', icon: Redo02Icon, disabled: !future.current.length, onClick: redo }
  // Held upright, a pair is one group in the bar at the foot; sideways, two round buttons in the column (a group is
  // wider than the column).
  const pair = (name: string, acts: Act[]) => ({
    upright: (
      <GlassButtonGroup material="clear" size="lg" aria-label={name}>
        {acts.map((a) => (
          <GlassButtonGroupItem key={a.label} aria-label={a.label} disabled={a.disabled} onClick={a.onClick}>
            <HugeiconsIcon icon={a.icon} className={a.tone} />
          </GlassButtonGroupItem>
        ))}
      </GlassButtonGroup>
    ),
    sideways: (
      <div role="group" aria-label={name} className="flex flex-col gap-2">
        {acts.map((a) => (
          <GlassButton key={a.label} size="lg" material="clear" className="w-12 !px-0" icon={<HugeiconsIcon icon={a.icon} className={a.tone} />} aria-label={a.label} disabled={a.disabled} onClick={a.onClick} />
        ))}
      </div>
    ),
  })
  const isStart = picked === draft.start
  const isEnd = picked === draft.exit
  // What the cell is: the start, the exit, or a column with a tile on its top.
  const kind = isStart ? 'start' : isEnd ? 'exit' : cell.t
  const kindIcon = isStart ? SmileIcon : isEnd ? BlackHole01Icon : (tileOf(cell.t).icon ?? SquareIcon)
  const kindName = isStart ? '起点' : isEnd ? '虫洞' : tileOf(cell.t).name
  const setKind = (v: string): void => (v === 'start' || v === 'exit' ? change(place(draft, picked, v)) : setTile(v as TileChar))
  // (An icon, not its name: the player's ask. Held sideways, the kinds in a few groups, so the menu is no higher than the
  // screen, each group's opening to the left; else all in one list, for there is no room beside it for a group's.)
  const tileItem = (t: (typeof TILES)[number], name = t.name) => (
    <GlassMenuRadioItem key={t.char} value={t.char} closeOnSelect disabled={isEnd}>
      <span className="inline-flex items-center gap-2">
        {t.icon && <HugeiconsIcon icon={t.icon} size={16} aria-hidden />}
        {name}
      </span>
    </GlassMenuRadioItem>
  )
  const ends = (
    <GlassMenuRadioGroup value={kind} onValueChange={(v) => v && setKind(String(v))}>
      {([['start', '起点', SmileIcon], ['exit', '虫洞', BlackHole01Icon]] as const).map(([v, name, icon]) => (
        <GlassMenuRadioItem key={v} value={v} closeOnSelect>
          <span className="inline-flex items-center gap-2">
            <HugeiconsIcon icon={icon} size={16} aria-hidden />
            {name}
          </span>
        </GlassMenuRadioItem>
      ))}
    </GlassMenuRadioGroup>
  )
  const tileMenu = (side: 'top' | 'left') => (
    <GlassMenu>
      <GlassMenuTrigger aria-label={`方格 ${kindName}`} className="w-12 px-0">
        <HugeiconsIcon icon={kindIcon} />
      </GlassMenuTrigger>
      <GlassMenuContent side={side} align="center">
        <GlassMenuGroup>
          {side === 'left' ? (
            <GlassMenuSub>
              <GlassMenuSubTrigger>
                <span className="inline-flex items-center gap-2">
                  <HugeiconsIcon icon={SmileIcon} size={16} aria-hidden />
                  起点与虫洞
                </span>
              </GlassMenuSubTrigger>
              <GlassMenuSubContent>{ends}</GlassMenuSubContent>
            </GlassMenuSub>
          ) : (
            ends
          )}
        </GlassMenuGroup>
        {side === 'top' && <GlassMenuSeparator />}
        <GlassMenuGroup>
          {(side === 'left' ? TILE_GROUPS : TILES.map((t) => t.char)).map((g) =>
            typeof g === 'string' ? (
              <GlassMenuRadioGroup key={g} value={kind} onValueChange={(v) => v && setKind(String(v))}>
                {tileItem(tileOf(g))}
              </GlassMenuRadioGroup>
            ) : (
              <GlassMenuSub key={g.name}>
                <GlassMenuSubTrigger>
                  <span className="inline-flex items-center gap-2">
                    <HugeiconsIcon icon={tileOf(g.chars[0]).icon!} size={16} aria-hidden />
                    {g.name}
                  </span>
                </GlassMenuSubTrigger>
                <GlassMenuSubContent>
                  <GlassMenuRadioGroup value={kind} onValueChange={(v) => v && setKind(String(v))}>
                    {g.chars.map((c) => tileItem(tileOf(c), g.names?.[g.chars.indexOf(c)]))}
                  </GlassMenuRadioGroup>
                </GlassMenuSubContent>
              </GlassMenuSub>
            ),
          )}
        </GlassMenuGroup>
      </GlassMenuContent>
    </GlassMenu>
  )
  const addDraft = () => {
    const d = createDraft(newName)
    setDrafts(loadDrafts())
    open(d)
  }
  const newButton = <GlassButton size="lg" material="clear" className="w-12 !px-0" icon={<HugeiconsIcon icon={FileAddIcon} />} aria-label="新建关卡" onClick={addDraft} />
  const playButton = <GlassButton size="lg" material="clear" className="w-12 !px-0" icon={<HugeiconsIcon icon={PlayIcon} />} aria-label="试玩" onClick={play} />
  const draftSelect = (
    <GlassSelect
      label="关卡"
      className="!w-full max-w-44 gap-0 whitespace-nowrap [&>:first-child]:sr-only [&_button>:not(svg)]:min-w-0 [&_button>:not(svg)]:truncate"
      options={drafts.map((d) => ({ value: d.id, label: d.name }))}
      value={draft.id}
      onValueChange={(v) => {
        const d = drafts.find((o) => o.id === v)
        if (d) open(d)
      }}
    />
  )
  const draftMenu = (
    <GlassMenu>
      <GlassMenuTrigger aria-label={`关卡 ${draft.name}`} className="w-12 px-0">
        <HugeiconsIcon icon={Folder01Icon} />
      </GlassMenuTrigger>
      <GlassMenuContent side="right" align="center">
        <GlassMenuGroup>
          <GlassMenuLabel>关卡</GlassMenuLabel>
          <GlassMenuRadioGroup
            value={draft.id}
            onValueChange={(v) => {
              const d = drafts.find((o) => o.id === v)
              if (d) open(d)
            }}
          >
            {drafts.map((d) => (
              <GlassMenuRadioItem key={d.id} value={d.id} closeOnSelect>
                {d.name}
              </GlassMenuRadioItem>
            ))}
          </GlassMenuRadioGroup>
        </GlassMenuGroup>
      </GlassMenuContent>
    </GlassMenu>
  )

  return (
    <GameBase
      inGame={null}
      statusBelow={barEdge}
      topLeft={{ upright: newButton, sideways: newButton }}
      top={{ upright: draftSelect, sideways: draftMenu }}
      topRight={{ upright: playButton, sideways: playButton }}
      bottomLeft={pair('高度', [lower, higher])}
      bottom={{ upright: tileMenu('top'), sideways: tileMenu('left') }}
      bottomRight={pair('撤销与重做', [undoAct, redoAct])}
      menu={
        <>
          <GlassMenuSub>
            <GlassMenuSubTrigger>关卡</GlassMenuSubTrigger>
            <GlassMenuSubContent>
              <GlassMenuItem value="new" onSelect={addDraft}>
                新建关卡
              </GlassMenuItem>
              <GlassMenuItem value="rename" onSelect={() => setRenaming(true)}>
                重命名
              </GlassMenuItem>
              <GlassMenuItem value="delete" destructive onSelect={() => setDeleting(true)}>
                删除关卡
              </GlassMenuItem>
            </GlassMenuSubContent>
          </GlassMenuSub>
          <GlassMenuSub>
            <GlassMenuSubTrigger>世界</GlassMenuSubTrigger>
            <GlassMenuSubContent>
              <GlassMenuRadioGroup value={String(draft.world)} onValueChange={(v) => change({ ...draft, world: Number(v), updated: Date.now() })}>
                {WORLDS.map((w, i) => (
                  <GlassMenuRadioItem key={w.name} value={String(i)} closeOnSelect>
                    {w.name}
                  </GlassMenuRadioItem>
                ))}
              </GlassMenuRadioGroup>
            </GlassMenuSubContent>
          </GlassMenuSub>
          <GlassMenuItem value="rules" onSelect={() => setRules(true)}>
            岩浆、地震与限时
          </GlassMenuItem>
          <GlassMenuItem value="publish" onSelect={share}>
            发布到创意工坊
          </GlassMenuItem>
        </>
      }
    >
      <div className="relative h-dvh overflow-hidden bg-black" {...orbitHandlers}>
        <div ref={barEdge} aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-(--bar)" />
        <AnycubeCanvas onReady={onReady} insets={insets} label="关卡预览" still />
        <div
          ref={grid}
          className={
            wide
              ? 'absolute top-1/2 -translate-y-1/2'
              : 'absolute left-1/2 -translate-x-1/2'
          }
          style={
            wide
              ? { right: sideways ? `calc(var(--end) + ${MARGIN_PX}px)` : MARGIN_PX + 8 }
              : { bottom: `calc(var(--foot, 0px) + ${MARGIN_PX}px)` }
          }
        >
          <AnycubeWorkshopGrid draft={draft} picked={picked} cellPx={cellPx} onPick={setPicked} onTap={centre} onPaint={paint} onMove={move} />
        </div>
      </div>
      <RenameDialog open={renaming} name={draft.name} onClose={() => setRenaming(false)} onRename={(name) => change({ ...draft, name, updated: Date.now() })} />
      <RulesDialog open={rules} draft={draft} onClose={() => setRules(false)} onChange={change} />
      <GlassDialog open={mustWin} onOpenChange={(o) => !o && setMustWin(false)}>
        <GlassDialogContent className="w-[min(92vw,360px)]">
          <GlassDialogTitle>请先试玩通关</GlassDialogTitle>
          <GlassDialogFooter>
            <GlassDialogClose>取消</GlassDialogClose>
            <GlassButton size="md" material="tinted" className={ACCENT} icon={<HugeiconsIcon icon={PlayIcon} />} iconPosition="start" onClick={play}>
              试玩
            </GlassButton>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
      <GlassDialog open={deleting} onOpenChange={(o) => !o && setDeleting(false)}>
        <GlassDialogContent className="w-[min(92vw,360px)]">
          <GlassDialogTitle>{`删除「${draft.name}」？`}</GlassDialogTitle>
          <GlassDialogFooter>
            <GlassDialogClose>取消</GlassDialogClose>
            <GlassDialogClose
              variant="destructive"
              onClick={() => {
                const left = deleteDraft(draft.id)
                setDrafts(left)
                open(left[0] ?? createDraft(newName))
                if (!left.length) setDrafts(loadDrafts())
              }}
            >
              删除
            </GlassDialogClose>
          </GlassDialogFooter>
        </GlassDialogContent>
      </GlassDialog>
    </GameBase>
  )
}

function RenameDialog({ open, name, onClose, onRename }: { open: boolean; name: string; onClose: () => void; onRename: (name: string) => void }) {
  const [value, setValue] = useState(name)
  useEffect(() => {
    if (open) setValue(name)
  }, [open, name])
  const save = () => {
    const v = value.trim()
    if (!v) return
    onRename(v)
    onClose()
  }
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()}>
      <GlassDialogContent className="w-[min(92vw,380px)]">
        <GlassDialogTitle>重命名</GlassDialogTitle>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            save()
          }}
        >
          <GlassInput size="lg" className="w-full" placeholder="关卡名称" maxLength={NAME_MOST} value={value} onValueChange={(v) => setValue(String(v ?? ''))} clearLabel="清除" />
        </form>
        <GlassDialogFooter>
          <GlassDialogClose>取消</GlassDialogClose>
          <GlassButton size="md" material="tinted" className={ACCENT} disabled={!value.trim() || value.trim() === name} onClick={save}>
            保存
          </GlassButton>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}

/** The choices each rule offers: none first. */
const LAVA_FROM = [-1, 0, 1, 2, 3, 4]
const EVERY = [0, 1, 2, 3, 4, 5, 6]
const SECONDS = [0, 10, 20, 30, 45, 60, 90]

function RulesDialog({ open, draft, onClose, onChange }: { open: boolean; draft: Draft; onClose: () => void; onChange: (d: Draft) => void }) {
  const set = (c: Partial<Draft>) => onChange({ ...draft, ...c, updated: Date.now() })
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && onClose()}>
      <GlassDialogContent className="w-[min(92vw,380px)]">
        <GlassDialogTitle>岩浆、地震与限时</GlassDialogTitle>
        <GlassDialogDescription className="sr-only">关卡规则</GlassDialogDescription>
        <div className="mt-3 flex flex-col gap-3">
          <GlassSelect
            label="岩浆"
            className="w-full"
            options={LAVA_FROM.map((h) => ({ value: String(h), label: h < 0 ? '无' : `淹没 ${h} 层以下` }))}
            value={String(draft.lava ? draft.lava[0] - 1 : -1)}
            onValueChange={(v) => set({ lava: Number(v) < 0 ? null : [Number(v) + 1, draft.lava?.[1] ?? 0] })}
          />
          <GlassSelect
            label="岩浆上涨"
            className="w-full"
            disabled={!draft.lava}
            options={EVERY.map((n) => ({ value: String(n), label: n ? `每 ${n} 步上涨一层` : '不上涨' }))}
            value={String(draft.lava?.[1] ?? 0)}
            onValueChange={(v) => draft.lava && set({ lava: [draft.lava[0], Number(v)] })}
          />
          <GlassSelect
            label="地震"
            className="w-full"
            options={EVERY.map((n) => ({ value: String(n), label: n ? `每 ${n} 步一次` : '无' }))}
            value={String(draft.quake)}
            onValueChange={(v) => set({ quake: Number(v) })}
          />
          <GlassSelect
            label="限时"
            className="w-full"
            options={SECONDS.map((n) => ({ value: String(n), label: n ? `${n} 秒` : '不限时' }))}
            value={String(draft.seconds)}
            onValueChange={(v) => set({ seconds: Number(v) })}
          />
        </div>
        <GlassDialogFooter className="mt-4">
          <GlassDialogClose variant="solid">完成</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
