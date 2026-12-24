import { useState } from 'react'
import { cn } from 'cn'

import { ACCENT, CHOSEN } from '@/components/accent'
import { DialogHead } from '@/components/DialogHead'
import { GlassButton, GlassDialogContent } from '@/components/kit'
import { notify } from '@/components/status'
import { useNews } from '@/components/useNews'
import { AffixRule } from '@/components/WeatDetails'
import { GearName } from '@/components/WeatGearName'
import { AffixDoes, AffixTitle, FactGrid, factsOf, Picture } from '@/components/WeatPack'
import type { PanelProps } from '@/components/WeatRoom'
import { t } from '@/i18n'
import { affixesMost } from '@/weat/affixes'
import { AFFIX_COST, canForge, lookOf, partsIn, scrapOf, type ForgeAsk, type ForgeShows } from '@/weat/forge'
import { gearOf } from '@/weat/gear'
import { thingName } from '@/weat/say'
import { BODY, NAME, NOTE, PANEL, WHOLE } from '@/weat/style'

/** The workbench at home (weat/forge.ts): the weapons in the pack, and of one picked its numbers, with how much of each its affixes have done, and its affixes, those it has and those there is room for, each with what it costs in parts of those there are. What may come of one is not told (the user's choice, 2026-12-23): it is there to be found out. */
export function ForgeDialog({ fixture, own, shows, ask, pictureOf }: PanelProps) {
  const came = (shows ?? {}) as ForgeShows
  const slots = own.pack.flatMap((s, i) => (canForge(s) ? [i] : []))
  const [picked, setPicked] = useState(own.hand)
  const slot = slots.includes(picked) ? picked : slots[0]
  const stack = own.pack[slot]
  /** Asked to be taken apart, as it was then: pressed once more, it is. */
  const [scraps, setScraps] = useState<string | null>(null)
  useNews(shows, () => came.parts && notify(t('weat.forge.partsMore', { n: came.parts })))

  const parts = partsIn(own.pack)
  const look = stack ? lookOf(stack) : ''
  const { is } = stack ? gearOf(stack.kind) : { is: 'weapon' as const }
  const affixes = stack?.affixes ?? []
  const asks = (what: Pick<ForgeAsk, 'do'> & { nth?: number }) => (setScraps(null), ask({ slot, look, ...what }))
  const isSure = scraps === `${slot} ${look}`
  return (
    <GlassDialogContent className={PANEL}>
      <DialogHead title={thingName(fixture)}>
        <span className={cn(NOTE, 'flex items-center gap-1.5')}>
          <Picture src={pictureOf('parts')} className="size-6" />
          {t.rich('weat.forge.partsNow', { n: parts })}
        </span>
      </DialogHead>
      {!stack && <p className={cn(BODY, 'text-muted-foreground')}>{t('weat.forge.noWeapons')}</p>}
      {stack && (
        <div className="grid gap-4 sm:grid-cols-[2fr_3fr] landscape-phone:grid-cols-[2fr_3fr] landscape-phone:gap-3">
          <div role="group" aria-label={t('weat.forge.weapons')} className="grid max-h-[26dvh] auto-rows-min grid-cols-2 gap-2 overflow-y-auto sm:max-h-[56dvh] sm:grid-cols-1 landscape-phone:max-h-[calc(100dvh-6.5rem)] landscape-phone:grid-cols-1">
            {slots.map((i) => (
              <GlassButton key={i} size="lg" aria-pressed={i === slot} className={cn('!h-auto min-h-12 min-w-0 shrink-0 justify-start gap-2 py-1 !pr-3 !pl-1.5', i === slot && CHOSEN)} onClick={() => (setPicked(i), setScraps(null))}>
                <Picture src={pictureOf(own.pack[i]!.kind)} className="size-9" />
                <span className={cn(WHOLE, 'text-left leading-5')}><GearName stack={own.pack[i]!} isPlain={i === slot} /></span>
              </GlassButton>
            ))}
          </div>
          <div className="flex min-w-0 flex-col gap-3 landscape-phone:gap-2">
            <div className="flex items-center gap-3">
              <span className={cn(NAME, 'mr-auto')}>
                <GearName stack={stack} />
              </span>
              <span aria-label={t('weat.forge.partsMore', { n: scrapOf(stack) })} className={cn(BODY, 'flex shrink-0 items-center gap-1.5 tabular-nums')}>
                <Picture src={pictureOf('parts')} className="size-6" />+{scrapOf(stack)}
              </span>
              <GlassButton size="md" className="text-destructive" onClick={() => (isSure ? asks({ do: 'scrap' }) : setScraps(`${slot} ${look}`))}>
                {t(isSure ? 'weat.forge.scrapSure' : 'weat.forge.scrap')}
              </GlassButton>
            </div>
            <FactGrid facts={factsOf(stack)} className="gap-x-2 whitespace-nowrap" />
            <AffixRule />
            <ol aria-label={t('weat.pack.affixes')} className="flex flex-col gap-3 landscape-phone:gap-2">
              {AFFIX_COST.slice(0, affixesMost(is, stack.q)).map((cost, i) => {
                const affix = affixes[i]
                const isNext = i === affixes.length
                return (
                  <li key={affix ? `${i} ${affix.id} ${affix.by}` : i} className={cn(BODY, 'flex flex-wrap items-center gap-x-3 max-sm:gap-x-2', i === came.nth && affix?.id === came.affix?.id && 'animate-in duration-300 fade-in-0 zoom-in-95')}>
                    <span className="mr-auto min-w-0 leading-5">{affix ? <AffixTitle {...affix} /> : <span className={cn(!isNext && 'text-muted-foreground')}>{t('weat.forge.random')}</span>}</span>
                    <span aria-label={t('weat.forge.partsHave', { n: parts, cost })} className={cn('flex shrink-0 items-center gap-1.5 tabular-nums max-sm:gap-1', parts < cost && 'text-destructive')}>
                      <Picture src={pictureOf('parts')} className="size-6" />
                      {parts}/{cost}
                    </span>
                    <GlassButton size="md" material={isNext ? 'tinted' : undefined} className={cn('shrink-0', isNext && ACCENT)} disabled={parts < cost || i > affixes.length} onClick={() => asks(affix ? { do: 'reset', nth: i } : { do: 'add' })}>
                      {t(affix ? 'weat.forge.reset' : 'weat.forge.add')}
                    </GlassButton>
                    {affix && <AffixDoes {...affix} stack={stack} className="basis-full flex-wrap gap-x-3 leading-5" />}
                  </li>
                )
              })}
            </ol>
          </div>
        </div>
      )}
    </GlassDialogContent>
  )
}
