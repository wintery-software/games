import { Fragment, type ReactNode, useEffect, useState } from 'react'
import { cn } from 'cn'

import { ACCENT, CHOSEN } from '@/components/accent'
import { DialogHead } from '@/components/DialogHead'
import { GlassButton, GlassButtonGroup, GlassDialogContent } from '@/components/kit'
import { notify } from '@/components/status'
import { useNews } from '@/components/useNews'
import { GearName } from '@/components/WeatGearName'
import { AffixList, AffixName, Facts, goalOf, kindAt, Picture, Slot, storeIndexOf, usePackDrag, WeightSwitch, WornSlots, wornStack, type Goal, type Place } from '@/components/WeatPack'
import { PLACES } from '@/components/weatPlace'
import { useSettings } from '@/components/useSettings'
import type { PanelProps } from '@/components/WeatRoom'
import { t } from '@/i18n'
import { affixFrom } from '@/weat/affixes'
import type { WearPlace } from '@/weat/clothes'
import { type GearKind, gearIn, newStack, type Pack, type Stack } from '@/weat/gear'
import { isKeptIn, type CookShows, type StoreKind, type StoreShows } from '@/weat/home'
import { RECIPES } from '@/weat/recipes'
import { gearName, thingName } from '@/weat/say'
import { NAME, NOTE, PANEL, WHOLE } from '@/weat/style'

// The panels of the things at home (weat/home.ts): where things are kept, the stove and the bed.

/** The places in a row. */
const ROW = 9

type At = { in: 'store' | 'pack'; i: number } | { in: 'worn'; place: WearPlace }

/** The cupboard, the fridge or the wardrobe beside the pack: one picked, or dragged, goes from the one to the other. Of the pack only what is kept there is shown. (With the wardrobe, what is worn too; a changing room keeps nothing.) */
export function StoreDialog({ fixture, own, play, shows, ask, pictureOf }: PanelProps) {
  const slots = (shows as StoreShows | undefined)?.slots ?? []
  const [{ isWeightShown }] = useSettings()
  const isWardrobe = fixture.does === 'dress'
  const [at, setAt] = useState<At | null>(null)
  const kind = at?.in === 'worn' ? own.worn[at.place] : undefined
  const stack: Stack | null = !at ? null : at.in === 'worn' ? (kind ? wornStack(kind, own.wornLeft?.[at.place]) : null) : ((at.in === 'store' ? slots : own.pack)[at.i] ?? null)
  const gear = stack && gearIn(stack)
  const isFridge = fixture.does === 'fridge'
  const isIts = (k: GearKind) => isKeptIn(fixture.does as StoreKind, k)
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
    onDrop(from: Place, to: Goal, others: readonly Place[] = []) {
      const [taken, put] = [storeIndexOf(from), storeIndexOf(to)]
      setAt(null)
      if (taken !== null) return put === null ? ask({ take: taken, to }) : ask({ move: taken, to: put })
      if (put !== null) {
        ask({ put: from, to: put })
        for (const i of others) if (typeof i === 'number' && own.pack[i] && keeps(own.pack[i].kind)) ask({ put: i })
        return
      }
      if (typeof from !== 'number') return play.undress(from as WearPlace, to as number)
      if (typeof to === 'number') play.moveGear(from, to)
      else play.wear(from)
    },
  })
  // What of the pack goes in here, then so many of its empty places as end the row, for what is taken out.
  const places = (pack: Pack, isShown: (s: Stack | null) => boolean) => pack.flatMap((s, i) => (isShown(s) ? [i] : []))
  const its = places(own.pack, (s) => !!s && isIts(s.kind))
  const packPlaces = [...its, ...places(own.pack, (s) => !s).slice(0, ROW - (its.length % ROW))]
  const grid = (title: string, name: 'store' | 'pack', pack: Pack, shown: number[]) => (
    <section className="flex min-w-0 flex-col gap-1.5">
      {name === 'pack' && <h3 className={NOTE}>{title}</h3>}
      <GlassButtonGroup size="lg" aria-label={title} className={cn(PLACES, 'h-auto min-h-12 w-full shrink-0')}>
        {shown.map((i) => {
          const s = pack[i]
          const place: Place = name === 'store' ? `store${i}` : i
          return <Slot key={i} {...{ stack: s, i, place, pictureOf }} isNumbered={false} isWeighed={isWeightShown} isOn={!!s && at?.in === name && at.i === i} drag={drag} isInFridge={isFridge && name === 'store'} onPick={() => setAt({ in: name, i })} />
        })}
      </GlassButtonGroup>
    </section>
  )
  return (
    <GlassDialogContent className={PANEL}>
      <DialogHead title={thingName(fixture)}>
        <WeightSwitch />
      </DialogHead>
      {drag.dragged}
      <div className={cn('grid gap-3 landscape-phone:gap-2', isWardrobe && 'sm:grid-cols-[1fr_12rem] landscape-phone:grid-cols-[1fr_12rem]')}>
        <div className="grid min-w-0 content-start gap-3 landscape-phone:gap-2">
          {slots.length > 0 && grid(thingName(fixture), 'store', slots, [...slots.keys()])}
          {grid(t('weat.pack.title'), 'pack', own.pack, packPlaces)}
        </div>
        {isWardrobe && <WornSlots play={play} worn={own.worn} left={own.wornLeft} on={at?.in === 'worn' ? at.place : null} isWeighed={isWeightShown} pictureOf={pictureOf} onPick={(place) => setAt({ in: 'worn', place })} drag={drag} />}
      </div>
      <div className="flex min-h-28 flex-col gap-3 landscape-phone:min-h-16 landscape-phone:gap-2">
        {at && stack && gear && (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className={NAME}>
                <GearName stack={stack} />
              </span>
              <div className="flex gap-2">
                {at.in === 'worn' && <GlassButton size="md" onClick={() => play.undress(at.place)}>{t('weat.pack.takeOff')}</GlassButton>}
                {at.in === 'pack' && gear.is === 'clothing' && <GlassButton size="md" onClick={() => play.wear(at.i)}>{t('weat.pack.putOn')}</GlassButton>}
                {at.in === 'store' && <Do onDo={() => ask({ take: at.i })}>{t('weat.store.takeOut')}</Do>}
                {at.in === 'pack' && isKept && <Do onDo={() => ask({ put: at.i })}>{t('weat.store.putIn')}</Do>}
              </div>
            </div>
            <Facts stack={stack} isInFridge={isFridge && at.in === 'store'} />
          </>
        )}
      </div>
    </GlassDialogContent>
  )
}

