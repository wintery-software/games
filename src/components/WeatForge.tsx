import { useState } from 'react'
import { cn } from 'cn'

import { ACCENT, CHOSEN } from '@/components/accent'
import { DialogHead } from '@/components/DialogHead'
import { GlassButton, GlassDialogContent, Tip } from '@/components/kit'
import { notify } from '@/components/status'
import { useNews } from '@/components/useNews'
import { AffixRule, Details } from '@/components/WeatDetails'
import { GearName } from '@/components/WeatGearName'
import { AffixDoes, AffixTitle, FactGrid, factsOf, Picture } from '@/components/WeatPack'
import type { PanelProps } from '@/components/WeatRoom'
import { QUALITY_TEXT } from '@/components/weatQuality'
import { t } from '@/i18n'
import { affixesMost } from '@/weat/affixes'
import { AFFIX_COST, benchCost, benchGives, canForge, chanceOf, lookOf, oddsParts, partsFor, partsIn, scrapOf, type Odd, type ForgeAsk, type ForgeShows } from '@/weat/forge'
import { gearOf } from '@/weat/gear'
import { QUALITIES, type Quality } from '@/weat/quality'
import { attributeName, qualityWord, stackName, thingName } from '@/weat/say'
import { BETTER, BODY, NAME, NOTE, PANEL, WHOLE, WORSE } from '@/weat/style'

const percent = (v: number) => `${Math.round(v * 100)}%`
const share = (v: number) => `${v < 0 ? '−' : '+'}${percent(Math.abs(v))}`

/**
 * The workbench at home (weat/forge.ts): how good it is, and what makes it better; the weapons in the pack, and of one
 * picked its numbers, with how much of each its affixes have done; the parts there are, of which quality is used, and
 * what all of it adds to the chance; and its affixes, those it has and those there is room for, each with that chance
 * and what it costs. What may come of one is not told (the user's choice, 2026-12-23): it is there to be found out.
 */
