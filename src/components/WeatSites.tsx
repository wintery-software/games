import { useEffect, useRef, useState } from 'react'
import { FirstAidKitIcon } from '@hugeicons/core-free-icons'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { DialogHead } from '@/components/DialogHead'
import { Icon } from '@/components/Icon'
import { GlassButton, GlassCard, GlassDialogContent } from '@/components/kit'
import { Coins } from '@/components/WeatCoins'
import { Picture } from '@/components/WeatPack'
import { GearName } from '@/components/WeatGearName'
import { TimeRing } from '@/components/WeatRing'
import type { Panel, PanelProps } from '@/components/WeatRoom'
import { t } from '@/i18n'
import { billsOf, isSurgery, type Treatment, waitFor } from '@/weat/medical'
import { isGoing } from '@/weat/ring'
import { effectName } from '@/weat/say'
import type { SearchShown } from '@/weat/siteActs'
import { GROUND, NOTE, PANEL_SMALL, WHOLE } from '@/weat/style'

// What is done in the places left behind (weat/siteActs.ts), on the screen: a box searched, at the box, while the world
// goes on; and the doctor's bill at the aid station.

/** What came of a search is told for so long (ms). */
const TOLD_MS = 4000

/** The box one is at, once it is searched: what came of it. (Its name is over it.) */
function SearchView({ shows, pictureOf }: PanelProps) {
  // (What it showed the last time one was here is no news.)
  const old = useRef(shows)
  const now = shows === old.current ? undefined : (shows as SearchShown | undefined)
  const [told, setTold] = useState<SearchShown>()
  useEffect(() => {
    if (!now || now.is === 'begun') return
    const timer = setTimeout(() => setTold(now), TOLD_MS)
    return () => clearTimeout(timer)
  }, [now])
  // (While it goes on, there is its ring at the box: shown.timed in Weat.tsx.)
  if (!now || now.is === 'begun') return null
  return (
    <GlassCard
      className={cn(GROUND, 'absolute left-[max(48px,calc(var(--name,0px)+12px))] flex w-max max-w-56 -translate-y-1/2 flex-col gap-1 !p-3 text-[15px] leading-5 transition-[opacity,visibility] duration-500 ease-out', told === now && 'invisible opacity-0')}
      aria-live="polite"
    >
      {now.is === 'stopped' && <span className="text-destructive">{t('weat.site.broken')}</span>}
      {(now.is === 'empty' || (now.is === 'found' && !now.got.length && !now.isLeft)) && <span className="text-muted-foreground">{t('weat.site.empty')}</span>}
      {now.is === 'found' && (
        <>
          {now.got.map(({ kind, n, q }, i) => (
            <span key={i} className="flex items-center gap-2">
              <Picture src={pictureOf(kind)} className="size-6" />
              <span className={cn(WHOLE, 'flex-1')}>
                <GearName stack={{ kind, q }} />
              </span>
              <span className="tabular-nums">×{n}</span>
            </span>
          ))}
          {now.isLeft && <span className="text-destructive">{t('weat.no.packFull')}</span>}
        </>
      )}
    </GlassCard>
  )
}

const treatedName = (what: Treatment) => (what === 'wounds' ? t('weat.site.wounds') : effectName(what))
function TreatView({ own, play, fixture, timed }: PanelProps) {
  const bills = billsOf(own)
  return (
    <GlassDialogContent className={PANEL_SMALL}>
      <DialogHead title={t('weat.site.treatment')}>
        <Coins n={own.coins} />
      </DialogHead>
      {bills.length ? (
        <ul className="flex flex-col gap-2">
          {bills.map(({ what, coins }) => (
            <li key={what} className="flex min-h-10 items-center gap-3 text-[15px]">
              <span className="flex-1 font-medium">{treatedName(what)}</span>
              {isSurgery(what) && <span className={NOTE}>{t('weat.unit.minutes', { n: waitFor(what) })}</span>}
              <Coins n={coins} />
              {timed?.does === 'treat' && timed.what === what ? (
                <TimeRing time={timed} label={t('weat.site.treatFor', { what: treatedName(what) })} className="grid w-16 place-items-center">
                  <Icon icon={FirstAidKitIcon} />
                </TimeRing>
              ) : (
                <GlassButton size="md" material="tinted" className={cn(ACCENT, 'min-w-16')} aria-label={t('weat.site.treatFor', { what: treatedName(what) })} disabled={own.coins < coins || isGoing(timed)} onClick={() => play.treat(fixture.id, what)}>
                  {t(isSurgery(what) ? 'weat.site.surgery' : 'weat.site.treat')}
                </GlassButton>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-muted-foreground text-[15px]">{t('weat.site.noTreatment')}</p>
      )}
    </GlassDialogContent>
  )
}

export const SITE_PANELS: Record<string, Panel> = {
  search: { is: 'beside', View: SearchView },
  treat: { is: 'dialog', View: TreatView },
}
