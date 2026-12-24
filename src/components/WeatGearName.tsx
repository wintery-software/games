import { QUALITY_TEXT } from '@/components/weatQuality'
import type { Stack } from '@/weat/gear'
import { namePartsOf } from '@/weat/say'

/** A thing's name: its quality's word in the quality's colour (`isPlain`: in none, on a ground of the accent's), the rest as what is round it. */
export function GearName({ stack, isPlain }: { stack: Pick<Stack, 'kind' | 'q'>; isPlain?: boolean }) {
  const [word, rest] = namePartsOf(stack)
  return (
    <>
      {word && <span className={isPlain ? undefined : QUALITY_TEXT[stack.q ?? 0]}>{word}</span>}
      {/* (Where it breaks, if it must.) */}
      {word && <wbr />}
      {rest}
    </>
  )
}