export function ForgeDialog({ fixture, own, shows, ask, pictureOf }: PanelProps) {
  const came = shows as ForgeShows | undefined
  const slots = own.pack.flatMap((s, i) => (canForge(s) ? [i] : []))
  const [picked, setPicked] = useState(own.hand)
  const slot = slots.includes(picked) ? picked : slots[0]
  const stack = own.pack[slot]
  /** Asked to be taken apart, as it was then: pressed once more, it is. */
  const [scraps, setScraps] = useState<string | null>(null)
  const [chosen, setChosen] = useState<Quality | null>(null)
  const look = stack ? lookOf(stack) : ''
  const { is } = stack ? gearOf(stack.kind) : { is: 'weapon' as const }
  const affixes = stack?.affixes ?? []
  useNews(shows, () => {
    if (came?.parts) notify(`${stackName({ kind: 'parts', q: came.q })} +${came.parts}`)
    if (came?.hasFailed) notify(t(affixes[came.nth!] ? 'weat.forge.resetFailed' : 'weat.forge.addFailed'))
  })

  const all = partsIn(own.pack)
  /** The parts used: those chosen, while there are any. */
  const q = chosen !== null && partsIn(own.pack, chosen) ? chosen : partsFor(own.pack, AFFIX_COST[Math.min(affixes.length, AFFIX_COST.length - 1)])
  const parts = partsIn(own.pack, q)
  const odds = came && { points: own.points, bench: came.bench, parts: q, luck: came.luck }
  const upgrade = came ? benchCost(came.bench) : null
  const asks = (what: { do: 'scrap' } | { do: 'add' | 'reset'; nth?: number; parts: Quality; chance: number }) => (setScraps(null), ask({ slot, look, ...what } as ForgeAsk))
  const name = thingName(fixture)
  const levelled = (n: number) => t('weat.forge.level', { thing: name, n })
  const isSure = scraps === `${slot} ${look}`
  return (
    <GlassDialogContent className={PANEL}>
      <DialogHead title={<span className="block whitespace-normal tabular-nums">{came ? levelled(came.bench) : name}</span>}>
        {came && upgrade !== null && (
          <>
            <Cost has={all} cost={upgrade} picture={pictureOf('parts')} />
            <Tip content={<Details name={levelled(came.bench + 1)} facts={[[t('weat.fact.forgeChance'), `${share(benchGives(came.bench))} → ${share(benchGives(came.bench + 1))}`]]} />}>
              <GlassButton size="md" className="shrink-0" disabled={all < upgrade} onClick={() => ask({ do: 'bench', bench: came.bench } satisfies ForgeAsk)}>
                {t('weat.forge.improve')}
              </GlassButton>
            </Tip>
          </>
        )}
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
            {all > 0 && (
              <div role="group" aria-label={t('weat.forge.parts')} className="flex flex-wrap gap-2">
                {QUALITIES.filter((of) => partsIn(own.pack, of)).map((of) => (
                  <GlassButton key={of} size="md" aria-pressed={of === q} className={cn('gap-1.5 !px-3 tabular-nums', of === q && CHOSEN)} onClick={() => setChosen(of)}>
                    <span className={of === q ? undefined : QUALITY_TEXT[of]}>{qualityWord('material', of)}</span>
                    {partsIn(own.pack, of)}
                  </GlassButton>
                ))}
              </div>
            )}
            {odds && (
              <dl aria-label={t('weat.fact.forgeChance')} className={cn(NOTE, 'flex flex-wrap gap-x-4 gap-y-1')}>
                {oddsParts(odds).map(([of, by]) => (
                  <div key={of} className="flex gap-1.5 whitespace-nowrap">
                    <dt>{oddName(of)}</dt>
                    <dd className={by ? (by > 0 ? BETTER : WORSE) : 'text-foreground'}>{share(by)}</dd>
                  </div>
                ))}
              </dl>
            )}
            <ol aria-label={t('weat.pack.affixes')} className="flex flex-col gap-3 landscape-phone:gap-2">
              {AFFIX_COST.slice(0, affixesMost(is, stack.q)).map((cost, i) => {
                const affix = affixes[i]
                const isNext = i === affixes.length
                const chance = odds && chanceOf(i, odds)
                return (
                  <li key={affix ? `${i} ${affix.id} ${affix.by}` : i} className={cn(BODY, 'flex flex-wrap items-center gap-x-3 max-sm:gap-x-2', affix && i === came?.nth && affix.id === came.affix?.id && 'animate-in duration-300 fade-in-0 zoom-in-95')}>
                    <span className="mr-auto min-w-0 leading-5">{affix ? <AffixTitle {...affix} /> : <span className={cn(!isNext && 'text-muted-foreground')}>{t('weat.forge.random')}</span>}</span>
                    {chance !== undefined && (
                      <span aria-label={t('weat.forge.chance', { chance: percent(chance) })} className="shrink-0 font-medium tabular-nums">
                        {percent(chance)}
                      </span>
                    )}
                    <Cost has={parts} cost={cost} picture={pictureOf('parts')} />
                    <GlassButton size="md" material={isNext ? 'tinted' : undefined} className={cn('shrink-0', isNext && ACCENT)} disabled={chance === undefined || parts < cost || i > affixes.length} onClick={() => asks(affix ? { do: 'reset', nth: i, parts: q, chance: chance! } : { do: 'add', parts: q, chance: chance! })}>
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

/** What adds to the chance. */
const oddName = (of: Odd) => (of === 'craft' ? attributeName(of) : of === 'bench' ? t('weat.thing.workbench') : t(`weat.forge.${of}`))

/** So many parts of those there are; in red, there are too few. */
const Cost = ({ has, cost, picture }: { has: number; cost: number; picture?: string }) => (
  <span aria-label={t('weat.forge.partsHave', { n: has, cost })} className={cn(BODY, 'flex shrink-0 items-center gap-1.5 tabular-nums max-sm:gap-1', has < cost && 'text-destructive')}>
    <Picture src={picture} className="size-6" />
    {has}/{cost}
  </span>
)
