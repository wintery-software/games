import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { cn } from 'cn'

import { ACCENT } from '@/components/accent'
import { GlassButton } from '@/components/kit'
import { WeatTip } from '@/components/WeatTip'
import { RULES } from '@/weat/day'
import { DEATH_WORD } from '@/weat/deathWord'
import { pictureOfSquares } from '@/weat/pixels'
import { causeText, type Fallen } from '@/weat/play'
import { FIGURE } from '@/weat/style'

// What a player sees once they have fallen: the word, brushed in blood that runs down from it, and what their life came to.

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

/** The characters of the word are struck one after another (ms). */
const STRUCK_EACH_MS = 260
const STRUCK_MS = 240
/** Where blood runs from each of them: the column it is in, how far down it goes (squares), and when it begins (ms after the last is struck). */
const RUNS: readonly (readonly [x: number, l: number, at: number][])[] = [
  [[11, 9, 500], [22, 14, 100], [38, 6, 1300]],
  [[1, 7, 900], [24, 16, 300], [31, 9, 1700]],
  [[5, 12, 700]],
]
/** It goes down so many squares in a second. */
const RUN_V = 6
const WORDS = DEATH_WORD.map((rows, i) => ({
  src: pictureOfSquares(rows),
  w: rows[0].length,
  h: rows.length,
  runs: RUNS[i].map(([x, l, at]) => ({ x, l, at, y: rows.findLastIndex((row) => /[xX]/.test(row[x])), src: pictureOfSquares([...Array<string>(l - 2).fill('xX.'), 'xxX', 'xXX']) })),
}))
/** So many squares of it, on the page. */
const squares = (n: number) => `calc(var(--square) * ${n})`

/** The word itself, in squares as large as `--square`. */
function Word() {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
    box.current!.querySelectorAll<HTMLElement>('[data-struck]').forEach((el, i) =>
      el.animate([{ opacity: 0, scale: 1.9 }, { opacity: 1, scale: 1, offset: 0.75 }, { opacity: 1, scale: 1.06, offset: 0.85 }, { scale: 1 }], { duration: STRUCK_MS, delay: i * STRUCK_EACH_MS, easing: 'ease-in', fill: 'backwards' }),
    )
    box.current!.querySelectorAll<HTMLElement>('[data-run]').forEach((el) => {
      const [l, at] = el.dataset.run!.split(' ').map(Number)
      el.animate([{ translate: '0 -100%' }, { translate: '0 0' }], { duration: (l / RUN_V) * 1000, delay: WORDS.length * STRUCK_EACH_MS + at, easing: `steps(${l}, end)`, fill: 'backwards' })
    })
  }, [])
  return (
    <div ref={box} aria-hidden className="flex items-start justify-center gap-[calc(var(--square)*3)] [--square:3px] sm:[--square:4px] landscape-phone:[--square:2px]">
      {WORDS.map(({ src, w, h, runs }, i) => (
        <span key={i} data-struck="" className="relative" style={{ width: squares(w), height: squares(h) } as CSSProperties}>
          {/* (Each run over the dark line round the character, out of its red.) */}
          <img src={src} alt="" draggable={false} className="relative block size-full max-w-none [image-rendering:pixelated]" />
          {runs.map(({ x, y, l, at, src }) => (
            <span key={x} className="absolute overflow-hidden" style={{ left: squares(x), top: squares(y), width: squares(3), height: squares(l) }}>
              <img data-run={`${l} ${at}`} src={src} alt="" draggable={false} className="block size-full max-w-none [image-rendering:pixelated]" />
            </span>
          ))}
        </span>
      ))}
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
      <div className={cn(EDGED, 'absolute inset-x-4 top-[40%] flex flex-col items-center gap-5 text-center text-foreground landscape-phone:inset-y-0 landscape-phone:right-[max(16px,env(safe-area-inset-right))] landscape-phone:left-[36%] landscape-phone:justify-center landscape-phone:gap-4')}>
        <div>
          <h2 id="weat-fell" role="alert" className="sr-only">
            你死了
          </h2>
          <Word />
          {!RULES.isBuildable && <WeatTip className={cn(COMING, 'mt-9 delay-700 landscape-phone:mt-5')} />}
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
