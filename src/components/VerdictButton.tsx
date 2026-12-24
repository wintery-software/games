import type { ComponentProps } from 'react'
import { cn } from 'cn'

import { Button } from '@/components/ui/button'

// One of the two that decide a thing on the admin screens, taken or not: the yes green, the no red, as such a thing is in its
// badge once it is decided (StateBadge.tsx). A button that only goes back (取消) decides nothing: that is a plain Button.

const LOOKS = {
  yes: { open: 'bg-state-done/15 text-state-done hover:bg-state-done/25', chosen: 'bg-state-done text-background hover:bg-state-done/85' },
  no: { open: 'bg-state-failed/15 text-state-failed hover:bg-state-failed/25', chosen: 'bg-state-failed text-background hover:bg-state-failed/85' },
}

/** `isChosen`: of a verdict that stays and may be changed, whether it is this one. */
export const VerdictButton = ({ is, isChosen, className, ...props }: Omit<ComponentProps<typeof Button>, 'variant' | 'className'> & { is: 'yes' | 'no'; isChosen?: boolean; className?: string }) => (
  <Button variant="secondary" aria-pressed={isChosen} className={cn(LOOKS[is][isChosen ? 'chosen' : 'open'], className)} {...props} />
)
