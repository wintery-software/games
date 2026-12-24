import { cn } from 'cn'

import { t } from '@/i18n'
import { GlassPopover, GlassPopoverContent, GlassPopoverTitle, GlassPopoverTrigger } from '@/components/kit'
import { weatherName } from '@/weat/say'
import { FIGURE, NOTE, OVER } from '@/weat/style'
import { isNight } from '@/weat/sun'
import { DAY_ICONS, NIGHT_ICONS } from '@/weat/weatherIcons'
import { PLACE, SOURCE, type Weather } from '@/weat/weather'

// The world's weather now, on the small map's rim: a picture of it, its middle where this is put, and the degrees under it;
// pressed, where it is the weather of, by the place’s own name in every language, and whose data it is (their licence asks for the link where the weather is shown).

export function WeatherNow({ weather: { kind, temperature } }: { weather: Weather }) {
  return (
    <GlassPopover tempo="default">
      <GlassPopoverTrigger aria-label={t('weat.hud.weather', { kind: weatherName(kind), temperature })} className="-mt-4.5 !h-auto !min-w-9 flex-col gap-0 rounded-lg border-0 !bg-transparent !p-0">
        <img src={(isNight(Date.now()) ? NIGHT_ICONS : DAY_ICONS)[kind]} alt="" draggable={false} className="pointer-events-none size-9 max-w-none shrink-0 [image-rendering:pixelated]" />
        <span className={cn(OVER, 'text-[13px] leading-4 font-semibold tabular-nums')}>{temperature}°C</span>
      </GlassPopoverTrigger>
      <GlassPopoverContent align="end" className="w-fit gap-1">
        <GlassPopoverTitle>{PLACE.name}</GlassPopoverTitle>
        <p className={FIGURE}>
          {weatherName(kind)} {temperature}°C
        </p>
        <a href={SOURCE.url} target="_blank" rel="noreferrer" className={cn(NOTE, 'w-fit underline underline-offset-2')}>
          {SOURCE.text}
        </a>
      </GlassPopoverContent>
    </GlassPopover>
  )
}
