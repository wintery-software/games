import type { ComponentProps, ElementType, ReactNode } from 'react'
import { cn } from 'cn'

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
import { glassOn, useLook } from '@/components/look'
import * as P from '@/components/plain'

// Every control the players use, from here: the kit's liquid glass (src/components/liquid-glass), or the same
// control in plain shadcn/ui (plain.tsx), as the player chose in the settings (look.ts). Each takes the glass's
// props; the plain one lets go of those that are the glass's alone.

/** The glass control, or its plain twin, as the player chose; typed as the glass one. `shape`: the class that draws the plain one in squares, on a screen that is so (styles/pixel.css). */
function either<C extends ElementType>(glass: C, plain: ElementType, name: string, shape?: string): C {
  const Either = (props: ComponentProps<C>): ReactNode => {
    const look = useLook()
    const Shown = (look === 'glass' ? glass : plain) as ElementType
    return look === 'pixel' && shape ? <Shown {...props} className={cn(shape, props.className)} /> : <Shown {...props} />
  }
  Either.displayName = name
  return Either as unknown as C
}

export const GlassButton = either(G.GlassButton, P.GlassButton, 'GlassButton', 'pixel-button')
export const GlassActionButton = either(GlassActionButtonG, P.GlassActionButton, 'GlassActionButton', 'pixel-button')
export const GlassButtonGroup = either(GGroup.GlassButtonGroup, P.GlassButtonGroup, 'GlassButtonGroup', 'pixel-tray')
export const GlassButtonGroupItem = either(GGroup.GlassButtonGroupItem, P.GlassButtonGroupItem, 'GlassButtonGroupItem', 'pixel-cell')
export const GlassBadge = either(G.GlassBadge, P.GlassBadge, 'GlassBadge', 'pixel-label')
export const GlassCard = either(G.GlassCard, P.GlassCard, 'GlassCard', 'pixel-panel')
export const GlassLens = either(G.GlassLens, P.GlassLens, 'GlassLens')
export const GlassInput = either(GlassInputG, P.GlassInput, 'GlassInput', 'pixel-field')
/** (The glass kit has no field of many lines: shadcn's in both looks.) */
export const GlassTextarea = either(P.GlassTextarea as (props: ComponentProps<'textarea'> & { onValueChange?: (v: string) => void }) => ReactNode, P.GlassTextarea, 'GlassTextarea', 'pixel-field')
export const GlassSelect = either(GlassSelectG, P.GlassSelect, 'GlassSelect', 'pixel-field')
export const GlassSearch = either(GlassSearchG, P.GlassSearch, 'GlassSearch')
export type { GlassSearchItem, GlassSearchLayer } from '@/components/liquid-glass/glass-search'
export const RangeSlider = either(GlassRangeSlider, P.RangeSlider, 'RangeSlider', 'pixel-slider')
/** (The glass kit has no upright one: shadcn's in both looks.) */
export const UprightSlider = either(P.UprightSlider, P.UprightSlider, 'UprightSlider', 'pixel-slider')
export const Switch = either(GlassSwitch, P.Switch, 'Switch', 'pixel-switch')

export const GlassMenu = either(GMenu.GlassMenu, P.GlassMenu, 'GlassMenu')
export const GlassMenuTrigger = either(GMenu.GlassMenuTrigger, P.GlassMenuTrigger, 'GlassMenuTrigger', 'pixel-button')
export const GlassMenuContent = either(GMenu.GlassMenuContent, P.GlassMenuContent, 'GlassMenuContent', 'pixel-panel')
export const GlassMenuItem = either(GMenu.GlassMenuItem, P.GlassMenuItem, 'GlassMenuItem')
export const GlassMenuCheckboxItem = either(GMenu.GlassMenuCheckboxItem, P.GlassMenuCheckboxItem, 'GlassMenuCheckboxItem')
export const GlassMenuRadioGroup = either(GMenu.GlassMenuRadioGroup, P.GlassMenuRadioGroup, 'GlassMenuRadioGroup')
export const GlassMenuRadioItem = either(GMenu.GlassMenuRadioItem, P.GlassMenuRadioItem, 'GlassMenuRadioItem')
export const GlassMenuGroup = either(GMenu.GlassMenuGroup, P.GlassMenuGroup, 'GlassMenuGroup')
export const GlassMenuLabel = either(GMenu.GlassMenuLabel, P.GlassMenuLabel, 'GlassMenuLabel')
export const GlassMenuSeparator = either(GMenu.GlassMenuSeparator, P.GlassMenuSeparator, 'GlassMenuSeparator')
export const GlassMenuSub = either(GMenu.GlassMenuSub, P.GlassMenuSub, 'GlassMenuSub')
export const GlassMenuSubTrigger = either(GMenu.GlassMenuSubTrigger, P.GlassMenuSubTrigger, 'GlassMenuSubTrigger')
export const GlassMenuSubContent = either(GMenu.GlassMenuSubContent, P.GlassMenuSubContent, 'GlassMenuSubContent', 'pixel-panel')

