// What the single-player and online blackjack pages share: a total, an action button, money.

import type { ReactNode } from 'react'

import { GlassButton } from '@/components/liquid-glass'
import { score, type Outcome, type Snap } from '@/cards/blackjack'

export const OUTCOME: Record<Outcome, string> = { blackjack: 'Blackjack', win: '赢', push: '平局', lose: '输', bust: '爆牌' }
export const TONE: Record<Outcome, string> = { blackjack: 'text-amber-300', win: 'text-emerald-300', push: 'text-slate-200', lose: 'text-rose-300', bust: 'text-rose-300' }

/** Dollars, as the table's chips and its limit sign count them. */
export const money = (n: number) => `$${n.toLocaleString('en-US')}`

/** What the header and the controls cover of the camera's picture (CSS px). */
export const INSETS = { top: 96, bottom: 220 }
/** The camera in close to the play, the cards and chips large: the betting circle and the hands either side of it, the tray's edge (mm). */
export const REACH = 470

/** One total: the dealer's or a hand's, with how it came out. */
export function Total({ label, cards, outcome, active, dealer }: { label: string; cards: Snap['dealer']; outcome?: Outcome | null; active?: boolean; dealer?: boolean }) {
  const up = cards.filter((t) => t.up).map((t) => t.card)
  if (!cards.length) return null
  const { total, soft } = score(up)
  // A soft hand still in play shows both totals; the dealer's is settled at 17 or more (it stands on all 17s).
  const open = dealer ? total < 17 : outcome == null
  const shown = soft && total < 21 && up.length > 1 && open ? `${total - 10}/${total}` : String(total)
  return (
    <span className={`flex items-center gap-2 rounded-full px-3 py-1 ${active ? 'bg-white/15 ring-1 ring-white/30' : ''}`}>
      <span className="text-[13px] text-white/60">{label}</span>
      <span className="text-[17px] font-semibold tabular-nums">{up.length ? shown : '—'}</span>
      {outcome && <span className={`text-[14px] font-semibold ${TONE[outcome]}`}>{OUTCOME[outcome]}</span>}
    </span>
  )
}

const TINT = { go: 'bg-emerald-400 text-emerald-950', stop: 'bg-rose-500 text-white' }

export function Action({ children, onClick, disabled, tinted, stop, hint }: { children: ReactNode; onClick: () => void; disabled?: boolean; tinted?: boolean; stop?: boolean; hint?: string }) {
  return (
    <GlassButton
      size="lg"
      material={tinted || stop ? 'tinted' : 'clear'}
      className={`min-w-[96px] max-sm:h-11 max-sm:min-w-[74px] max-sm:px-4 ${stop ? TINT.stop : tinted ? TINT.go : ''}`}
      disabled={disabled}
      onClick={onClick}
      aria-keyshortcuts={hint}
    >
      {children}
    </GlassButton>
  )
}
