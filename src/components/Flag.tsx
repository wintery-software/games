import { type ReactNode, useEffect, useState } from 'react'

// A country, by its two letters (ISO 3166-1): wherever one is shown, its flag is before it, so it is written by `Country`
// alone (test/countries.test.ts). The flags are pictures, for Windows draws no emoji of one.

const NAMES = new Intl.DisplayNames('zh-CN', { type: 'region', style: 'short' })
/** Its name; `Country` writes it. */
export const countryName = (country: string) => NAMES.of(country) ?? country

/** The flag alone: for a place that already has the name after it, and holds no picture itself. */
export function Flag({ country }: { country: string }) {
  const [flagOf, setFlagOf] = useState<((country: string) => string | undefined) | null>(null)
  useEffect(() => {
    let isLeft = false
    void import('@/components/flags').then((all) => isLeft || setFlagOf(() => all.flagOf)).catch(() => {})
    return () => void (isLeft = true)
  }, [])
  const src = flagOf?.(country)
  // (Its room is kept until it comes; what is no country's code has no flag.)
  if (flagOf && !src) return null
  return <span className="h-3 w-4 shrink-0 overflow-hidden rounded-[2px] ring-1 ring-foreground/10">{src && <img src={src} alt="" draggable={false} className="block size-full max-w-none" />}</span>
}

/** The name of what may be chosen, with a flag where it is of a country. */
export const OptionName = ({ name, country }: { name: string; country?: string }) => (country ? <Country country={country}>{name}</Country> : name)

/** A country, its flag before it. `children`: what it is called there, unless by its name. */
export const Country = ({ country, children }: { country: string; children?: ReactNode }) => (
  <span className="inline-flex max-w-full items-center gap-1.5">
    <Flag country={country} />
    <span className="min-w-0">{children ?? countryName(country)}</span>
  </span>
)
