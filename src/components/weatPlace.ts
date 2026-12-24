import type { MouseEvent } from 'react'
import { cn } from 'cn'

import { CHOSEN } from '@/components/accent'

// A place for a thing, in the pack, a store, a shop or on the body: a little lighter (`--lit`) under the mouse, where
// the keys have come to, and where what is dragged would go; never a ring.

const PLACE = '[--lit:color-mix(in_oklch,var(--secondary),var(--foreground)_10%)] focus-visible:border-transparent focus-visible:bg-(--lit) focus-visible:ring-0 active:not-aria-[haspopup]:translate-y-0 dark:focus-visible:bg-(--lit)'
const PLACE_CHOSEN = `${CHOSEN} [--lit:var(--color-sky-300)] hover:text-sky-950 dark:[--lit:var(--color-sky-200)] dark:hover:text-sky-950`
const HOVER = 'hover:bg-(--lit) dark:hover:bg-(--lit)'
const UNDER = 'bg-(--lit) hover:bg-(--lit) dark:bg-(--lit) dark:hover:bg-(--lit)'

/** The places of a store, nine in a row, with a faint line between them: each draws its own at its left and its top, and those round the edge are cut off. */
export const PLACES =
  'grid grid-cols-9 gap-0 overflow-hidden *:relative *:before:pointer-events-none *:before:absolute *:before:-inset-0.5 *:before:border-t *:before:border-l *:before:border-foreground/10'

/** How a place looks. `drag`: a thing is dragged, and would go here, or not; the mouse lights none then. */
export const placeLook = (isOn: boolean, drag: 'here' | 'elsewhere' | null = null) => cn(PLACE, isOn && PLACE_CHOSEN, !drag && HOVER, drag === 'here' && UNDER)

/** The mouse leaves no focus on a place, which the next key pressed would show there. */
export function keepNoFocus(e: MouseEvent<HTMLElement>) {
  e.preventDefault()
  const dialog = e.currentTarget.closest<HTMLElement>('[role=dialog]')
  // (In a window beside the game the keys stay the game's.)
  if (dialog && dialog.dataset.beside === undefined) dialog.focus({ preventScroll: true })
  else (document.activeElement as HTMLElement | null)?.blur()
}
