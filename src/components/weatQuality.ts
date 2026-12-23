import type { Quality } from '@/weat/quality'

// The colours of weat/quality.ts on the page, light and dark. The plainest has none.

/** A thing's name. */
export const QUALITY_TEXT: Record<Quality, string> = {
  0: '',
  1: 'text-blue-600 dark:text-blue-400',
  2: 'text-purple-600 dark:text-purple-400',
  3: 'text-orange-600 dark:text-orange-400',
  4: 'text-red-600 dark:text-red-400',
}
/** The place it is in. */
export const QUALITY_CELL: Record<Quality, string> = {
  0: '',
  1: 'bg-blue-500/20 ring-blue-500',
  2: 'bg-purple-500/20 ring-purple-500',
  3: 'bg-orange-500/20 ring-orange-500',
  4: 'bg-red-500/20 ring-red-500',
}
