import { useEffect, useRef, useState } from 'react'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { GlassButton } from '@/components/kit'
import { t, useLocale } from '@/i18n'
import type { Locale } from '@/i18n/locales'
import { RULES } from '@/weat/day'
import { DEATH_WORD } from '@/weat/deathWord'
import { GHOST_ICON } from '@/weat/ghostIcon'
import { pictureOfSquares } from '@/weat/pixels'
import type { Fallen } from '@/weat/play'
import { causeText } from '@/weat/say'
import { EDGED, FIGURE } from '@/weat/style'

// What a player sees once they have fallen: the word, a ghost over it, and what their life came to.

const spanText = (s: number) => {
  const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60]
  return h ? t('weat.unit.hoursAndMinutes', { hours: h, minutes: m }) : m ? t('weat.unit.minutesAndSeconds', { minutes: m, seconds: s % 60 }) : t('weat.unit.seconds', { n: s })
}
// All of it is there at once, in one picture, with no motion (the user's wish, 2026-12-24): the word, its ghost, the dark behind, and all that is told under them.

/** But for the buttons, which are not there until so long after (ms): a key or a tap of the fight's is not taken for one. */
const FELL_DEAD_MS = 1300

/** The ghost floats only after a while, one square up and down (ms). */
const FLOAT_AFTER_MS = 1000
const FLOAT_MS = 2400
const partsOf = (locale: Locale) => DEATH_WORD[locale].map((rows) => ({ src: pictureOfSquares(rows), w: rows[0].length, h: rows.length }))
/** (Each made once.) */
const words = new Map<Locale, ReturnType<typeof partsOf>>()
function wordIn(locale: Locale) {
  const word = words.get(locale) ?? partsOf(locale)
  words.set(locale, word)
  return word
}
/** So many squares of it, on the page. */
const squares = (n: number) => `calc(var(--square) * ${n})`

/** The word itself, in squares as large as `--square`. */
function Word() {
  const ghost = useRef<HTMLImageElement>(null)
  const locale = useLocale()
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    ghost.current!.animate([{ translate: '0 0' }, { translate: `0 ${squares(-1)}` }, { translate: '0 0' }], { duration: FLOAT_MS, delay: FLOAT_AFTER_MS, easing: 'steps(2, jump-none)', iterations: Infinity })
  }, [])
  const picture = 'block max-w-none [image-rendering:pixelated]'
  return (
    <div aria-hidden className="flex flex-col items-center gap-[calc(var(--square)*2)] [--square:3px] sm:[--square:4px] landscape-phone:[--square:2px]">
      <img ref={ghost} src={GHOST_ICON} alt="" decoding="sync" draggable={false} className={picture} style={{ width: squares(16), height: squares(16) }} />
      <div className="relative flex items-start justify-center gap-[calc(var(--square)*2)] max-sm:[&:lang(es)]:flex-wrap">
        {wordIn(locale).map(({ src, w, h }, i) => (
          <img key={i} src={src} alt="" decoding="sync" draggable={false} className={picture} style={{ width: squares(w), height: squares(h) }} />
        ))}
      </div>
    </div>
  )
}

/** While they see again how they fell, nothing but the buttons is over it. */
const FADES = 'transition-opacity duration-200'

/** A life ended: how, and what it came to. (The survival guide's lines are on the loading screen after it: the user's wish, 2026-12-24.) Once the fall is over, straight over the place as it is now, or, asked for, how they fell, which leaves the room (`closeUp` and `seeAgain` in play.ts): below the one who fell, or, on a phone held sideways, to their right. */
export function Fell({ fallen: { id, cause, life, isKept }, isRising, isReplaying, onReplay, onRise }: { fallen: Fallen; isRising: boolean; isReplaying: boolean; onReplay: () => void; onRise: () => void }) {
  const [isReady, setIsReady] = useState(false)
  useEffect(() => {
    const timer = setTimeout(() => setIsReady(true), FELL_DEAD_MS)
    return () => clearTimeout(timer)
  }, [])
  const lived = [[t('weat.fell.cause'), causeText(cause, id)], [t('weat.fell.lived'), spanText(life.s)]]
  const rows = [...lived, ...(RULES.isBuildable ? [[t('weat.fell.dug'), life.dug], [t('weat.fell.put'), life.put], [t('weat.fell.felled'), life.felled]] : [[t('weat.fell.slain'), life.slain], [t('weat.fell.coins'), life.coins]])]
  return (
    <section aria-labelledby="weat-fell" className={cn('pointer-events-none fixed inset-0 z-10 transition-opacity duration-300', isRising && 'opacity-0')}>
      <div className={cn('absolute inset-0 bg-linear-to-b from-scrim/0 via-scrim/35 via-50% to-scrim/60 landscape-phone:bg-linear-to-r', FADES, isReplaying && 'opacity-0')} />
      <div className={cn(EDGED, 'absolute inset-x-4 top-[37%] flex flex-col items-center gap-5 text-center text-foreground landscape-phone:inset-y-0 landscape-phone:right-[max(16px,env(safe-area-inset-right))] landscape-phone:left-[36%] landscape-phone:justify-center landscape-phone:gap-4')}>
        <div className={cn(FADES, isReplaying && 'opacity-0')}>
          <h2 id="weat-fell" role="alert" className="sr-only">
            {t('weat.fell.title')}
          </h2>
          <Word />
        </div>
        <dl className={cn('flex justify-center gap-x-10 gap-y-3 max-sm:grid max-sm:grid-cols-2', FADES, isReplaying && 'opacity-0')}>
          {rows.map(([what, n]) => (
            <div key={what}>
              <dt className="text-[13px] leading-4 text-foreground/80">{what}</dt>
              <dd className={FIGURE}>{n}</dd>
            </div>
          ))}
        </dl>
        {/* (Its room is kept for it: nothing moves as it comes.) */}
        <div className={cn('mt-2 flex justify-center gap-3 [text-shadow:none] landscape-phone:mt-0', !isReady && 'invisible')}>
          {isKept && (
            <GlassButton size="lg" className={cn('w-32', isReady && !isRising && 'pointer-events-auto')} disabled={isRising || isReplaying} onClick={onReplay}>
              {t('weat.fell.replay')}
            </GlassButton>
          )}
          <GlassButton size="lg" material="tinted" className={cn(isKept ? 'w-32' : 'w-44', ACCENT, isReady && !isRising && 'pointer-events-auto')} disabled={isRising} onClick={onRise}>
            {t('weat.fell.rise')}
          </GlassButton>
        </div>
      </div>
    </section>
  )
}
