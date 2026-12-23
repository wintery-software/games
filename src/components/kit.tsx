import type { ComponentProps, ElementType, ReactNode } from 'react'

import * as G from '@/components/liquid-glass'
import { RangeSlider as GlassRangeSlider } from '@/components/liquid-glass/controls/RangeSlider'
import { Switch as GlassSwitch } from '@/components/liquid-glass/controls/Switch'
import { GlassActionButton as GlassActionButtonG } from '@/components/liquid-glass/glass-action-button'
import * as GDialog from '@/components/liquid-glass/glass-dialog'
import * as GDropdown from '@/components/liquid-glass/glass-dropdown-menu'
import * as GGroup from '@/components/liquid-glass/glass-button-group'
import { GlassInput as GlassInputG } from '@/components/liquid-glass/glass-input'
import { followGlass as followGlassG } from '@/components/liquid-glass/glass-layer'
import * as GMenu from '@/components/liquid-glass/glass-menu'
import * as GPopover from '@/components/liquid-glass/glass-popover'
import { GlassSearch as GlassSearchG } from '@/components/liquid-glass/glass-search'
import { GlassSelect as GlassSelectG } from '@/components/liquid-glass/glass-select'
import * as GToast from '@/components/liquid-glass/glass-toast'
import { glassOn, useGlass } from '@/components/look'
import * as P from '@/components/plain'

// Every control the players use, from here: the kit's liquid glass (src/components/liquid-glass), or the same
// control in plain shadcn/ui (plain.tsx), as the player chose in the settings (look.ts). Each takes the glass's
// props; the plain one lets go of those that are the glass's alone.

/** The glass control, or its plain twin, as the player chose; typed as the glass one. */
function either<C extends ElementType>(glass: C, plain: ElementType, name: string): C {
  const Either = (props: ComponentProps<C>): ReactNode => {
    const Shown = (useGlass() ? glass : plain) as ElementType
    return <Shown {...props} />
  }
  Either.displayName = name
  return Either as unknown as C
}

export const GlassButton = either(G.GlassButton, P.GlassButton, 'GlassButton')
export const GlassActionButton = either(GlassActionButtonG, P.GlassActionButton, 'GlassActionButton')
export const GlassButtonGroup = either(GGroup.GlassButtonGroup, P.GlassButtonGroup, 'GlassButtonGroup')
export const GlassButtonGroupItem = either(GGroup.GlassButtonGroupItem, P.GlassButtonGroupItem, 'GlassButtonGroupItem')
export const GlassBadge = either(G.GlassBadge, P.GlassBadge, 'GlassBadge')
export const GlassCard = either(G.GlassCard, P.GlassCard, 'GlassCard')
export const GlassLens = either(G.GlassLens, P.GlassLens, 'GlassLens')
export const GlassInput = either(GlassInputG, P.GlassInput, 'GlassInput')
/** (The glass kit has no field of many lines: shadcn's in both looks.) */
export const GlassTextarea = P.GlassTextarea as (props: ComponentProps<'textarea'> & { onValueChange?: (v: string) => void }) => ReactNode
export const GlassSelect = either(GlassSelectG, P.GlassSelect, 'GlassSelect')
export const GlassSearch = either(GlassSearchG, P.GlassSearch, 'GlassSearch')
export type { GlassSearchItem, GlassSearchLayer } from '@/components/liquid-glass/glass-search'
export const RangeSlider = either(GlassRangeSlider, P.RangeSlider, 'RangeSlider')
export const Switch = either(GlassSwitch, P.Switch, 'Switch')

export const GlassMenu = either(GMenu.GlassMenu, P.GlassMenu, 'GlassMenu')
export const GlassMenuTrigger = either(GMenu.GlassMenuTrigger, P.GlassMenuTrigger, 'GlassMenuTrigger')
export const GlassMenuContent = either(GMenu.GlassMenuContent, P.GlassMenuContent, 'GlassMenuContent')
export const GlassMenuItem = either(GMenu.GlassMenuItem, P.GlassMenuItem, 'GlassMenuItem')
export const GlassMenuCheckboxItem = either(GMenu.GlassMenuCheckboxItem, P.GlassMenuCheckboxItem, 'GlassMenuCheckboxItem')
export const GlassMenuRadioGroup = either(GMenu.GlassMenuRadioGroup, P.GlassMenuRadioGroup, 'GlassMenuRadioGroup')
export const GlassMenuRadioItem = either(GMenu.GlassMenuRadioItem, P.GlassMenuRadioItem, 'GlassMenuRadioItem')
export const GlassMenuGroup = either(GMenu.GlassMenuGroup, P.GlassMenuGroup, 'GlassMenuGroup')
export const GlassMenuLabel = either(GMenu.GlassMenuLabel, P.GlassMenuLabel, 'GlassMenuLabel')
export const GlassMenuSeparator = either(GMenu.GlassMenuSeparator, P.GlassMenuSeparator, 'GlassMenuSeparator')
export const GlassMenuSub = either(GMenu.GlassMenuSub, P.GlassMenuSub, 'GlassMenuSub')
export const GlassMenuSubTrigger = either(GMenu.GlassMenuSubTrigger, P.GlassMenuSubTrigger, 'GlassMenuSubTrigger')
export const GlassMenuSubContent = either(GMenu.GlassMenuSubContent, P.GlassMenuSubContent, 'GlassMenuSubContent')

