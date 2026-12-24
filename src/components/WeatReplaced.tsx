import { useEffect, useState } from 'react'

import { cn } from 'cn'
import { ACCENT } from '@/components/accent'
import { GlassButton } from '@/components/kit'
import { t } from '@/i18n'
import { EDGED } from '@/weat/style'

/** The button is not there until so long after the words (ms): a tap of the game's is not taken for it. */
const DEAD_MS = 1000

/** The player is on another page, or another device, now: told straight over the world as it was left, or, while it was still loading (`isLoading`), in place of that. `onEnter`: they would be back here. */
export function Replaced({ isLoading, onEnter }: { isLoading: boolean; onEnter: () => void }) {
  const [isReady, setIsReady] = useState(false)
  const [isEntering, setIsEntering] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setIsReady(true), DEAD_MS)
    return () => clearTimeout(timer)
  }, [])
  return (
    <section aria-labelledby="weat-replaced" className={cn('dark fixed inset-0 grid animate-in place-items-center fade-in duration-300', isLoading ? 'z-50 bg-world' : 'z-10 bg-scrim/65')}>
      <div className={cn(EDGED, 'flex flex-col items-center gap-6 px-4 text-center text-foreground')}>
        <h2 id="weat-replaced" role="alert" className="text-[22px] leading-8 font-semibold">
          {t('weat.replaced.title')}
        </h2>
        <GlassButton
          size="lg"
          material="tinted"
          className={cn('w-44 [text-shadow:none]', ACCENT, !isReady && 'invisible')}
          disabled={isEntering}
          onClick={() => {
            setIsEntering(true)
            onEnter()
          }}
        >
          {t('weat.replaced.enter')}
        </GlassButton>
      </div>
    </section>
  )
}
