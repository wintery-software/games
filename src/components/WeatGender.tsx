import { useMemo, useState } from 'react'

import { ACCENT, CHOSEN } from '@/components/accent'
import { GlassButton, GlassDialog, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/kit'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { GENDERS, type Gender } from '@/weat/gender'
import type { Play } from '@/weat/play'
import { CONTROL, PANEL_SMALL } from '@/weat/style'

/** A figure's picture (px), shown twice as large. */
const FIGURE_W = 60
const FIGURE_H = 112

/** Which gender one is, before one is in the world: each as one would look. Closed only by a choice. */
export function GenderDialog({ open, play, onChoose }: { open: boolean; play: Play; onChoose: (gender: Gender) => void }) {
  return (
    <GlassDialog alert open={open}>
      <GlassDialogContent className={cn(PANEL_SMALL, 'landscape-phone:max-h-[calc(100dvh-1rem)] landscape-phone:gap-3 landscape-phone:py-3')}>{open && <Choice play={play} onChoose={onChoose} />}</GlassDialogContent>
    </GlassDialog>
  )
}

function Choice({ play, onChoose }: { play: Play; onChoose: (gender: Gender) => void }) {
  const [gender, setGender] = useState<Gender | null>(null)
  const figures = useMemo(() => GENDERS.map((g) => play.figureAs(g, FIGURE_W, FIGURE_H)), [play])
  return (
    <>
      <div className="flex flex-col gap-1.5">
        <GlassDialogTitle>{t('weat.gender.title')}</GlassDialogTitle>
        <GlassDialogDescription>{t('weat.gender.text')}</GlassDialogDescription>
      </div>
      <div role="group" aria-label={t('weat.gender.gender')} className="grid grid-cols-2 gap-3">
        {GENDERS.map((g, i) => (
          <div key={g} className="flex flex-col gap-2">
            {/* (The figure chooses too: to a keyboard and a reader the button is all there is.) */}
            <div className={cn(CONTROL, 'flex justify-center bg-foreground/5 py-2 ring-inset', gender === g && 'ring-2 ring-ring')} onClick={() => setGender(g)}>
              <img src={figures[i]} width={FIGURE_W * 2} height={FIGURE_H * 2} alt="" draggable={false} className="h-56 w-30 object-contain [image-rendering:pixelated] landscape-phone:h-[min(224px,calc(100dvh-232px))]" />
            </div>
            <GlassButton size="md" aria-pressed={gender === g} className={cn(gender === g && CHOSEN)} onClick={() => setGender(g)}>
              {t(`weat.gender.${g}`)}
            </GlassButton>
          </div>
        ))}
      </div>
      <GlassDialogFooter>
        <GlassButton size="md" material="tinted" className={ACCENT} disabled={!gender} onClick={() => gender && onChoose(gender)}>
          {t('weat.gender.enter')}
        </GlassButton>
      </GlassDialogFooter>
    </>
  )
}
