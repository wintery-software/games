import { useEffect, useRef, useState } from 'react'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { GlassButton } from '@/components/kit'
import { WeatTip } from '@/components/WeatTip'
import { t, useLocale } from '@/i18n'
import type { Locale } from '@/i18n/locales'
import { RULES } from '@/weat/day'
import { DEATH_WORD } from '@/weat/deathWord'
import { GHOST_ICON } from '@/weat/ghostIcon'
import { pictureOfSquares } from '@/weat/pixels'
import { causeText, type Fallen } from '@/weat/play'
import { FIGURE } from '@/weat/style'

// What a player sees once they have fallen: the word, a ghost over it, and what their life came to.

const spanText = (s: number) => {
  const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60]
  return h ? t('weat.unit.hoursAndMinutes', { hours: h, minutes: m }) : m ? t('weat.unit.minutesAndSeconds', { minutes: m, seconds: s % 60 }) : t('weat.unit.seconds', { n: s })
}
/** In two beats, each there at once, in one picture, with no motion (as in GTA: the user's wish, 2026-12-23): the word, its ghost and the dark behind; then, so long after (ms), all that is told under them. */
const TOLD_MS = 800
/** The button is not there until so long after the word (ms): a key or a tap of the fight's is not taken for it. */
const FELL_DEAD_MS = 1300
/** Words with no ground of their own, over a picture that may be light under them. */
const EDGED = '[--edge:color-mix(in_oklab,var(--scrim)_80%,transparent)] [text-shadow:0_0_2px_var(--edge),0_1px_10px_var(--edge)]'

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

/** A life ended: how, what it came to, and a word on being human. Once the fall is over, straight over the picture of it, which leaves the room (`closeUp` in play.ts): below the one who fell, or, on a phone held sideways, to their right. */
export function Fell({ fallen: { id, cause, life }, isRising, onRise }: { fallen: Fallen; isRising: boolean; onRise: () => void }) {
  const [isTold, setIsTold] = useState(false)
  const [isReady, setIsReady] = useState(false)
  useEffect(() => {
    const timers = [setTimeout(() => setIsTold(true), TOLD_MS), setTimeout(() => setIsReady(true), FELL_DEAD_MS)]
    return () => timers.forEach(clearTimeout)
  }, [])
  // (Their room is kept for them: nothing moves as they come.)
  const told = !isTold && 'invisible'
  const lived = [[t('weat.fell.cause'), causeText(cause, id)], [t('weat.fell.lived'), spanText(life.s)]]
  const rows = [...lived, ...(RULES.isBuildable ? [[t('weat.fell.dug'), life.dug], [t('weat.fell.put'), life.put], [t('weat.fell.felled'), life.felled]] : [[t('weat.fell.slain'), life.slain], [t('weat.fell.coins'), life.coins]])]
  return (
    <section aria-labelledby="weat-fell" className={cn('pointer-events-none fixed inset-0 z-10 transition-opacity duration-300', isRising && 'opacity-0')}>
      <div className="absolute inset-0 bg-linear-to-b from-scrim/25 via-scrim/55 via-45% to-scrim/75 landscape-phone:bg-linear-to-r" />
      <div className={cn(EDGED, 'absolute inset-x-4 top-[37%] flex flex-col items-center gap-5 text-center text-foreground landscape-phone:inset-y-0 landscape-phone:right-[max(16px,env(safe-area-inset-right))] landscape-phone:left-[36%] landscape-phone:justify-center landscape-phone:gap-4')}>
        <div>
          <h2 id="weat-fell" role="alert" className="sr-only">
            {t('weat.fell.title')}
          </h2>
          <Word />
          {!RULES.isBuildable && <WeatTip key={`${isTold}`} className={cn('mt-4 landscape-phone:mt-3', told)} />}
        </div>
        <dl className={cn('flex justify-center gap-x-10 gap-y-3 max-sm:grid max-sm:grid-cols-2', told)}>
          {rows.map(([what, n]) => (
            <div key={what}>
              <dt className="text-[13px] leading-4 text-foreground/80">{what}</dt>
              <dd className={FIGURE}>{n}</dd>
            </div>
          ))}
        </dl>
        <div className={cn('mt-2 [text-shadow:none] landscape-phone:mt-0', !isReady && 'invisible')}>
          <GlassButton size="lg" material="tinted" className={cn('w-44', ACCENT, isReady && !isRising && 'pointer-events-auto')} disabled={isRising} onClick={onRise}>
            {t('weat.fell.rise')}
          </GlassButton>
        </div>
      </div>
    </section>
  )
}
