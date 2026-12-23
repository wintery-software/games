import { type ReactNode, useEffect, useState } from 'react'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { DialogHead } from '@/components/DialogHead'
import { GlassButton, GlassButtonGroup, GlassDialogContent } from '@/components/kit'
import { notify } from '@/components/status'
import { CHOSEN, Facts, goalOf, kindAt, Picture, Slot, storeIndexOf, usePackDrag, WornSlots, type Goal, type Place } from '@/components/WeatPack'
import type { PanelProps } from '@/components/WeatRoom'
import type { WearPlace } from '@/weat/clothes'
import { type GearKind, gearOf, newStack, type Pack, type Stack } from '@/weat/gear'
import type { CookShows, SleepShows, StoreShows } from '@/weat/home'
import { RECIPES } from '@/weat/recipes'

// The panels of the things at home (weat/home.ts): where things are kept, the stove and the bed.

const PANEL = 'max-h-[82dvh] w-[min(94vw,680px)] overflow-y-auto max-sm:px-3 sm:max-w-none landscape-phone:max-h-[calc(100dvh-1rem)] landscape-phone:gap-2 landscape-phone:py-3'

/** What each keeps its things for, by its `does`, and what those are called. */
const KEEPS: Record<string, { note: string; what: string }> = {
  fridge: { note: '冷藏食物，延长保质期', what: '食物' },
  cupboard: { note: '储存食物', what: '食物' },
  dress: { note: '储存衣物', what: '衣物' },
}
/** The places in a row. */
const ROW = 9

type At = { in: 'store' | 'pack'; i: number } | { in: 'worn'; place: WearPlace }

/** The cupboard, the fridge or the wardrobe beside the pack: one picked, or dragged, goes from the one to the other. Of the pack only what is kept there is shown. (With the wardrobe, what is worn too; a changing room keeps nothing.) */
export function StoreDialog({ fixture, own, play, shows, ask, pictureOf }: PanelProps) {
  const slots = (shows as StoreShows | undefined)?.slots ?? []
  const isWardrobe = fixture.does === 'dress'
  const [at, setAt] = useState<At | null>(null)
  const kind = at?.in === 'worn' ? own.worn[at.place] : undefined
  const stack: Stack | null = !at ? null : at.in === 'worn' ? (kind ? { kind, n: 1 } : null) : ((at.in === 'store' ? slots : own.pack)[at.i] ?? null)
  const gear = stack && gearOf(stack.kind)
  const { note, what } = KEEPS[fixture.does!]
  const isIts = (k: GearKind) => gearOf(k).is === (isWardrobe ? 'clothing' : 'food')
  const keeps = (k: GearKind) => slots.length > 0 && isIts(k)
  const isKept = !!stack && keeps(stack.kind)
  const drag = usePackDrag(pictureOf, {
    kindAt: (place) => {
      const i = storeIndexOf(place)
      return i === null ? kindAt(own, place) : slots[i]?.kind
    },
    goalOf(from, over) {
      if (over === null || over === from) return null
      const toStore = storeIndexOf(over) !== null
      if (storeIndexOf(from) !== null) return toStore || typeof over === 'number' ? (over as Goal) : null
      if (!toStore) return goalOf(own, from, over)
      return typeof from === 'number' && own.pack[from] && keeps(own.pack[from].kind) ? (over as Goal) : null
    },
    onDrop(from: Place, to: Goal) {
      const [taken, put] = [storeIndexOf(from), storeIndexOf(to)]
      setAt(null)
      if (taken !== null) return put === null ? ask({ take: taken, to }) : ask({ move: taken, to: put })
      if (put !== null) return ask({ put: from, to: put })
      if (typeof from !== 'number') return play.undress(from as WearPlace, to as number)
      if (typeof to === 'number') play.moveGear(from, to)
      else play.wear(from)
    },
  })
  // What of the pack goes in here, then so many of its empty places as end the row, for what is taken out.
  const places = (pack: Pack, isShown: (s: Stack | null) => boolean) => pack.flatMap((s, i) => (isShown(s) ? [i] : []))
  const its = places(own.pack, (s) => !!s && isIts(s.kind))
  const packPlaces = [...its, ...places(own.pack, (s) => !s).slice(0, ROW - (its.length % ROW))]
  const grid = (title: string, name: 'store' | 'pack', pack: Pack, shown: number[], none: string) => (
    <section className="flex min-w-0 flex-col gap-1.5">
      {name === 'pack' && <h3 className="text-muted-foreground text-[13px] leading-4">{title}</h3>}
      <GlassButtonGroup size="lg" aria-label={title} className="relative grid h-auto min-h-12 w-full shrink-0 grid-cols-9 gap-0 overflow-hidden">
        {shown.every((i) => !pack[i]) && <span className="text-muted-foreground pointer-events-none absolute inset-0 z-10 grid place-items-center text-[14px]">{none}</span>}
        {shown.map((i) => {
          const s = pack[i]
          const place: Place = name === 'store' ? `store${i}` : i
          return <Slot key={i} {...{ stack: s, i, place, pictureOf }} isNumbered={false} isOn={!!s && at?.in === name && at.i === i} isDragged={drag.from === place} isUnder={drag.under === place} onPick={() => setAt({ in: name, i })} />
        })}
      </GlassButtonGroup>
    </section>
  )
  return (
    <GlassDialogContent className={PANEL}>
      <DialogHead title={fixture.name} note={slots.length > 0 && <p className="text-muted-foreground text-[13px]">{note}</p>} />
      {drag.dragged}
      <div className={cn('grid gap-3 landscape-phone:gap-2', isWardrobe && 'sm:grid-cols-[1fr_12rem] landscape-phone:grid-cols-[1fr_12rem]')}>
        <div className="grid min-w-0 content-start gap-3 landscape-phone:gap-2">
          {slots.length > 0 && grid(fixture.name ?? '', 'store', slots, [...slots.keys()], '空')}
          {grid('背包', 'pack', own.pack, packPlaces, `无${what}`)}
        </div>
        {isWardrobe && <WornSlots play={play} worn={own.worn} on={at?.in === 'worn' ? at.place : null} pictureOf={pictureOf} onPick={(place) => setAt({ in: 'worn', place })} drag={drag} />}
      </div>
      <div className="flex min-h-28 flex-col gap-3 landscape-phone:min-h-16 landscape-phone:gap-2">
        {at && stack && gear && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[17px] leading-6 font-semibold">{gear.name}</span>
              <div className="flex gap-2">
                {at.in === 'worn' && <GlassButton size="md" onClick={() => play.undress(at.place)}>脱下</GlassButton>}
                {at.in === 'pack' && gear.is === 'clothing' && <GlassButton size="md" onClick={() => play.wear(at.i)}>穿上</GlassButton>}
                {at.in === 'store' && <Do onDo={() => ask({ take: at.i })}>取出</Do>}
                {at.in === 'pack' && isKept && <Do onDo={() => ask({ put: at.i })}>存入</Do>}
              </div>
            </div>
            <Facts stack={stack} />
          </>
        )}
      </div>
    </GlassDialogContent>
  )
}

