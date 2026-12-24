import { useEffect, useState } from 'react'
import { cn } from 'cn'

import { t, useLocale } from '@/i18n'
import { BULB_ICON } from '@/weat/bulbIcon'
import { type Grumbles, isTold, nextTip, setGrumbles, setTips, type Tips } from '@/weat/tips'

/** How long each is shown (ms). */
const TIP_MS = 3000
/** How long the server's list is waited for before the page's own is told (ms). */
const ASK_MS = 2000

/** Whether the list has been asked for yet: before that nothing is told, which might be a line no longer in it. */
let hasAsked = false

/** The list as it is now, edited or not (worker/weatTips.ts); whatever goes wrong, the one there is stays. */
async function askTips() {
  try {
    const res = await fetch('/api/weat/tips', { cache: 'no-store', signal: AbortSignal.timeout(ASK_MS) })
    if (res.ok) {
      const { told, grumbles } = (await res.json()) as { told?: Tips; grumbles?: Grumbles }
      setTips(told ?? {})
      if (grumbles) setGrumbles(grumbles)
    }
  } catch {
    // (Told from the list there is.)
  }
  hasAsked = true
}

/** A line of the survival guide (tips.ts) after 「你知道吗：」, and every three seconds another: the last goes, then the next comes, in the same place. The first is there at once. For the screens on which one only waits; `isOne`: for a short one, the same to its end. */
export function WeatTip({ className, isOne = false }: { className?: string; isOne?: boolean }) {
  const locale = useLocale()
  const [[now, was], setShown] = useState<(string | undefined)[]>(() => [hasAsked ? nextTip(locale) : undefined])
  useEffect(() => {
    let isHere = true
    void askTips().then(() => isHere && setShown((shown) => (shown[0] && isTold(shown[0], locale) ? shown : [nextTip(locale), shown[0]])))
    const timer = isOne ? undefined : setInterval(() => hasAsked && setShown(([now]) => [nextTip(locale), now]), TIP_MS)
    return () => {
      isHere = false
      clearInterval(timer)
    }
  }, [isOne, locale])
  return (
    <p aria-live="off" className={cn('grid min-h-13 justify-items-center text-center text-[15px] leading-6 text-foreground sm:min-h-6 *:[grid-area:1/1]', className)}>
      {was && (
        <span key={was} aria-hidden="true" className={cn(LINE, 'opacity-0 transition-opacity duration-300 ease-out')}>
          <Lead />
          {was}
        </span>
      )}
      {now && (
        <span key={now} className={cn(LINE, was && 'transition-opacity delay-200 duration-500 ease-out starting:opacity-0')}>
          <Lead />
          {now}
        </span>
      )}
    </p>
  )
}

/** On a phone held upright the line is under what comes before it, on every one: a long one would not fit beside it. */
const LINE = 'flex flex-col items-center gap-1 text-balance sm:flex-row sm:gap-0'

/** What comes before each line, quieter than it. */
const Lead = () => (
  <span className="flex shrink-0 items-center gap-1.5 whitespace-pre text-muted-foreground">
    <img src={BULB_ICON} alt="" draggable={false} className="size-4 [image-rendering:pixelated]" />
    {t('weat.hud.didYouKnow')}
  </span>
)
