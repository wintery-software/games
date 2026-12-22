import { useId, type ReactNode } from 'react'
import { ArrowLeft01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassButton, setGlassTempo } from '@/components/kit'
import { go } from '@/components/nav'
import { BALL_COLORS, isStripe } from '@/billiards/table'
// Before the kit's engine is made: the 3d glass renderer follows it from the start (glassTap.ts).
import '@/shared/glassTap'

// Every glass motion on the site plays at the kit's quick tempo. Every page's island loads this file.
setGlassTempo('quick')

/** The tiles' backgrounds: the billiards cloth, the card room's, the puzzles' and the Flash room's. */
export const FELT_TILE = 'bg-[radial-gradient(120%_100%_at_50%_25%,#1b7347,#0a3a22)]'
export const CASINO_TILE = 'bg-[radial-gradient(120%_100%_at_50%_25%,#16684a,#082b1f)]'
/** The puzzles' tile: slate, as their board stands in the dark. */
export const PUZZLE_TILE = 'bg-[radial-gradient(120%_100%_at_50%_25%,#334155,#0f172a)]'
/** The Flash room's tile: a deep red, as an old Flash player's was. */
export const FLASH_TILE = 'bg-[radial-gradient(120%_100%_at_50%_25%,#7f1d1d,#2a0a0a)]'
/** The shared world's: its night sky over grass. */
export const WORLD_TILE = 'bg-[radial-gradient(120%_100%_at_50%_25%,#3f7a4a,#0f2a2c)]'

/** A billiard ball, flat but lit. Every ball but the cue wears its white spot; `number` prints the number on it. */
export function BallIcon({ n, size = 20, number = false, className = '' }: { n: number; size?: number; number?: boolean; className?: string }) {
  const id = useId().replace(/:/g, '')
  const color = BALL_COLORS[n]
  const stripe = isStripe(n)
  return (
    <svg viewBox="0 0 20 20" width={size} height={size} className={className} aria-hidden>
      <defs>
        <clipPath id={`c${id}`}>
          <circle cx="10" cy="10" r="10" />
        </clipPath>
        <radialGradient id={`g${id}`} cx="34%" cy="28%" r="80%">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.7" />
          <stop offset="0.28" stopColor="#ffffff" stopOpacity="0" />
          <stop offset="1" stopColor="#020617" stopOpacity="0.45" />
        </radialGradient>
      </defs>
      <g clipPath={`url(#c${id})`}>
        <rect width="20" height="20" fill={stripe || n === 0 ? '#f6f6f0' : color} />
        {stripe && <rect y="5.2" width="20" height="9.6" fill={color} />}
        {n !== 0 && <circle cx="10" cy="10" r="4.4" fill="#f6f6f0" />}
        {number && n !== 0 && (
          <text x="10" y="10.4" textAnchor="middle" dominantBaseline="middle" fontSize={n >= 10 ? 4.6 : 5.6} fontWeight="600" fill="#0f172a" fontFamily="Geist, ui-sans-serif, sans-serif">
            {n}
          </text>
        )}
      </g>
      <circle cx="10" cy="10" r="10" fill={`url(#g${id})`} />
    </svg>
  )
}

/** An icon alone, round: `w-10 !px-0` at `md` as the kit's docs write it, `w-12` at `lg` (a 48 px row). */
export function BackButton({ href, label, size = 'md' }: { href: string; label: string; size?: 'md' | 'lg' }) {
  return (
    <GlassButton size={size} material="clear" aria-label={label} onClick={() => go(href)} className={`!px-0 ${size === 'lg' ? 'w-12' : 'w-10'}`}>
      <HugeiconsIcon icon={ArrowLeft01Icon} />
    </GlassButton>
  )
}

export function Brand({ children }: { children?: ReactNode }) {
  return (
    <span className="flex items-center gap-2.5 text-[16px] font-semibold tracking-[-0.01em]">
      <img src="/favicon.svg" alt="" width="26" height="26" className="rounded-[7px]" />
      {children ?? 'Games'}
    </span>
  )
}
