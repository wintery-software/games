import { CloudFogIcon, CloudIcon, CloudLightningIcon, CloudRainIcon, CloudSnowIcon, Moon02Icon, MoonCloudIcon, Sun03Icon, SunCloudIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassPopover, GlassPopoverContent, GlassPopoverTitle, GlassPopoverTrigger } from '@/components/kit'
import { isNight } from '@/weat/sun'
import { PLACE, SOURCE, type Weather, WEATHERS } from '@/weat/weather'

// The world's weather now, under the small map; pressed, where it is the weather of, and whose data it is (their
// licence asks for the link where the weather is shown).

const ICONS = { clear: Sun03Icon, cloudy: SunCloudIcon, overcast: CloudIcon, fog: CloudFogIcon, rain: CloudRainIcon, snow: CloudSnowIcon, storm: CloudLightningIcon }
const NIGHT_ICONS = { ...ICONS, clear: Moon02Icon, cloudy: MoonCloudIcon }

export function WeatherNow({ weather: { kind, temperature } }: { weather: Weather }) {
  return (
    <GlassPopover tempo="default">
      {/* (Small, as the coordinates over it; a finger has the room round it too.) */}
      <GlassPopoverTrigger
        aria-label={`天气：${WEATHERS[kind]} ${temperature}°C`}
        className="pointer-events-auto relative !h-6 !min-w-0 gap-1 rounded-lg border-0 !bg-slate-950/70 !px-1.5 text-[12px] leading-4 font-medium text-white tabular-nums before:absolute before:-inset-x-3 before:-top-1 before:-bottom-4 [&_svg]:!size-4"
      >
        <HugeiconsIcon icon={(isNight(Date.now()) ? NIGHT_ICONS : ICONS)[kind]} />
        {temperature}°C
      </GlassPopoverTrigger>
      <GlassPopoverContent align="end" className="w-fit gap-1">
        <GlassPopoverTitle>{PLACE.name}</GlassPopoverTitle>
        <p className="text-[20px] leading-7 font-semibold tabular-nums">
          {WEATHERS[kind]} {temperature}°C
        </p>
        <a href={SOURCE.url} target="_blank" rel="noreferrer" className="text-muted-foreground w-fit text-[13px] underline underline-offset-2">
          {SOURCE.text}
        </a>
      </GlassPopoverContent>
    </GlassPopover>
  )
}
