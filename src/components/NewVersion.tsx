import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { cn } from 'cn'

import { followGlass, GlassButton } from '@/components/kit'
import { t } from '@/i18n'
import { check, CHECK_LEAST_MS, type Count, countOn, FULL_COUNT, isCounting, isPutOff, newerNow, onNewer, putOff, refresh, refreshByItself } from '@/shared/newVersion'

// There is a new version of the site (shared/newVersion.ts): the same on every screen, a button at the top in the
// middle, under the bar or the game's own top row, that refreshes the page, and one beside it that puts it off until
// the next scene is loaded. Where a refresh spoils nothing, the page
// does it by itself, and the player need not press it.

/** What a screen tells of when its page may be refreshed. */
export type RefreshWhen = {
  /** Something is going on that a refresh would spoil: a hand, a level, a fight. */
  isBusy: () => boolean
  /** A game with no hands or levels, so no end to wait for: said only while the player is not busy, and after a time counted down to. */
  isEndless?: boolean
  /** Whether it may be put off (true if not said): not where all that is done loads something anyway, as on a menu. */
  hasLater?: boolean
  /** What the screen does before the page goes. */
  leave?: () => unknown
  /** Classes of its own for the buttons' row, and for the buttons; and their height, that of the row it is in. */
  row?: string
  button?: string
  size?: 'md' | 'lg'
}

const TURN_MS = 500
/** A hand or a level over, its end is seen for so long; and the player's own hands off the page for a moment (ms). */
const END_SEEN_MS = 4000
const HANDS_OFF_MS = 1500
/** With nothing going on, the page refreshes by itself once it has not been touched for so long (ms). */
const IDLE_MS = 30_000

const TOUCHES = ['pointerdown', 'pointermove', 'keydown', 'wheel'] as const

/** `at`: how far under the safe area it stands (px); `onShown`: it takes up its row, or no longer. */
export default function NewVersion({ when, at, onShown }: { when: RefreshWhen; at: number; onShown?: (isShown: boolean) => void }) {
  const newer = useSyncExternalStore(onNewer, newerNow, () => null)
  const [shown, setShown] = useState<{ is: boolean; leftS: number | null }>({ is: false, leftS: null })
  const now = useRef(when)
  now.current = when
  const isKnown = !!newer
  const is = isKnown && shown.is
  const told = useRef(onShown)
  told.current = onShown
  useEffect(() => told.current?.(is), [is])

  // Back on the page: a new version since, and it is refreshed before they go on.
  useEffect(() => {
    const onBack = () => {
      if (document.hidden) return
      void check(CHECK_LEAST_MS).then(() => {
        if (!document.hidden && !isPutOff() && !now.current.isBusy()) refreshByItself({ leave: now.current.leave })
      })
    }
    document.addEventListener('visibilitychange', onBack)
    return () => document.removeEventListener('visibilitychange', onBack)
  }, [])

  useEffect(() => {
    if (!isKnown) return
    let last = performance.now()
    let touchedAt = last
    let endedAt = Infinity
    let wasBusy = false
    let wasPutOff = isPutOff()
    let count: Count = FULL_COUNT
    const touched = () => (touchedAt = performance.now())
    for (const e of TOUCHES) addEventListener(e, touched, { capture: true, passive: true })
    const turn = () => {
      const time = performance.now()
      const ms = time - last
      last = time
      // (Out of sight, it is refreshed as they come back.)
      if (document.hidden) return
      const { isBusy: busyNow, isEndless, leave } = now.current
      const isBusy = busyNow()
      if (isPutOff()) setShown((was) => (was.is ? { ...was, is: false } : was))
      if (isEndless) {
        if (isPutOff()) return
        const knownMs = Date.now() - newerNow()!.at
        count = countOn(count, ms, knownMs, isBusy)
        const isDue = count.leftMs === 0
        // (Due, and not refreshed: it has been, and is still of the old version. It is left to the player.)
        const leftS = isCounting(count, knownMs, isBusy) && !isDue ? Math.ceil(count.leftMs / 1000) : null
        const is = !isBusy || leftS !== null
        // (On its way out it says what it said.)
        setShown((was) => (was.is === is && (!is || was.leftS === leftS) ? was : { is, leftS: is ? leftS : was.leftS }))
        if (isDue) refreshByItself({ leave })
        return
      }
      if (!isPutOff()) setShown((was) => (was.is ? was : { is: true, leftS: null }))
      // (Put off at the end of one: until the end of the next.)
      if (isPutOff() && !wasPutOff) (wasPutOff = true), (endedAt = Infinity)
      if (wasBusy && !isBusy) endedAt = time
      wasBusy = isBusy
      const idleMs = time - touchedAt
      if (!isBusy && ((idleMs >= IDLE_MS && !isPutOff()) || (time - endedAt >= END_SEEN_MS && idleMs >= HANDS_OFF_MS))) refreshByItself({ leave })
    }
    turn()
    const timer = setInterval(turn, TURN_MS)
    return () => {
      clearInterval(timer)
      for (const e of TOUCHES) removeEventListener(e, touched, { capture: true })
    }
  }, [isKnown])

  if (!isKnown) return null
  return (
    <div className={cn('pointer-events-none fixed inset-x-0 z-20 flex justify-center', when.row)} style={{ top: `calc(env(safe-area-inset-top, 0px) + ${at}px)` }}>
      <div
        role="status"
        inert={!is}
        onTransitionRun={(e) => followGlass(e.currentTarget)}
        className="pointer-events-auto flex gap-2 transition-[opacity,translate] duration-300 ease-out inert:pointer-events-none inert:-translate-y-3 inert:opacity-0"
      >
        <GlassButton size={when.size ?? 'md'} material="clear" className={when.button} aria-label={t('shared.version.refresh')} onClick={() => void refresh({ leave: when.leave })}>
          <span aria-hidden className="font-normal text-muted-foreground">
            {t('shared.version.isNew')}
          </span>
          <span aria-hidden className="tabular-nums">{shown.leftS === null ? t('shared.do.refresh') : t('shared.version.refreshIn', { seconds: shown.leftS })}</span>
        </GlassButton>
        {when.hasLater !== false && (
          <GlassButton size={when.size ?? 'md'} material="clear" className={when.button} aria-label={t('shared.version.refreshLater')} onClick={() => (putOff(), setShown((was) => ({ ...was, is: false })))}>
            {t('shared.version.later')}
          </GlassButton>
        )}
      </div>
    </div>
  )
}
