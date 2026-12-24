import type { Quality } from '@/weat/quality'

// The colours of weat/quality.ts on the page (styles/colours.css). The plainest has none.

/** A thing's name. */
export const QUALITY_TEXT: Record<Quality, string> = {
  0: '',
  1: 'text-quality-1',
  2: 'text-quality-2',
  3: 'text-quality-3',
  4: 'text-quality-4',
}
/** The place it is in. */
export const QUALITY_CELL: Record<Quality, string> = {
  0: '',
  1: 'bg-quality-cell-1/20 ring-quality-cell-1',
  2: 'bg-quality-cell-2/20 ring-quality-cell-2',
  3: 'bg-quality-cell-3/20 ring-quality-cell-3',
  4: 'bg-quality-cell-4/20 ring-quality-cell-4',
}
