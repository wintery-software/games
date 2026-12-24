import { CloudFogIcon, CloudIcon, CloudLightningIcon, CloudRainIcon, CloudSnowIcon, Moon02Icon, MoonCloudIcon, Sun03Icon, SunCloudIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { cn } from 'cn'

import { t } from '@/i18n'
import { GlassPopover, GlassPopoverContent, GlassPopoverTitle, GlassPopoverTrigger } from '@/components/kit'
import { cityName, weatherName } from '@/weat/say'
import { FIGURE, NOTE } from '@/weat/style'
import { isNight } from '@/weat/sun'
import { PLACE, SOURCE, type Weather } from '@/weat/weather'

// The world's weather now, under the small map; pressed, where it is the weather of, and whose data it is (their
// licence asks for the link where the weather is shown).

const ICONS = { clear: Sun03Icon, cloudy: SunCloudIcon, overcast: CloudIcon, fog: CloudFogIcon, rain: CloudRainIcon, snow: CloudSnowIcon, storm: CloudLightningIcon }
const NIGHT_ICONS = { ...ICONS, clear: Moon02Icon, cloudy: MoonCloudIcon }

export function WeatherNow({ weather: { kind, temperature } }: { weather: Weather }) {
  return (
    <GlassPopover tempo="default">
      {/* (One with the coordinates over it, as wide as their plate.) */}
      <GlassPopoverTrigger
        aria-label={t('weat.hud.weather', { kind: weatherName(kind), temperature })}
        className="!h-7 w-full !min-w-0 gap-1.5 !rounded-none border-0 !bg-transparent !px-0 !text-[11px] leading-4 !font-normal [&_svg]:!size-3.5"
      >
        <HugeiconsIcon icon={(isNight(Date.now()) ? NIGHT_ICONS : ICONS)[kind]} />
        {temperature}°C
      </GlassPopoverTrigger>
      <GlassPopoverContent align="end" className="w-fit gap-1">
        <GlassPopoverTitle>{cityName(PLACE.name)}</GlassPopoverTitle>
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