export const GlassDropdownMenu = either(GDropdown.GlassDropdownMenu, P.GlassDropdownMenu, 'GlassDropdownMenu')
export const GlassDropdownMenuTrigger = either(GDropdown.GlassDropdownMenuTrigger, P.GlassDropdownMenuTrigger, 'GlassDropdownMenuTrigger')
export const GlassDropdownMenuContent = either(GDropdown.GlassDropdownMenuContent, P.GlassDropdownMenuContent, 'GlassDropdownMenuContent')
export const GlassDropdownMenuItem = either(GDropdown.GlassDropdownMenuItem, P.GlassDropdownMenuItem, 'GlassDropdownMenuItem')

export const GlassPopover = either(GPopover.GlassPopover, P.GlassPopover, 'GlassPopover')
export const GlassPopoverTrigger = either(GPopover.GlassPopoverTrigger, P.GlassPopoverTrigger, 'GlassPopoverTrigger')
export const GlassPopoverContent = either(GPopover.GlassPopoverContent, P.GlassPopoverContent, 'GlassPopoverContent')
export const GlassPopoverTitle = either(GPopover.GlassPopoverTitle, P.GlassPopoverTitle, 'GlassPopoverTitle')
export const GlassPopoverClose = either(GPopover.GlassPopoverClose, P.GlassPopoverClose, 'GlassPopoverClose')

/** (The glass kit has no tooltip: shadcn's in both looks.) */
export { Tip, TipGroup } from '@/components/plain'

export const GlassDialog = either(GDialog.GlassDialog, P.GlassDialog, 'GlassDialog')
export const GlassDialogContent = either(GDialog.GlassDialogContent, P.GlassDialogContent, 'GlassDialogContent')
export const GlassDialogTitle = either(GDialog.GlassDialogTitle, P.GlassDialogTitle, 'GlassDialogTitle')
export const GlassDialogDescription = either(GDialog.GlassDialogDescription, P.GlassDialogDescription, 'GlassDialogDescription')
export const GlassDialogFooter = either(GDialog.GlassDialogFooter, P.GlassDialogFooter, 'GlassDialogFooter')
export const GlassDialogClose = either(GDialog.GlassDialogClose, P.GlassDialogClose, 'GlassDialogClose')

type ToastOptions = { duration?: number; description?: ReactNode; action?: { label: ReactNode; onAction: () => void } }

/** A toaster of its own (the kit's `createToaster`), for a `GlassToaster` given it as `toaster`: its toasts show only there. */
export type Toaster = ReturnType<typeof createToaster>

let toasters = 0

export function createToaster() {
  const glass = GToast.createToaster()
  const id = `toaster-${++toasters}`
  const plain = P.toastOn(id)
  return Object.assign((text: ReactNode, o: ToastOptions = {}) => (glassOn() ? glass(text, o) : plain(text, o)), {
    error: (text: ReactNode, o: ToastOptions = {}) => (glassOn() ? glass.error(text, o) : plain.error(text, o)),
    dismiss: (id?: string | number) => (glassOn() ? glass.dismiss(id as never) : plain.dismiss(id)),
    glass,
    id,
  })
}

/** The toaster, the page's own or one made by `createToaster` (`toaster`). */
export function GlassToaster({ toaster, ...props }: Omit<ComponentProps<typeof GToast.GlassToaster>, 'toaster'> & { toaster?: Toaster }) {
  return useGlass() ? <GToast.GlassToaster toaster={toaster?.glass} {...props} /> : <P.GlassToaster toasterId={toaster?.id} {...props} />
}
export const GlassToast = either(GToast.GlassToast, P.GlassToast, 'GlassToast')
export const GlassToastTitle = either(GToast.GlassToastTitle, P.GlassToastTitle, 'GlassToastTitle')

/** A word in a toast, in the toaster of the look chosen; `toast.dismiss` takes it away. */
export const toast = Object.assign((text: ReactNode, o: { duration?: number } = {}) => (glassOn() ? GToast.toast(text, o) : P.toast(text, o)), {
  dismiss: (id?: string | number) => (glassOn() ? GToast.toast.dismiss(id as never) : P.toast.dismiss(id)),
})

/** The glass follows a move it is not told of (the kit's `followGlass`); with the plain look there is none to follow. */
export const followGlass = (el: Element) => {
  if (glassOn()) followGlassG(el)
}

export const setGlassTempo = G.setGlassTempo
