// Dollars as the blackjack table writes them, and as the dev panel reads them typed.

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

/** A number of chips as typed (commas allowed, and K, M or B after it): a whole number, 0 or more; null for anything else. */
export function chipsTyped(text: string): number | null {
  const m = /^(\d+)(?:\.(\d+))?([kmb])?$/i.exec(text.replace(/[,\s]/g, ''))
  if (!m) return null
  // Worked out in digits, not by multiplying (2.3 × 1e6 is not a whole number in floating point).
  const places = m[3] ? { k: 3, m: 6, b: 9 }[m[3].toLowerCase() as 'k' | 'm' | 'b'] : 0
  const frac = (m[2] ?? '').replace(/0+$/, '')
  if (frac.length > places) return null
  const n = Number(m[1] + frac.padEnd(places, '0'))
  return Number.isSafeInteger(n) ? n : null
}
