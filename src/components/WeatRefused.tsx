import { useEffect, useState } from 'react'
import { Location01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { ACCENT } from '@/components/accent'
import { GlassButton, GlassDialog, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/kit'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { leavingPage } from '@/shared/keepPage'
import { PLAN } from '@/weat/downtown'
import { onAllowed, stepsToAllow } from '@/weat/spot'
import { CONTROL, NOTE, PANEL_SMALL } from '@/weat/style'

/** How long the pin stays at a place (ms); and at how many it is at once for whoever wants nothing to move. */
const STAY_MS = 1100
const PLACES_STILL = 6

/** Told to a new player who does not let the page know where they are: that they come in anywhere downtown, and how to let it after all. Closed only by a choice. `onAllowed`: they have let it, while this is open. */
export function RefusedDialog({ open, onAllowed: onLet, onEnter }: { open: boolean; onAllowed: () => void; onEnter: () => void }) {
  useEffect(() => (open ? onAllowed(onLet) : undefined), [open, onLet])
  return (
    <GlassDialog alert open={open}>
      <GlassDialogContent className={cn(PANEL_SMALL, 'landscape-phone:w-[min(94vw,680px)] landscape-phone:max-w-none landscape-phone:grid-cols-[auto_1fr] landscape-phone:gap-5')}>
        {open && <Plan />}
        <div className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-col gap-1.5">
            <GlassDialogTitle>{t('weat.refused.title')}</GlassDialogTitle>
            <GlassDialogDescription className="text-[15px] leading-6 text-foreground">{t('weat.refused.text')}</GlassDialogDescription>
            {open && <p className={NOTE}>{t('weat.refused.allow', { steps: stepsToAllow() })}</p>}
          </div>
          <GlassDialogFooter className="mt-auto">
            {/* (Refreshed, the page may ask once more, or has heard of what was changed in the settings.) */}
            <GlassButton size="md" onClick={() => (leavingPage(), location.reload())}>
              {t('weat.refused.askAgain')}
            </GlassButton>
            <GlassButton size="md" material="tinted" className={ACCENT} onClick={onEnter}>
              {t('weat.refused.enter')}
            </GlassButton>
          </GlassDialogFooter>
        </div>
      </GlassDialogContent>
    </GlassDialog>
  )
}

/** Downtown from straight above, and a pin on it now here, now there. */
function Plan() {
  const { src, names, places } = PLAN
  const [at, setAt] = useState(0)
  const [isStill] = useState(() => matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    if (isStill) return
    const timer = setInterval(() => setAt((was) => (was + 1) % places.length), STAY_MS)
    return () => clearInterval(timer)
  }, [isStill, places])
  const put = (x: number, y: number) => ({ left: `${x * 100}%`, top: `${y * 100}%` })
  return (
    <div role="img" aria-label={t('weat.refused.plan')} className={cn('relative aspect-square w-full overflow-hidden landscape-phone:w-[calc(100dvh-3rem)]', CONTROL)}>
      <img src={src} width={1024} height={1024} alt="" draggable={false} className="size-full" />
      {names.map(([name, x, y]) => (
        <span
          key={name}
          style={put(x, y)}
          className="absolute w-17 text-balance -translate-x-1/2 -translate-y-1/2 text-center text-[11px] leading-[13px] font-semibold text-foreground [-webkit-text-stroke:3px_var(--popover)] [paint-order:stroke_fill]"
        >
          {name}
        </span>
      ))}
      {(isStill ? places.slice(0, PLACES_STILL) : [places[at]]).map(([x, y]) => (
        <span key={`${x} ${y}`} style={put(x, y)} className="absolute -translate-x-1/2 -translate-y-full">
          <HugeiconsIcon icon={Location01Icon} className="size-9 animate-in fade-in slide-in-from-top-4 text-popover duration-300 ease-out motion-reduce:animate-none [&_path:first-child]:fill-highlight [&_path:last-child]:fill-current" />
        </span>
      ))}
      <span className="absolute right-1 bottom-1 rounded-lg bg-popover px-1.5 py-0.5 text-[10px] leading-3 text-popover-foreground">© OpenStreetMap contributors</span>
    </div>
  )
}
