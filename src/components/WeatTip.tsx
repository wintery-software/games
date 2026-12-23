import { useEffect, useState } from 'react'
import { cn } from 'cn'

import { nextTip } from '@/weat/tips'

/** How long each is shown (ms). */
const TIP_MS = 3000

/** A word on being human (tips.ts), and every three seconds another: the last goes, then the next comes, in the same place. The first is there at once. For the screens on which one only waits; `isOne`: for a short one, the same to its end. */
export function WeatTip({ className, isOne = false }: { className?: string; isOne?: boolean }) {
  const [[now, was], setTips] = useState<string[]>(() => [nextTip()])
  useEffect(() => {
    if (isOne) return
    const timer = setInterval(() => setTips(([now]) => [nextTip(), now]), TIP_MS)
    return () => clearInterval(timer)
  }, [isOne])
  return (
    <p aria-live="off" className={cn('grid justify-items-center text-center text-[15px] leading-6 text-foreground/80 *:[grid-area:1/1]', className)}>
      {was && (
        <span key={was} aria-hidden="true" className="opacity-0 transition-opacity duration-300 ease-out">
          {was}
        </span>
      )}
      <span key={now} className={cn(was && 'transition-opacity delay-200 duration-500 ease-out starting:opacity-0')}>
        {now}
      </span>
    </p>
  )
}
