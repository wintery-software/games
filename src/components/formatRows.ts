import { useSyncExternalStore } from 'react'

import { countryName } from '@/components/Flag'
import { useFormats } from '@/components/useSettings'
import { CURRENCIES, dateText, DATES, FORMAT_KEYS, type Formats, HOURS, NUMBERS, numberText, regionNow, REGIONS, timeText, usdText } from '@/shared/formats'
import { byName } from '@/shared/nameOrder'

// The settings of how dates, times, numbers and money are written (地区格式; shared/formats.ts), as rows to choose in: each
// way to choose is the same thing written so. The same rows wherever they are set: in a game (SettingsRows.tsx), on
// the settings screen (Settings.tsx), and on the admins' screens (AdminFormats.tsx).

/** Of the region's own way, whatever that is. */
const AUTO = 'auto'
const NAMES: Record<keyof Formats, string> = { region: '地区', date: '日期', hours: '时间', number: '数字', currency: '货币' }
export type FormatRow = { key: keyof Formats; name: string; value: string; options: { key: string; name: string; /** The one it is of, whose flag is before it (`OptionName`). */ country?: string }[] }

/** What the ways to write it are shown on: the last day of the year (no other day's month and day are as easily told apart), in the afternoon. */
const sampleMs = () => new Date(new Date().getFullYear(), 11, 31, 15, 30).getTime()
const SAMPLE_N = 12_345.67
const SAMPLE_USD = 1234.56

const CHOICES = { region: REGIONS, date: DATES, hours: HOURS, number: NUMBERS, currency: CURRENCIES } as const satisfies Record<keyof Formats, readonly string[]>
const EXAMPLES: Record<keyof Formats, (formats: Formats) => string> = {
  region: ({ region }) => countryName(regionNow(region)),
  date: (formats) => dateText(sampleMs(), { formats }),
  hours: (formats) => timeText(sampleMs(), 'minute', { formats }),
  number: (formats) => numberText(SAMPLE_N, 2, 0, formats),
  currency: (formats) => usdText(SAMPLE_USD, 2, formats),
}

function rowsOf(formats: Formats): FormatRow[] {
  return FORMAT_KEYS.map((key) => {
    const example = (choice: string | null) => EXAMPLES[key]({ ...formats, [key]: choice })
    const countryOf = (choice: string | null) => (key === 'region' ? { country: regionNow(choice as Formats['region']) } : {})
    const options = (CHOICES[key] as readonly string[]).map((choice) => ({ key: choice, name: example(choice), ...countryOf(choice) }))
    return {
      key,
      name: NAMES[key],
      value: formats[key] ?? AUTO,
      options: [{ key: AUTO, name: `自动（${example(null)}）`, ...countryOf(null) }, ...(key === 'region' ? byName(options, (o) => o.name, 'zh-CN') : options)],
    }
  })
}
const never = () => () => {}
/** The rows, as they stand; none in what the server draws of a page, which knows no region. */
export function useFormatRows(): FormatRow[] {
  const formats = useFormats()
  const isOnPage = useSyncExternalStore(never, () => true, () => false)
  return isOnPage ? rowsOf(formats) : []
}
/** What is chosen in one of them, as a change of the formats. */
export const chosenIn = (key: keyof Formats, value: string) => ({ [key]: value === AUTO ? null : value }) as Partial<Formats>
