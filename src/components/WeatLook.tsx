import { useMemo, useState } from 'react'

import { ACCENT, CHOSEN } from '@/components/accent'
import { GlassButton, GlassButtonGroup, GlassButtonGroupItem, GlassDialog, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/kit'
import { t } from '@/i18n'
import { cn } from '@/lib/utils'
import { GENDERS, type Gender } from '@/weat/gender'
import { LOOK_PARTS, LOOKS, lookOf, toneOf, type Look, type LookPart } from '@/weat/look'
import type { Play } from '@/weat/play'
import { PANEL_SMALL } from '@/weat/style'

/** A figure's picture (px), shown twice as large. */
const FIGURE_W = 60
const FIGURE_H = 112
const FIGURE = 'h-56 w-30 object-contain [image-rendering:pixelated] landscape-phone:h-[min(224px,calc(100dvh-232px))]'

/** Who one is, before one is in the world: the gender, then the look. `gender`: whose is chosen already is asked for the look alone. Closed only by a choice. */
export function LookDialog({ open, play, gender, onChoose }: { open: boolean; play: Play; gender: Gender | null; onChoose: (gender: Gender, look: Look) => void }) {
  const [chosen, setChosen] = useState<Gender | null>(gender)
  const [isAtLook, setIsAtLook] = useState(!!gender)
  /** What has been chosen of the look; the rest is as one looks by one's name. */
  const [parts, setParts] = useState<Partial<Look>>({})
  const now = gender ?? chosen
  const isLook = !!now && (isAtLook || !!gender)
  return (
    <GlassDialog alert open={open}>
      <GlassDialogContent className={cn(PANEL_SMALL, 'landscape-phone:max-h-[calc(100dvh-1rem)] landscape-phone:gap-3 landscape-phone:py-3', isLook && 'landscape-phone:w-[min(92vw,620px)] landscape-phone:max-w-none')}>
        {open && !isLook && <GenderPage play={play} gender={chosen} onGender={setChosen} onNext={() => setIsAtLook(true)} />}
        {open && isLook && <LookPage play={play} gender={now} parts={parts} onParts={setParts} onBack={gender ? undefined : () => setIsAtLook(false)} onEnter={(look) => onChoose(now, look)} />}
      </GlassDialogContent>
    </GlassDialog>
  )
}

function GenderPage({ play, gender, onGender, onNext }: { play: Play; gender: Gender | null; onGender: (gender: Gender) => void; onNext: () => void }) {
  const figures = useMemo(() => GENDERS.map((g) => play.figureAs({ gender: g, look: lookOf(play.myId, g) }, FIGURE_W, FIGURE_H)), [play])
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
            <div data-pressable="" className={cn('pixel-cell flex justify-center py-2', gender === g && 'outline-2 outline-chosen')} onClick={() => onGender(g)}>
              <img src={figures[i]} width={FIGURE_W * 2} height={FIGURE_H * 2} alt="" draggable={false} className={FIGURE} />
            </div>
            <GlassButton size="md" aria-pressed={gender === g} className={cn(gender === g && CHOSEN)} onClick={() => onGender(g)}>
              {t(`weat.gender.${g}`)}
            </GlassButton>
          </div>
        ))}
      </div>
      <GlassDialogFooter>
        <GlassButton size="md" material="tinted" className={ACCENT} disabled={!gender} onClick={onNext}>
          {t('weat.gender.next')}
        </GlassButton>
      </GlassDialogFooter>
    </>
  )
}

type LookPageProps = { play: Play; gender: Gender; parts: Partial<Look>; onParts: (parts: Partial<Look>) => void; onBack?: () => void; onEnter: (look: Look) => void }
/** The look, seen from the front and from behind as it is chosen. */
function LookPage({ play, gender, parts, onParts, onBack, onEnter }: LookPageProps) {
  const look: Look = { ...lookOf(play.myId, gender), ...parts }
  const figures = useMemo(() => [false, true].map((isBack) => play.figureAs({ gender, look }, FIGURE_W, FIGURE_H, isBack)), [play, gender, JSON.stringify(look)])
  return (
    <>
      <GlassDialogTitle>{t('weat.look.title')}</GlassDialogTitle>
      <div className="grid gap-4 landscape-phone:grid-cols-[auto_1fr]">
        <div className="pixel-cell flex justify-evenly py-2 landscape-phone:gap-1 landscape-phone:px-2">
          {figures.map((src, i) => (
            <img key={i} src={src} width={FIGURE_W * 2} height={FIGURE_H * 2} alt="" draggable={false} className={cn(FIGURE, 'max-h-[calc(100dvh-26rem)] landscape-phone:h-full landscape-phone:max-h-54 landscape-phone:w-auto landscape-phone:self-center')} />
          ))}
        </div>
        <div className="grid grid-cols-[auto_1fr] items-center gap-x-3 gap-y-2 landscape-phone:gap-y-1.5">
          {LOOK_PARTS.map((part) => (
            <Part key={part} part={part} chosen={look[part]} onChoose={(name) => onParts({ ...parts, [part]: name })} />
          ))}
        </div>
      </div>
      <GlassDialogFooter>
        {onBack && (
          <GlassButton size="md" onClick={onBack}>
            {t('shared.do.back')}
          </GlassButton>
        )}
        <GlassButton size="md" material="tinted" className={ACCENT} onClick={() => onEnter(look)}>
          {t('weat.look.enter')}
        </GlassButton>
      </GlassDialogFooter>
    </>
  )
}

/** One part of the look: the cuts by their names, the rest by their colours. */
function Part({ part, chosen, onChoose }: { part: LookPart; chosen: string; onChoose: (name: string) => void }) {
  return (
    <>
      <span className="text-sm text-muted-foreground">{t(`weat.look.part.${part}`)}</span>
      <GlassButtonGroup aria-label={t(`weat.look.part.${part}`)} className={cn('grid', part === 'cut' ? 'grid-cols-4' : 'grid-cols-7')}>
        {LOOKS[part].map((name) => (
          <GlassButtonGroupItem key={name} aria-pressed={name === chosen} aria-label={t(`weat.look.${part}.${name}` as never)} className={cn('w-full min-w-0', name === chosen && CHOSEN)} onClick={() => onChoose(name)}>
            {part === 'cut' ? t(`weat.look.cut.${name as Look['cut']}`) : <span className="size-5 outline outline-foreground/25" style={{ background: toneOf(part, name) }} />}
          </GlassButtonGroupItem>
        ))}
      </GlassButtonGroup>
    </>
  )
}