const Do = ({ onDo, isOff, children }: { onDo: () => void; isOff?: boolean; children: ReactNode }) => (
  <GlassButton size="md" material="tinted" className={ACCENT} disabled={isOff} onClick={onDo}>
    {children}
  </GlassButton>
)

/** The dishes there are, those there is enough for first; one picked shows what it takes and what it is good for. */
export function CookDialog({ fixture, shows, ask, pictureOf }: PanelProps) {
  const { has = {}, made } = (shows as CookShows | undefined) ?? {}
  const isReady = ({ needs }: (typeof RECIPES)[number]) => (Object.entries(needs) as [GearKind, number][]).every(([k, n]) => (has[k] ?? 0) >= n)
  // (In the order they were in as it was opened: none jumps away under the finger.)
  const [order, setOrder] = useState<readonly (typeof RECIPES)[number][] | null>(null)
  useEffect(() => {
    if (shows && !order) setOrder([...RECIPES].sort((a, b) => +isReady(b) - +isReady(a)))
  }, [shows, order])
  const [id, setId] = useState<string | null>(null)
  const recipe = (order ?? []).find((r) => r.id === id) ?? order?.[0]
  useEffect(() => {
    if (made) notify(`已完成${gearOf(made).name}`)
  }, [shows])
  return (
    <GlassDialogContent className={PANEL}>
      <DialogHead title={fixture.name} />
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr] landscape-phone:grid-cols-[1fr_1fr] landscape-phone:gap-3">
        <div role="group" aria-label="菜品" className="grid max-h-[34dvh] auto-rows-min grid-cols-2 gap-2 overflow-y-auto sm:max-h-[56dvh] sm:grid-cols-1 landscape-phone:max-h-[calc(100dvh-6.5rem)] landscape-phone:grid-cols-1">
          {(order ?? []).map((r) => (
            <GlassButton key={r.id} size="lg" aria-pressed={r === recipe} className={cn('min-w-0 shrink-0 justify-start gap-2 !pr-3 !pl-1.5', r === recipe && CHOSEN)} onClick={() => setId(r.id)}>
              <Picture src={pictureOf(r.makes)} className={cn('size-9', !isReady(r) && 'grayscale')} />
              <span className="truncate">{gearOf(r.makes).name}</span>
            </GlassButton>
          ))}
        </div>
        {recipe && (
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[17px] leading-6 font-semibold">{gearOf(recipe.makes).name}</span>
              <Do isOff={!isReady(recipe)} onDo={() => ask({ make: recipe.id })}>烹饪</Do>
            </div>
            <ul aria-label="食材" className="flex flex-wrap gap-x-4 gap-y-1.5">
              {(Object.entries(recipe.needs) as [GearKind, number][]).map(([k, n]) => (
                <li key={k} className="flex items-center gap-1.5 text-[15px] tabular-nums">
                  <Picture src={pictureOf(k)} className="size-7" />
                  {gearOf(k).name}
                  <span className={cn((has[k] ?? 0) < n && 'text-destructive')}>
                    {has[k] ?? 0}/{n}
                  </span>
                </li>
              ))}
            </ul>
            <Facts stack={newStack(recipe.makes, Date.now(), recipe.n)} className="sm:grid-cols-3 landscape-phone:grid-cols-3" />
          </div>
        )}
      </div>
    </GlassDialogContent>
  )
}

/** The bed: slept in at once, and up again. */
export function Rest({ shows, play }: PanelProps) {
  const isRested = !!(shows as SleepShows | undefined)?.isRested
  useEffect(() => {
    if (isRested) play.wake(), notify('体力已完全恢复')
  }, [shows, isRested, play])
  return null
}
