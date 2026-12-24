import { MouseRightClick03Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from 'cn'
import { useEffect, useLayoutEffect, useRef } from 'react'

import { GlassButton } from '@/components/kit'
import { FINGER } from '@/components/WeatRoom'
import { t } from '@/i18n'
import type { Play } from '@/weat/play'
import { LABEL } from '@/weat/style'

const RIGHT_BUTTON = 2
const LEFT_HELD = 1

/** How to break off what the player is eating or putting to use, beside its ring (Play.pinToRing): the mouse's right button; on a touch screen, a button. */
export function StopUsing({ play, isTouch }: { play: Play; isTouch: boolean }) {
  const at = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => play.pinToRing(at.current!), [play])
  return (
    <div className="pointer-events-none fixed inset-0 z-20 overflow-hidden">
      <div ref={at} className="invisible absolute top-0 left-0 w-max">
        {isTouch ? (
          // (At the touch itself: a second finger, beside the one on the stick, makes no click.)
          <GlassButton size="sm" className={cn(FINGER, 'pointer-events-auto px-3 text-[13px] shadow-lg')} onPointerDown={() => play.stopConsuming()} onClick={(e) => !e.detail && play.stopConsuming()}>
            {t('weat.pack.stop')}
          </GlassButton>
        ) : (
          <div className={cn(LABEL, 'flex items-center gap-1')}>
            <HugeiconsIcon icon={MouseRightClick03Icon} className="size-4" />
            {t('weat.pack.stop')}
          </div>
        )}
      </div>
    </div>
  )
}

/**
 * The right button breaks it off wherever it is pressed. Over the world by itself it is the world's, where it may also
 * begin a drag (Play.dragFrom); on the map it puts a mark.
 */
export function useStopByMouse(play: Play | null, isUsing: boolean) {
  useEffect(() => {
    if (!play || !isUsing) return
    const onDown = (e: MouseEvent) => {
      const on = e.target as Element | null
      if (e.button !== RIGHT_BUTTON || on?.closest?.('[data-map]')) return
      if (!on?.closest?.('[data-world]') || e.buttons & LEFT_HELD) play.stopConsuming()
    }
    document.addEventListener('mousedown', onDown, true)
    return () => document.removeEventListener('mousedown', onDown, true)
  }, [play, isUsing])
}