export const Do = ({ onDo, isOff, children }: { onDo: () => void; isOff?: boolean; children: ReactNode }) => (
  <GlassButton size="md" material="tinted" className={ACCENT} disabled={isOff} onClick={onDo}>
    {children}
  </GlassButton>
)

/** The dishes there are, those there is enough for first; one picked shows what it takes and what it is good for. */
export function CookDialog({ fixture, shows, ask, pictureOf }: PanelProps) {
  const { has = {}, made, q, affixes = [] } = (shows as CookShows | undefined) ?? {}
  const isReady = ({ needs }: (typeof RECIPES)[number]) => (Object.entries(needs) as [GearKind, number][]).every(([k, n]) => (has[k] ?? 0) >= n)
  // (In the order they were in as it was opened: none jumps away under the finger.)
  const [order, setOrder] = useState<readonly (typeof RECIPES)[number][] | null>(null)
  useEffect(() => {
    if (shows && !order) setOrder([...RECIPES].sort((a, b) => +isReady(b) - +isReady(a)))
  }, [shows, order])
  const [id, setId] = useState<string | null>(null)
  const recipe = (order ?? []).find((r) => r.id === id) ?? order?.[0]
  useNews(shows, () => made && notify(t.rich('weat.cook.made', { dish: <GearName stack={{ kind: made, q }} />, affixes: <>{affixes.map((a, i) => <Fragment key={a.id}>{i > 0 && t('shared.list.comma')}<AffixName {...a} /></Fragment>)}</> })))
  return (
    <GlassDialogContent className={PANEL}>
      <DialogHead title={thingName(fixture)} />
      <div className="grid gap-4 sm:grid-cols-[1fr_1fr] landscape-phone:grid-cols-[1fr_1fr] landscape-phone:gap-3">
        <div role="group" aria-label={t('weat.cook.dishes')} className="grid max-h-[34dvh] auto-rows-min grid-cols-2 gap-2 overflow-y-auto sm:max-h-[56dvh] sm:grid-cols-1 landscape-phone:max-h-[calc(100dvh-6.5rem)] landscape-phone:grid-cols-1">
          {(order ?? []).map((r) => (
            <GlassButton key={r.id} size="lg" aria-pressed={r === recipe} className={cn('!h-auto min-h-12 min-w-0 shrink-0 justify-start gap-2 py-1 !pr-3 !pl-1.5', r === recipe && CHOSEN)} onClick={() => setId(r.id)}>
              <Picture src={pictureOf(r.makes)} className={cn('size-9', !isReady(r) && 'grayscale')} />
              <span className={cn(WHOLE, 'text-left leading-5')}>{gearName(r.makes)}</span>
            </GlassButton>
          ))}
        </div>
        {recipe && (
          <div className="flex min-w-0 flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <span className={NAME}>{gearName(recipe.makes)}</span>
              <Do isOff={!isReady(recipe)} onDo={() => ask({ make: recipe.id })}>{t('weat.cook.cook')}</Do>
            </div>
            <ul aria-label={t('weat.cook.ingredients')} className="flex flex-wrap gap-x-4 gap-y-1.5">
              {(Object.entries(recipe.needs) as [GearKind, number][]).map(([k, n]) => (
                <li key={k} className="flex items-center gap-1.5 text-[15px] tabular-nums">
                  <Picture src={pictureOf(k)} className="size-7" />
                  {gearName(k)}
                  <span className={cn((has[k] ?? 0) < n && 'text-destructive')}>
                    {has[k] ?? 0}/{n}
                  </span>
                </li>
              ))}
            </ul>
            <Facts stack={newStack(recipe.makes, Date.now(), recipe.n)} className="sm:grid-cols-3 landscape-phone:grid-cols-3" />
            <AffixList affixes={[{ id: affixFrom(recipe.main)! }]} className="grid-cols-1!" />
          </div>
        )}
      </div>
    </GlassDialogContent>
  )
}
