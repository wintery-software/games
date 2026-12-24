// The plain look (Settings.tsx): every kit control the site uses, drawn with shadcn/ui in place of the glass, with
// the same props (those for the glass alone are let go). components/kit.tsx draws these or the glass, as the player
// chose; nothing else imports this file.
import { createContext, useContext, useEffect, useRef, useState, type ReactElement, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Popover as PopoverPrimitive } from '@base-ui/react/popover'
import { toast as sonnerToast } from 'sonner'
import { cn } from 'cn'

import { AlertRoot, useFloatingWindow, useWindows, WindowContent, WindowRoot } from '@/components/FloatingWindow'
import { useLook } from '@/components/look'
import { Badge } from '@/components/ui/badge'
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from '@/components/ui/popover'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { Switch as ShadcnSwitch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'
import { Toaster } from '@/components/ui/sonner'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any

type GlassMaterial = 'clear' | 'tinted'

// shadcn/ui's controls as they come (its large size), at two changes for a phone: the kit's heights, 40 or 48 px, so a
// finger finds them (Apple's least is 44 pt; shadcn's are 28 to 36 px), and its filled secondary for the clear glass,
// as an outline is lost over a scene behind it.
const H = { sm: 'h-8', md: 'h-10', lg: 'h-12', xl: 'h-16' } as const
const variantOf = (material?: GlassMaterial) => (material === 'tinted' ? 'default' : 'secondary') as 'default' | 'secondary'

// ---- Buttons
export function GlassButton({ children, material = 'clear', size = 'md', icon, iconPosition = 'start', tint, pull, asChild, tempo, className = '', ...rest }: Any) {
  return (
    <Button variant={variantOf(material)} size="lg" className={cn(H[size as keyof typeof H], className)} {...rest}>
      {iconPosition === 'start' && icon}
      {children}
      {iconPosition === 'end' && icon}
    </Button>
  )
}

export function GlassActionButton({ children, onAction, onActionError, pendingLabel, successLabel, errorLabel, resetAfter = 0, resetKey, icon, sweep, material = 'clear', size = 'md', tint, disabled, className = '', ...rest }: Any) {
  const [state, setState] = useState<'idle' | 'pending' | 'success'>('idle')
  useEffect(() => setState('idle'), [resetKey])
  const run = async () => {
    setState('pending')
    try {
      await onAction()
      setState('success')
      if (resetAfter) setTimeout(() => setState('idle'), resetAfter)
    } catch (e) {
      setState('idle')
      onActionError?.(e)
    }
  }
  const label = state === 'pending' ? (pendingLabel ?? children) : state === 'success' ? (successLabel ?? children) : children
  return (
    <Button variant={variantOf(material)} disabled={disabled || state === 'pending'} size="lg" className={cn(H[size as keyof typeof H], className)} onClick={run} {...rest}>
      {label}
      {icon}
    </Button>
  )
}

// ---- A group of buttons, in one border
const GroupSize = createContext<keyof typeof H>('md')
const SQUARE = { sm: 'h-8 min-w-8', md: 'h-10 min-w-10', lg: 'h-12 min-w-12', xl: 'h-16 min-w-16' } as const
export function GlassButtonGroup({ children, orientation = 'horizontal', size = 'md', material, tint, disabled, loop, tempo, className = '', ...rest }: Any) {
  return (
    <GroupSize.Provider value={size}>
      <div role="group" className={cn('inline-flex items-center rounded-2xl bg-secondary', orientation === 'vertical' && 'flex-col', className)} {...rest}>
        {children}
      </div>
    </GroupSize.Provider>
  )
}
export function GlassButtonGroupItem({ children, asChild, reveal, className = '', type = 'button', ...rest }: Any) {
  const size = useContext(GroupSize)
  return (
    <Button type={type} variant="ghost" className={cn('px-0', SQUARE[size], className)} {...rest}>
      {children}
    </Button>
  )
}

// ---- Surfaces
export function GlassCard({ children, material, tint, blur, live, optics, className = '', ...rest }: Any) {
  return (
    <Card className={cn('flex-row gap-0 py-0 text-[inherit]', className)} {...rest}>
      {children}
    </Card>
  )
}

export function GlassBadge({ children, dotColor, speed, tint, className = '' }: Any) {
  return (
    <Badge variant="secondary" className={cn('gap-2', className)}>
      {dotColor && <span className="size-2 rounded-full" style={{ background: dotColor }} />}
      {children}
    </Badge>
  )
}

export const GlassLens = (_: Any) => null

// ---- Fields
export function GlassInput({ size = 'md', start, end, clearable, clearLabel, shake, material, tint, blur, optics, className = '', inputClassName = '', onValueChange, onChange, ...rest }: Any) {
  return (
    <div className={cn('flex items-center gap-2', className)}>
      {start}
      {/* 16 px, as Safari zooms into a smaller field when it takes focus (shadcn's is 14 px from 768 px wide: an iPad). */}
      <Input
        className={cn(size === 'lg' ? 'h-12' : size === 'sm' ? 'h-8' : 'h-10', 'text-[16px] md:text-[16px]', inputClassName)}
        onChange={(e) => {
          onChange?.(e)
          onValueChange?.(e.currentTarget.value)
        }}
        {...rest}
      />
      {end}
    </div>
  )
}

/** Many lines of text (code, a letter): 16 px, as the input's, and scrolled inside itself. */
export function GlassTextarea({ className = '', onValueChange, onChange, ...rest }: Any) {
  return (
    <Textarea
      className={cn('field-sizing-fixed text-[16px] md:text-[16px]', className)}
      onChange={(e) => {
        onChange?.(e)
        onValueChange?.(e.currentTarget.value)
      }}
      {...rest}
    />
  )
}

export function GlassSelect({ label, options, value, defaultValue, onValueChange, placeholder, disabled, name, tempo, className = '' }: Any) {
  const items = options.map((o: Any) => ({ value: o.value, label: o.label }))
  const isPixel = useLook() === 'pixel'
  return (
    <div className={cn('flex flex-col', className)}>
      <span>{label}</span>
      <Select items={items} value={value} defaultValue={defaultValue} onValueChange={(v: Any) => onValueChange?.(v)} disabled={disabled} name={name}>
        <SelectTrigger className="h-12 w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent className={isPixel ? 'pixel-panel' : undefined}>
          {options.map((o: Any) => (
            <SelectItem key={o.value} value={o.value} disabled={o.disabled}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

export function RangeSlider({ value, onChange, min = 0, max = 100, step = 1, label, name, className = '' }: Any) {
  return (
    <Slider
      aria-label={label}
      name={name}
      className={cn('w-[220px] py-3', className)}
      min={min}
      max={max}
      step={step}
      // (A list, or shadcn's draws two thumbs.)
      value={[value]}
      onValueChange={(v: Any) => onChange?.(Array.isArray(v) ? v[0] : v)}
    />
  )
}

/** Upright, the most at its top, as high and as wide as `className` has it: all of that takes the finger. */
export function UprightSlider({ value, onChange, min = 0, max = 100, step = 1, label, className }: { value: number; onChange?: (to: number) => void; min?: number; max?: number; step?: number; label: string; className?: string }) {
  return <Slider orientation="vertical" aria-label={label} min={min} max={max} step={step} value={[value]} onValueChange={(v) => onChange?.(typeof v === 'number' ? v : v[0])} className={cn('*:!min-h-0 *:!w-full', className)} />
}

export function Switch({ checked, onChange, label, disabled, name, className }: Any) {
  return <ShadcnSwitch className={className} aria-label={label || undefined} checked={checked} onCheckedChange={(v: boolean) => onChange?.(v)} disabled={disabled} name={name} />
}

// ---- Search: shadcn's Command, the field over its list, the layers as toggles under the field (one at a time, or
// none: every layer). It lists what the layers' `items` hold that the text is in, and what their `search` sends,
// each layer in order. The field is the kit's 48 px, its text 16 px (Safari zooms into a smaller field).
const fits = (item: Any, typed: string) => [item.label, ...(item.keywords ?? [])].some((w: string) => w.toLowerCase().includes(typed))

export function GlassSearch({ layers, label, placeholder, onAction, onQueryChange, defaultLayer = null, onLayerChange, empty = 'No results', limit = 50, className = '' }: Any) {
  const [query, setQuery] = useState('')
  const [layer, setLayer] = useState<string | null>(defaultLayer)
  const [remote, setRemote] = useState<Record<string, Any[]>>({})
  const active = query !== '' || layer !== null
  useEffect(() => {
    if (!active) return setRemote({})
    const abort = new AbortController()
    for (const l of layers.filter((l: Any) => l.search && (!layer || l.value === layer)))
      Promise.resolve()
        .then(() => l.search(query, abort.signal))
        .then((items: Any[]) => !abort.signal.aborted && setRemote((before) => ({ ...before, [l.value]: items })), () => {})
    return () => abort.abort()
  }, [query, layer, active])
  const typed = query.trim().toLowerCase()
  const rows = active
    ? layers
        .filter((l: Any) => !layer || l.value === layer)
        .flatMap((l: Any) => [...(l.items ?? []).filter((i: Any) => fits(i, typed)), ...(remote[l.value] ?? [])].map((item: Any) => ({ key: `${l.value}:${item.value}`, item, layer: l })))
        .slice(0, Math.max(1, limit))
    : []
  const type = (next: string) => {
    setQuery(next)
    onQueryChange?.(next)
  }
  return (
    <Command
      shouldFilter={false}
      label={label}
      className={cn('h-auto border shadow-md [&_[data-slot=command-input]]:text-[16px] [&_[data-slot=input-group]]:h-12!', className)}
      onKeyDown={(e) => {
        // Escape empties the field, then lets the layer go.
        if (e.key !== 'Escape' || (!query && !layer)) return
        e.preventDefault()
        if (query) type('')
        else {
          setLayer(null)
          onLayerChange?.(null)
        }
      }}
    >
      <CommandInput placeholder={placeholder} value={query} onValueChange={type} enterKeyHint="search" />
      <ToggleGroup
        aria-label={label}
        size="sm"
        className="flex-wrap px-2 pt-2 pb-1"
        value={layer ? [layer] : []}
        onValueChange={(v: string[]) => {
          setLayer(v[0] ?? null)
          onLayerChange?.(v[0] ?? null)
        }}
      >
        {layers.map((l: Any) => (
          <ToggleGroupItem key={l.value} value={l.value}>
            {l.icon}
            {l.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {active && (
        <CommandList>
          {rows.map((row: Any) => (
            <CommandItem
              key={row.key}
              value={row.key}
              disabled={row.item.disabled}
              className="min-h-11"
              onSelect={() =>
                Promise.resolve(onAction?.(row.item, row.layer)).then(
                  () => type(''),
                  () => {},
                )
              }
            >
              <span className="grid size-7 shrink-0 place-items-center">{row.item.icon ?? row.layer.icon}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium">{row.item.label}</span>
                {row.item.description && <span className="block truncate text-xs text-muted-foreground">{row.item.description}</span>}
              </span>
              {!layer && <span className="shrink-0 text-xs text-muted-foreground">{row.layer.label}</span>}
            </CommandItem>
          ))}
          <CommandEmpty>{empty}</CommandEmpty>
        </CommandList>
      )}
    </Command>
  )
}

// ---- Menus (GlassMenu and GlassDropdownMenu: both shadcn's DropdownMenu)
const TRIGGER = cn(buttonVariants({ variant: 'secondary', size: 'lg' }), 'h-12 min-w-12')

export function GlassMenu({ children, tempo, over, from, ...options }: Any) {
  return <DropdownMenu {...options}>{children}</DropdownMenu>
}
export function GlassMenuTrigger({ children, asChild, className = '', ...rest }: Any) {
  return (
    <DropdownMenuTrigger className={cn(TRIGGER, className)} {...rest}>
      {children}
    </DropdownMenuTrigger>
  )
}
export function GlassMenuContent({ children, className = '', side = 'bottom', align = 'start', sideOffset = 8, ...rest }: Any) {
  return (
    <DropdownMenuContent side={side} align={align} sideOffset={sideOffset} className={cn('w-auto min-w-48', className)} {...rest}>
      {children}
    </DropdownMenuContent>
  )
}
export function GlassMenuItem({ onSelect, destructive, value, className = '', ...rest }: Any) {
  return <DropdownMenuItem variant={destructive ? 'destructive' : 'default'} onClick={onSelect} className={className} {...rest} />
}
export function GlassMenuCheckboxItem({ value, className = '', ...rest }: Any) {
  return <DropdownMenuCheckboxItem className={className} {...rest} />
}
export function GlassMenuRadioGroup(props: Any) {
  return <DropdownMenuRadioGroup {...props} />
}
export function GlassMenuRadioItem({ closeOnSelect, ...rest }: Any) {
  return <DropdownMenuRadioItem closeOnClick={closeOnSelect} {...rest} />
}
export const GlassMenuGroup = (props: Any) => <DropdownMenuGroup {...props} />
export const GlassMenuLabel = (props: Any) => <DropdownMenuLabel {...props} />
export const GlassMenuSeparator = (props: Any) => <DropdownMenuSeparator {...props} />
export const GlassMenuSub = (props: Any) => <DropdownMenuSub {...props} />
export const GlassMenuSubTrigger = (props: Any) => <DropdownMenuSubTrigger {...props} />
export const GlassMenuSubContent = ({ sideOffset, alignOffset, ...rest }: Any) => <DropdownMenuSubContent {...rest} />

export const GlassDropdownMenu = GlassMenu
export const GlassDropdownMenuTrigger = GlassMenuTrigger
export const GlassDropdownMenuContent = GlassMenuContent
export const GlassDropdownMenuItem = GlassMenuItem
export const GlassDropdownMenuSeparator = GlassMenuSeparator

// ---- Popovers
export function GlassPopover({ children, from, tempo, ...options }: Any) {
  return <Popover {...options}>{children}</Popover>
}
export function GlassPopoverTrigger({ children, className = '', ...rest }: Any) {
  return (
    <PopoverTrigger className={cn(TRIGGER, className)} {...rest}>
      {children}
    </PopoverTrigger>
  )
}
export function GlassPopoverContent({ children, className = '', over, side = 'bottom', align = 'center', sideOffset = 8, ...rest }: Any) {
  return (
    <PopoverContent side={side} align={align} sideOffset={sideOffset} className={className} {...rest}>
      {children}
    </PopoverContent>
  )
}
export const GlassPopoverTitle = (props: Any) => <PopoverTitle {...props} />
export const GlassPopoverDescription = (props: Any) => <p {...props} />
export function GlassPopoverClose({ variant = 'quiet', className = '', ...rest }: Any) {
  return <PopoverPrimitive.Close render={<Button variant={variant === 'solid' ? 'default' : 'secondary'} size="lg" className={cn('h-10', className)} />} {...rest} />
}

// ---- Tips: shadcn's tooltip, more about one control, under the mouse
/** How long the mouse rests on a control before its tip shows (ms); on to its neighbour, the next shows at once. */
const TIP_DELAY_MS = 150
/** The popover's colours, for the tooltip's reversed ones: dark over a game, as all else there; its arrow (the one thing in it that has a side) too. */
const TIP = 'rounded-2xl bg-popover text-popover-foreground shadow-lg ring-1 ring-foreground/10 [&>[data-side]]:bg-popover [&>[data-side]]:fill-popover'
/** Controls side by side whose tips take turns. */
export const TipGroup = ({ children }: { children: ReactNode }) => <TooltipProvider delay={TIP_DELAY_MS}>{children}</TooltipProvider>

/**
 * A control (`children`, one element) and what is told of it (`content`; none: no tip). A finger has no hover: a tap
 * shows it, and the next tap anywhere takes it away, unless `isTapped` is false. Nothing shows while a button of the
 * mouse is down, as in a drag. `onPress`: what the control does; by a finger at the second tap, as the first shows the tip.
 */
export function Tip({ content, children, side = 'top', isTapped = true, onPress }: { content?: ReactNode; children: ReactElement; side?: 'top' | 'bottom' | 'left' | 'right'; isTapped?: boolean; onPress?: () => void }) {
  const [isOpen, setIsOpen] = useState(false)
  const wasOpen = useRef(false)
  /** By a finger: told by the press, as a click does not say it in Safari (there it is no PointerEvent). */
  const isTouch = useRef(false)
  const trigger = useRef<HTMLButtonElement>(null)
  const isShown = isOpen && !!content
  const isPixel = useLook() === 'pixel'
  useEffect(() => {
    if (!isShown) return
    const onDown = (e: PointerEvent) => {
      if (!trigger.current?.contains(e.target as Node)) setIsOpen(false)
    }
    addEventListener('pointerdown', onDown, true)
    return () => removeEventListener('pointerdown', onDown, true)
  }, [isShown])
  return (
    <Tooltip open={isShown} disableHoverablePopup onOpenChange={(open, { event }) => isTouch.current || setIsOpen(open && !(event as MouseEvent).buttons)}>
      <TooltipTrigger
        ref={trigger}
        render={children}
        // (What a finger opens only a finger shuts: the click that opens it would shut it again, in a window.)
        onPointerEnter={(e) => (isTouch.current = e.pointerType === 'touch')}
        onPointerDownCapture={(e) => {
          wasOpen.current = isShown
          isTouch.current = e.pointerType === 'touch'
        }}
        onClick={() => {
          if (isTapped && isTouch.current) setIsOpen(!wasOpen.current)
          if (!isTapped || !isTouch.current || wasOpen.current) onPress?.()
        }}
      />
      {content && (
        <TooltipContent side={side} sideOffset={8} className={cn(TIP, isPixel && 'pixel-label [&>[data-side]]:hidden')}>
          {content}
        </TooltipContent>
      )}
    </Tooltip>
  )
}

// ---- Dialogs. Held sideways a phone is short: the dialog keeps to the screen, closer to its edges, and scrolls.
const DIALOG = 'max-h-[calc(100dvh-1rem)] overflow-y-auto landscape-phone:gap-4 landscape-phone:p-4'
// In a game whose dialogs float (FloatingWindow.tsx) each is a window, known by its `data-window`, but for an `alert`.
export function GlassDialog({ alert, 'data-window': name, ...props }: Any) {
  const isFloating = !!useWindows()
  if (!isFloating) return <Dialog {...props} />
  return alert ? <AlertRoot {...props} /> : <WindowRoot name={name} {...props} />
}
export function GlassDialogContent({ children, className = '', dim, tint, blur, optics, inline, ...rest }: Any) {
  if (useFloatingWindow())
    return (
      <WindowContent className={cn(DIALOG, className)} {...rest}>
        {children}
      </WindowContent>
    )
  return (
    <HeldDialogContent className={className} {...rest}>
      {children}
    </HeldDialogContent>
  )
}
function HeldDialogContent({ children, className, ...rest }: Any) {
  const popup = useRef<HTMLDivElement>(null)
  // (As it opens the dialog has the focus itself, not the first of its buttons, which would be ringed for no reason; one to write in, its field.)
  const firstFocus = () => (popup.current?.querySelector('input, textarea') ? true : popup.current)
  return (
    <DialogContent ref={popup} showCloseButton={false} initialFocus={firstFocus} className={cn(DIALOG, className)} {...rest}>
      {children}
    </DialogContent>
  )
}
export const GlassDialogTitle = (props: Any) => <DialogTitle data-window-head="" {...props} />
export const GlassDialogDescription = (props: Any) => <DialogDescription {...props} />
export function GlassDialogFooter({ stack, className = '', ...rest }: Any) {
  return <DialogFooter className={cn('sm:flex-row', className)} {...rest} />
}
export function GlassDialogClose({ variant = 'quiet', className = '', type, action, ...rest }: Any) {
  const v = variant === 'solid' ? 'default' : variant === 'destructive' ? 'destructive' : 'secondary'
  const look = cn('h-10', className)
  if (type === 'submit') return <Button type="submit" variant={v} size="lg" className={look} {...rest} />
  return <DialogClose render={<Button variant={v} size="lg" className={look} />} {...rest} />
}

// ---- Toasts: sonner, as shadcn's docs set it up. A toaster of its own (`toasterId`) shows only its own toasts.
type ToastOptions = { id?: string; duration?: number; description?: ReactNode; action?: { label: ReactNode; onAction: () => void } }
const sonnerOptions = (o: ToastOptions, toasterId?: string) => ({
  ...(o.id && { id: o.id }),
  duration: o.duration,
  description: o.description as Any,
  action: o.action && { label: o.action.label, onClick: () => o.action!.onAction() },
  toasterId,
})
/** The toasts of the toaster `toasterId` (none: the page's own). */
export const toastOn = (toasterId?: string) =>
  Object.assign((text: ReactNode, o: ToastOptions = {}) => sonnerToast(text as Any, sonnerOptions(o, toasterId)), {
    error: (text: ReactNode, o: ToastOptions = {}) => sonnerToast.error(text as Any, sonnerOptions(o, toasterId)),
    dismiss: (id?: string | number) => void sonnerToast.dismiss(id),
  })
export const toast = toastOn()
export function GlassToaster({ side = 'top', align = 'center', offset, maxVisible, toasterId, className = '' }: Any) {
  // (Under 600 px wide sonner keeps to `mobileOffset`, 16 px from the edge by default: the offset from the side it
  // stands at holds there too, so a game's toasts stay under its top bar on a phone.)
  const mobileOffset = typeof offset === 'number' ? { [side]: offset } : offset
  // At the end of the page, as the dialogs are: left in its screen, it would lie under them, whatever its z-index.
  const [body, setBody] = useState<HTMLElement | null>(null)
  useEffect(() => setBody(document.body), [])
  if (!body) return null
  return createPortal(<Toaster id={toasterId} theme="dark" position={`${side}-${align}` as Any} offset={offset} mobileOffset={mobileOffset} visibleToasts={maxVisible} className={className} />, body)
}
export const GlassToast = (_: Any) => null
export const GlassToastTitle = (_: Any) => null
