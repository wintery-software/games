import { useEffect, useState } from 'react'

import { cn } from 'cn'
import { ACCENT } from '@/components/accent'
import { GlassButton } from '@/components/kit'
import { go } from '@/components/nav'
import { t, useLocale } from '@/i18n'
import type { PutOut } from '@/weat/net'
import { EDGED } from '@/weat/style'

/** The button is not there until so long after the words (ms): a tap of the game's is not taken for it. */
const DEAD_MS = 1000

const timeText = (ms: number, locale: string) => new Date(ms).toLocaleString(locale, { dateStyle: 'medium', timeStyle: 'short' })

/** The world has the player no more (`why`): they are on another page, or another device, now, or an admin has put them out, or banned them. Told straight over the world as it was left, or, while it was still loading (`isLoading`), in place of that. `onEnter`: they would be back here. */
export function WeatPutOut({ why, isLoading, onEnter }: { why: PutOut; isLoading: boolean; onEnter: () => void }) {
  const [isReady, setIsReady] = useState(false)
  const [isEntering, setIsEntering] = useState(false)
  const locale = useLocale()
  const isBanned = why.code === 'banned'
  useEffect(() => {
    const timer = setTimeout(() => setIsReady(true), DEAD_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <section aria-labelledby="weat-put-out" className={cn('dark fixed inset-0 grid animate-in place-items-center fade-in duration-300', isLoading ? 'z-50 bg-world' : 'z-10 bg-scrim/65')}>
      <div className={cn(EDGED, 'flex flex-col items-center gap-6 px-4 text-center text-foreground')}>
        <h2 id="weat-put-out" role="alert" className="text-[22px] leading-8 font-semibold">
          {why.code === 'replaced' ? t('weat.replaced.title') : t(`weat.putOut.${why.code}`)}
        </h2>
        {isBanned && (
          <dl className="grid max-w-md grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-left text-[15px] leading-6">
            <dt className="text-muted-foreground">{t('weat.putOut.reason')}</dt>
            <dd className="wrap-anywhere">{why.reason}</dd>
            <dt className="text-muted-foreground">{t('weat.putOut.until')}</dt>
            <dd>{why.until === null ? t('weat.putOut.forGood') : timeText(why.until, locale)}</dd>
          </dl>
        )}
        <GlassButton
          size="lg"
          material="tinted"
          className={cn('w-44 [text-shadow:none]', ACCENT, !isReady && 'invisible')}
          disabled={isEntering}
          onClick={() => {
            setIsEntering(true)
            if (isBanned) go('/')
            else onEnter()
          }}
        >
          {t(isBanned ? 'weat.putOut.leave' : 'weat.replaced.enter')}
        </GlassButton>
      </div>
    </section>
  )
}
