import { useEffect, useRef, useState } from 'react'
import { Search01Icon } from '@hugeicons/core-free-icons'
import { cn } from 'cn'

import { Icon } from '@/components/Icon'
import { ACCENT } from '@/components/accent'
import { DialogHead } from '@/components/DialogHead'
import { Disc } from '@/components/Disc'
import { GlassButton, GlassCard, GlassDialogContent } from '@/components/kit'
import { Coins } from '@/components/WeatCoins'
import { Picture, UseRing } from '@/components/WeatPack'
import { GearName } from '@/components/WeatGearName'
import type { Panel, PanelProps } from '@/components/WeatRoom'
import { t } from '@/i18n'
import { billsOf, type Treatment } from '@/weat/medical'
import { effectName } from '@/weat/say'
import type { SearchShown } from '@/weat/siteActs'
import { GROUND, PANEL_SMALL, WHOLE } from '@/weat/style'

// What is done in the places left behind (weat/siteActs.ts), on the screen: a box searched, at the box, while the world
// goes on; and the doctor's bill at the aid station.

const SECOND_MS = 1000
/** What came of a search is told for so long (ms). */
const TOLD_MS = 4000

/** What is done at a thing for so long (`s`), since then (`from`, ms): a ring that goes round, on the thing itself. */
export const TakesTime = ({ name, icon, s, from }: { name: string; icon: typeof Search01Icon; s: number; from: number }) => (
  <div role="progressbar" aria-label={name} className="absolute grid size-12 -translate-1/2 place-items-center">
    <Disc d={48} />
    <Icon icon={icon} className="relative" />
    <UseRing using={{ s, from }} className="[&_circle:first-child]:stroke-foreground/15 [&_circle:last-child]:stroke-highlight" />
  </div>
)

/** How far a search is: a ring that goes round, on the thing itself; over, it asks for what is in the box. */
function Searching({ s, onDone }: { s: number; onDone: () => void }) {
  const [from] = useState(() => performance.now())
  const done = useRef(onDone)
  done.current = onDone
  useEffect(() => {
    const timer = setTimeout(() => done.current(), s * SECOND_MS)
    return () => clearTimeout(timer)
  }, [s])
  return <TakesTime name={t('weat.site.searching')} icon={Search01Icon} s={s} from={from} />
}

/** The box one is at, once it is searched: what came of it. (Its name is over it.) */
function SearchView({ shows, ask, pictureOf }: PanelProps) {
  // (What it showed the last time one was here is no news.)
  const old = useRef(shows)
  const now = shows === old.current ? undefined : (shows as SearchShown | undefined)
  const begun = useRef(0)
  const last = useRef(now)
  if (last.current !== now) (last.current = now), begun.current++
  const [told, setTold] = useState<SearchShown>()
  useEffect(() => {
    if (!now || now.is === 'begun') return
    const timer = setTimeout(() => setTold(now), TOLD_MS)
    return () => clearTimeout(timer)
  }, [now])
  if (!now) return null
  if (now.is === 'begun') return <Searching key={begun.current} s={now.s} onDone={() => ask({ isDone: true })} />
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
function TreatView({ own, ask }: PanelProps) {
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
              <Coins n={coins} />
              <GlassButton size="md" material="tinted" className={ACCENT} aria-label={t('weat.site.treatFor', { what: treatedName(what) })} disabled={own.coins < coins} onClick={() => ask({ what })}>
                {t('weat.site.treat')}
              </GlassButton>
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
