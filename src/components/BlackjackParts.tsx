// What the single-player and online blackjack pages share: a total, an action button, money.

import { createContext, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react'

import { HugeiconsIcon } from '@hugeicons/react'

import { GlassBadge, GlassButton } from '@/components/liquid-glass'
import { Pill, PillPlace, tone } from '@/components/Pill'
import { score, type Outcome, type Snap } from '@/cards/blackjack'

export const OUTCOME: Record<Outcome, string> = { blackjack: 'Blackjack', win: '赢', push: '平', lose: '输', bust: '爆牌' }
export const TONE: Record<Outcome, string> = { blackjack: 'text-amber-300', win: 'text-emerald-300', push: 'text-slate-200', lose: 'text-rose-300', bust: 'text-rose-300' }

export { money } from '@/cards/money'

/** What the header and the controls cover of the camera's picture (CSS px). */
export const INSETS = { top: 96, bottom: 220 }
/** The camera in close to the play, the cards and chips large: the betting circle and the hands either side of it, the tray's edge (mm). */
export const REACH = 470

/** One total: the dealer's or a hand's, in a pill of glass: the hand being played, of two or more, lit in the accent; the winner's in a green badge. */
export function Total({ label, cards, outcome, active, won, dealer }: { label: string; cards: Snap['dealer']; outcome?: Outcome | null; active?: boolean; won?: boolean; dealer?: boolean }) {
  const up = cards.filter((t) => t.up).map((t) => t.card)
  if (!cards.length) return null
  const { total, soft } = score(up)
  // A soft hand still in play shows both totals; the dealer's is settled at 17 or more (it stands on all 17s).
  const open = dealer ? total < 17 : outcome == null
  const shown = soft && total < 21 && up.length > 1 && open ? `${total - 10}/${total}` : String(total)
  const value = up.length ? shown : '—'
  // How it came out, in the colour alone: no word for a loss. The winner's, the kit's badge: its total flowing
  // through green glass, over the place the pill took (the row never moves).
  if (won)
    return (
      <span className="relative flex shrink-0">
        <PillPlace>
          <span className="flex items-center gap-2">
            <span className="text-[13px] font-normal">{label}</span>
            <span className="text-[17px] tabular-nums">{value}</span>
          </span>
        </PillPlace>
        <GlassBadge className={`absolute inset-0 !h-10 !w-full !text-[15px] tabular-nums ${TINT.go}`} dotColor={WON_DOT}>
          {`${label} ${value}`}
        </GlassBadge>
      </span>
    )
  return (
    <Pill lit={active}>
      <span className={`text-[13px] font-normal ${tone(active, 'opacity-60')}`}>{label}</span>
      <span className="text-[17px] tabular-nums">{value}</span>
    </Pill>
  )
}

/** The square between the winner's totals as they flow: a shade of the badge's own green (emerald-700). */
const WON_DOT = '#047857'

/** Whose hand won: the player's, a win or a blackjack; the dealer's, every one of the player's hands lost. */
export const handWon = (outcome?: Outcome | null) => outcome === 'win' || outcome === 'blackjack'
export const dealerWon = (outcomes: (Outcome | null)[]) => outcomes.length > 0 && outcomes.every((o) => o === 'lose' || o === 'bust')

const TINT = { go: 'bg-emerald-400 text-emerald-950', stop: 'bg-rose-500 text-white' }

type Icon = Parameters<typeof HugeiconsIcon>[0]['icon']

/** A labelled action's width: at least this, its padding narrower on a phone. */
const SIZE = 'min-w-[96px] max-sm:min-w-[74px] max-sm:px-4'
/** Set inside ActionRow's measure: each Action there is its label's box alone, with no glass. */
const Measuring = createContext(false)

/** An action: its label, or (`icon` and `label`, with `iconOnly`) its icon alone, round, the label said to a screen reader. */
export function Action({
  children,
  onClick,
  disabled,
  tinted,
  stop,
  hint,
  icon,
  label,
  iconOnly,
}: {
  children: ReactNode
  onClick: () => void
  disabled?: boolean
  tinted?: boolean
  stop?: boolean
  hint?: string
  icon?: Icon
  label?: string
  iconOnly?: boolean
}) {
  // In ActionRow's measure, its width and nothing more: glass there, hidden under the row that shows, would melt into it.
  if (useContext(Measuring)) return <span className={`inline-flex h-12 items-center px-6 text-[15px] font-semibold whitespace-nowrap ${SIZE}`}>{children}</span>
  if (iconOnly && icon)
    return (
      <GlassButton
        size="lg"
        material={tinted || stop ? 'tinted' : 'clear'}
        className={`w-12 !px-0 ${stop ? TINT.stop : tinted ? TINT.go : ''}`}
        disabled={disabled}
        onClick={onClick}
        aria-keyshortcuts={hint}
        aria-label={label}
        title={label}
        icon={<HugeiconsIcon icon={icon} />}
      />
    )
  return (
    <GlassButton
      size="lg"
      material={tinted || stop ? 'tinted' : 'clear'}
      className={`${SIZE} ${stop ? TINT.stop : tinted ? TINT.go : ''}`}
      disabled={disabled}
      onClick={onClick}
      aria-keyshortcuts={hint}
    >
      {children}
    </GlassButton>
  )
}

/**
 * A row of actions, with their labels where it has the room for them (`room`: the width it may take, CSS px), else
 * each its icon alone (a narrow phone; the column held sideways). `actions(iconOnly)` makes the row either way.
 */
export function ActionRow({ actions, room }: { actions: (iconOnly: boolean) => ReactNode; room: () => number }) {
  const probe = useRef<HTMLDivElement>(null)
  const [fits, setFits] = useState(true)
  useLayoutEffect(() => {
    const check = () => setFits(!!probe.current && probe.current.offsetWidth <= room())
    check()
    const seen = new ResizeObserver(check)
    if (probe.current) seen.observe(probe.current)
    addEventListener('resize', check)
    return () => {
      seen.disconnect()
      removeEventListener('resize', check)
    }
  })
  return (
    <div className="relative flex justify-center gap-2.5">
      {/* The row with its labels, out of sight: the width it would take. */}
      <div ref={probe} aria-hidden inert className="pointer-events-none invisible absolute top-0 left-0 flex w-max gap-2.5">
        <Measuring.Provider value>{actions(false)}</Measuring.Provider>
      </div>
      {actions(!fits)}
    </div>
  )
}
