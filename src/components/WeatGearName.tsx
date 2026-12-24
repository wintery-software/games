import { cn } from 'cn'

import { QUALITY_CELL, QUALITY_TEXT } from '@/components/weatQuality'
import type { Stack } from '@/weat/gear'
import type { Quality } from '@/weat/quality'
import { namePartsOf } from '@/weat/say'

/** A thing's name: its quality's word in the quality's colour (`isPlain`: in none, on a ground of the accent's), the rest as what is round it. */
export function GearName({ stack, isPlain }: { stack: Pick<Stack, 'kind' | 'q'>; isPlain?: boolean }) {
  const [before, word, after] = namePartsOf(stack)
  return (
    <>
      {before}
      {word && <span className={isPlain ? undefined : QUALITY_TEXT[stack.q ?? 0]}>{word}</span>}
      {/* (Where it breaks, if it must.) */}
      {word && <wbr />}
      {after}
    </>
  )
}

/** Laid in the place a thing is in (`relative`), under its picture: its quality's colour; of the plainest, nothing. `isOn`: the place is the one chosen, on the accent's ground. */
export const QualityMark = ({ q, isOn }: { q?: Quality; isOn?: boolean }) => !!q && <span className={cn('absolute inset-1 rounded-lg ring-[1.5px] ring-inset max-sm:inset-x-px', QUALITY_CELL[q], isOn && 'bg-transparent')} />