export const GlassDropdownMenu = either(GDropdown.GlassDropdownMenu, P.GlassDropdownMenu, 'GlassDropdownMenu')
export const GlassDropdownMenuTrigger = either(GDropdown.GlassDropdownMenuTrigger, P.GlassDropdownMenuTrigger, 'GlassDropdownMenuTrigger', 'pixel-button')
export const GlassDropdownMenuContent = either(GDropdown.GlassDropdownMenuContent, P.GlassDropdownMenuContent, 'GlassDropdownMenuContent', 'pixel-panel')
export const GlassDropdownMenuItem = either(GDropdown.GlassDropdownMenuItem, P.GlassDropdownMenuItem, 'GlassDropdownMenuItem')

export const GlassPopover = either(GPopover.GlassPopover, P.GlassPopover, 'GlassPopover')
export const GlassPopoverTrigger = either(GPopover.GlassPopoverTrigger, P.GlassPopoverTrigger, 'GlassPopoverTrigger', 'pixel-button')
export const GlassPopoverContent = either(GPopover.GlassPopoverContent, P.GlassPopoverContent, 'GlassPopoverContent', 'pixel-panel')
export const GlassPopoverTitle = either(GPopover.GlassPopoverTitle, P.GlassPopoverTitle, 'GlassPopoverTitle')
export const GlassPopoverClose = either(GPopover.GlassPopoverClose, P.GlassPopoverClose, 'GlassPopoverClose', 'pixel-button')

/** (The glass kit has no tooltip: shadcn's in both looks.) */
export { Tip, TipGroup } from '@/components/plain'

export const GlassDialog = either(GDialog.GlassDialog, P.GlassDialog, 'GlassDialog')
export const GlassDialogContent = either(GDialog.GlassDialogContent, P.GlassDialogContent, 'GlassDialogContent', 'pixel-panel')
export const GlassDialogTitle = either(GDialog.GlassDialogTitle, P.GlassDialogTitle, 'GlassDialogTitle')
export const GlassDialogDescription = either(GDialog.GlassDialogDescription, P.GlassDialogDescription, 'GlassDialogDescription')
export const GlassDialogFooter = either(GDialog.GlassDialogFooter, P.GlassDialogFooter, 'GlassDialogFooter')
export const GlassDialogClose = either(GDialog.GlassDialogClose, P.GlassDialogClose, 'GlassDialogClose', 'pixel-button')

type ToastOptions = { id?: string; duration?: number; description?: ReactNode; action?: { label: ReactNode; onAction: () => void } }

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
  const look = useLook()
  return look === 'glass' ? <GToast.GlassToaster toaster={toaster?.glass} {...props} /> : <P.GlassToaster toasterId={toaster?.id} {...props} className={cn(look === 'pixel' && 'pixel-toaster', props.className)} />
}
export const GlassToast = either(GToast.GlassToast, P.GlassToast, 'GlassToast')
export const GlassToastTitle = either(GToast.GlassToastTitle, P.GlassToastTitle, 'GlassToastTitle')

/** A word in a toast, in the toaster of the look chosen; one with the `id` of a toast still shown takes its place, its time begun again; `toast.dismiss` takes it away. */
export const toast = Object.assign((text: ReactNode, o: { id?: string; duration?: number } = {}) => (glassOn() ? GToast.toast(text, o) : P.toast(text, o)), {
  dismiss: (id?: string | number) => (glassOn() ? GToast.toast.dismiss(id as never) : P.toast.dismiss(id)),
})

/** The glass follows a move it is not told of (the kit's `followGlass`); with the plain look there is none to follow. */
export const followGlass = (el: Element) => {
  if (glassOn()) followGlassG(el)
}

export const setGlassTempo = G.setGlassTempo
