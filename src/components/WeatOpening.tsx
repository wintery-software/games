import { useEffect, useRef, useState } from 'react'

import { cn } from 'cn'
import { GlassButton } from '@/components/kit'
import { t } from '@/i18n'
import { type CaptionKey, captionAt, captionShown } from '@/weat/opening'
import type { Play } from '@/weat/play'

/** The black over and under the picture, each so high: the words are in the lower one. */
const BARS = '[--bar-h:13dvh] portrait:[--bar-h:22dvh] landscape-phone:[--bar-h:20dvh]'

/**
 * How the crisis began (weat/opening.ts), over the game's own picture of it: the words under it, the dark between one scene
 * and the next, and the way past it, which Escape is too.
 */
export function Opening({ play }: { play: Play }) {
  const [caption, setCaption] = useState<CaptionKey | null>(null)
  const dark = useRef<HTMLDivElement>(null)
  const words = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    let raf = 0
    const turn = () => {
      raf = requestAnimationFrame(turn)
      const { opening } = play
      if (!opening) return
      setCaption(captionAt(opening.s))
      dark.current!.style.opacity = `${opening.dark}`
      words.current!.style.opacity = `${captionShown(opening.s) * (1 - opening.leaving)}`
    }
    turn()
    return () => cancelAnimationFrame(raf)
  }, [play])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      e.stopPropagation()
      play.opening?.skip()
    }
    addEventListener('keydown', onKey, true)
    return () => removeEventListener('keydown', onKey, true)
  }, [play])
  return (
    <section aria-label={t('weat.opening.title')} className={cn('dark fixed inset-0 z-50 touch-none select-none', BARS)}>
      <div ref={dark} className="absolute inset-0 bg-scrim" />
      <div className="absolute inset-x-0 top-0 h-(--bar-h) bg-scrim" />
      <div className="absolute inset-x-0 bottom-0 grid h-(--bar-h) place-items-center bg-scrim px-[max(20px,env(safe-area-inset-left))] pb-[calc(env(safe-area-inset-bottom)/2)]">
        <p ref={words} aria-live="polite" className="max-w-[72rem] text-center text-[22px] leading-9 font-medium tracking-wide text-balance break-keep wrap-anywhere text-foreground opacity-0 max-sm:text-[17px] max-sm:leading-7 landscape-phone:text-[16px] landscape-phone:leading-6">
          {caption && t(`weat.opening.captions.${caption}`)}
        </p>
      </div>
      <GlassButton className="!absolute top-[max(12px,env(safe-area-inset-top))] right-[max(16px,env(safe-area-inset-right))]" onClick={() => play.opening?.skip()}>
        {t('weat.opening.skip')}
      </GlassButton>
    </section>
  )
}
