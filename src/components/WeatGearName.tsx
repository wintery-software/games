import { QUALITY_TEXT } from '@/components/weatQuality'
import { namePartsOf, type Stack } from '@/weat/gear'

/** A thing's name: its quality's word in the quality's colour, the rest as what is round it. */
export function GearName({ stack }: { stack: Pick<Stack, 'kind' | 'q'> }) {
  const [word, rest] = namePartsOf(stack)
  return (
    <>
      {word && <span className={QUALITY_TEXT[stack.q ?? 0]}>{word}</span>}
      {rest}
    </>
  )
}
