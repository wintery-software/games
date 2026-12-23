import { useEffect, useRef, useState } from 'react'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { GlassButton } from '@/components/kit'
import { WeatTip } from '@/components/WeatTip'
import { RULES } from '@/weat/day'
import { DEATH_WORD } from '@/weat/deathWord'
import { GHOST_ICON } from '@/weat/ghostIcon'
import { pictureOfSquares } from '@/weat/pixels'
import { causeText, type Fallen } from '@/weat/play'
import { FIGURE } from '@/weat/style'

// What a player sees once they have fallen: the word, a ghost over it, and what their life came to.

const spanText = (s: number) => {
  const [h, m] = [Math.floor(s / 3600), Math.floor(s / 60) % 60]
  return h ? `${h} 小时 ${m} 分` : m ? `${m} 分 ${s % 60} 秒` : `${s} 秒`
}
/** Its button comes last, and is dead until then (ms): a key or a tap of the fight's is not taken for it. */
const FELL_DEAD_MS = 1300
/** Its parts come one after the other, slowly, and go all at once. */
const COMING = 'transition-opacity duration-1000 ease-out starting:opacity-0'
/** Words with no ground of their own, over a picture that may be light under them. */
const EDGED = '[text-shadow:0_0_2px_rgb(0_0_0/0.8),0_1px_10px_rgb(0_0_0/0.8)]'

/** The characters of the word hop in one after another (ms), and the ghost comes up from behind them; there it floats, one square up and down (ms). */
const HOP_EACH_MS = 130
const HOP_MS = 420
const RISE_MS = 700
const FLOAT_MS = 2400
const WORDS = DEATH_WORD.map((rows) => ({ src: pictureOfSquares(rows), w: rows[0].length, h: rows.length }))
/** So many squares of it, on the page. */
const squares = (n: number) => `calc(var(--square) * ${n})`

/** The word itself, in squares as large as `--square`. */
function Word() {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    box.current!.querySelectorAll('[data-hop]').forEach((el, i) =>
      el.animate([{ opacity: 0, translate: `0 ${squares(5)}` }, { opacity: 1, translate: `0 ${squares(-2)}`, offset: 0.6 }, { translate: '0 0' }], { duration: HOP_MS, delay: i * HOP_EACH_MS, easing: 'ease-out', fill: 'backwards' }),
    )
    const ghost = box.current!.querySelector('[data-ghost]')!
    const delay = WORDS.length * HOP_EACH_MS + HOP_MS
    ghost.animate([{ opacity: 0, translate: `0 ${squares(10)}` }, { opacity: 1, translate: '0 0' }], { duration: RISE_MS, delay, easing: 'ease-out', fill: 'backwards' })
    ghost.animate([{ translate: '0 0' }, { translate: `0 ${squares(-1)}` }, { translate: '0 0' }], { duration: FLOAT_MS, delay: delay + RISE_MS, easing: 'steps(2, jump-none)', iterations: Infinity })
  }, [])
  const picture = 'block max-w-none [image-rendering:pixelated]'
  return (
    <div ref={box} aria-hidden className="flex flex-col items-center gap-[calc(var(--square)*2)] [--square:3px] sm:[--square:4px] landscape-phone:[--square:2px]">
      <img data-ghost="" src={GHOST_ICON} alt="" draggable={false} className={picture} style={{ width: squares(16), height: squares(16) }} />
      <div className="relative flex items-start gap-[calc(var(--square)*2)]">
        {WORDS.map(({ src, w, h }, i) => (
          <img key={i} data-hop="" src={src} alt="" draggable={false} className={picture} style={{ width: squares(w), height: squares(h) }} />
        ))}
      </div>
    </div>
  )
}

/** A life ended: how, what it came to, and a word on being human. Once the fall is over, straight over the picture of it, which leaves the room (`closeUp` in play.ts): below the one who fell, or, on a phone held sideways, to their right. */
export function Fell({ fallen: { id, cause, life }, isRising, onRise }: { fallen: Fallen; isRising: boolean; onRise: () => void }) {
  const [isReady, setIsReady] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setIsReady(true), FELL_DEAD_MS)
    return () => clearTimeout(t)
  }, [])
  const lived = [['死因', causeText(cause, id)], ['存活', spanText(life.s)]]
  const rows = [...lived, ...(RULES.isBuildable ? [['挖掘', life.dug], ['放置', life.put], ['击倒', life.felled]] : [['击杀', life.slain], ['获得金币', life.coins]])]
  return (
    <section aria-labelledby="weat-fell" className={cn('pointer-events-none fixed inset-0 z-10 transition-opacity duration-300', isRising && 'opacity-0')}>
      <div className={cn(COMING, 'absolute inset-0 bg-linear-to-b from-black/25 via-black/55 via-45% to-black/75 landscape-phone:bg-linear-to-r')} />
      <div className={cn(EDGED, 'absolute inset-x-4 top-[37%] flex flex-col items-center gap-5 text-center text-foreground landscape-phone:inset-y-0 landscape-phone:right-[max(16px,env(safe-area-inset-right))] landscape-phone:left-[36%] landscape-phone:justify-center landscape-phone:gap-4')}>
        <div>
          <h2 id="weat-fell" role="alert" className="sr-only">
            你死了
          </h2>
          <Word />
          {!RULES.isBuildable && <WeatTip className={cn(COMING, 'mt-4 delay-700 landscape-phone:mt-3')} />}
        </div>
        <dl className={cn(COMING, 'flex justify-center gap-x-10 gap-y-3 delay-1000 max-sm:grid max-sm:grid-cols-2')}>
          {rows.map(([what, n]) => (
            <div key={what}>
              <dt className="text-[13px] leading-4 text-foreground/80">{what}</dt>
              <dd className={FIGURE}>{n}</dd>
            </div>
          ))}
        </dl>
        <div className={cn(COMING, 'mt-2 delay-1000 [text-shadow:none] landscape-phone:mt-0')}>
          <GlassButton size="lg" material="tinted" className={cn('w-44', ACCENT, isReady && !isRising && 'pointer-events-auto')} disabled={!isReady || isRising} onClick={onRise}>
            重生
          </GlassButton>
        </div>
      </div>
    </section>
  )
}
