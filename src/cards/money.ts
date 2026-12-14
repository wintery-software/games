// Dollars as the blackjack table writes them.

const UNITS: [number, string][] = [
  [1e9, 'B'],
  [1e6, 'M'],
]

/**
 * Dollars: in full under a million ($999,999), from a million up in millions or billions to two places, cut (never
 * rounded up) and without trailing zeros ($12.35M, $1.2B, $1M), as the chips are marked.
 */
export function money(n: number) {
  const a = Math.abs(n)
  const sign = n < 0 ? '-' : ''
  const unit = UNITS.find(([d]) => a >= d)
  if (!unit) return `$${n.toLocaleString('en-US')}`
  const [d, u] = unit
  const v = Math.floor(Math.round((a / d) * 1e6) / 1e4) / 100
  return `$${sign}${v.toLocaleString('en-US', { maximumFractionDigits: 2 })}${u}`
}
