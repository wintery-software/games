// The plain look (Settings.tsx): every kit control the site uses, drawn with shadcn/ui in place of the glass, with
// the same props (those for the glass alone are let go). components/kit.tsx draws these or the glass, as the player
// chose; nothing else imports this file.
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { Popover as PopoverPrimitive } from '@base-ui/react/popover'
import { toast as sonnerToast } from 'sonner'
import { cn } from 'cn'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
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
import { Toaster } from '@/components/ui/sonner'

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any

type GlassMaterial = 'clear' | 'tinted'

const H = { sm: 'h-8 px-4 text-[13px]', md: 'h-10 px-5 text-sm', lg: 'h-12 px-6 text-[15px]', xl: 'h-16 px-8 text-lg' } as const
const BTN = 'rounded-full gap-2 [&_svg]:size-[18px]'
const variantOf = (material?: GlassMaterial) => (material === 'tinted' ? 'default' : 'outline') as 'default' | 'outline'

// ---- Buttons
export function GlassButton({ children, material = 'clear', size = 'md', icon, iconPosition = 'start', tint, pull, asChild, tempo, className = '', ...rest }: Any) {
  return (
    <Button variant={variantOf(material)} className={cn(BTN, H[size as keyof typeof H], className)} {...rest}>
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
    <Button variant={variantOf(material)} disabled={disabled || state === 'pending'} className={cn(BTN, H[size as keyof typeof H], className)} onClick={run} {...rest}>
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
      <div role="group" className={cn('inline-flex items-center rounded-full border border-border bg-background dark:border-input dark:bg-input/30', orientation === 'vertical' && 'flex-col', className)} {...rest}>
        {children}
      </div>
    </GroupSize.Provider>
  )
}
export function GlassButtonGroupItem({ children, asChild, reveal, className = '', type = 'button', ...rest }: Any) {
  const size = useContext(GroupSize)
  return (
    <Button type={type} variant="ghost" className={cn('rounded-full px-0 [&_svg]:size-[18px]', SQUARE[size], className)} {...rest}>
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
      <Input
        className={cn(size === 'lg' ? 'h-12' : size === 'sm' ? 'h-8' : 'h-10', 'rounded-full px-4 text-[16px]', inputClassName)}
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

export function GlassSelect({ label, options, value, defaultValue, onValueChange, placeholder, disabled, name, tempo, className = '' }: Any) {
  const items = options.map((o: Any) => ({ value: o.value, label: o.label }))
  return (
    <div className={cn('flex flex-col', className)}>
      <span>{label}</span>
      <Select items={items} value={value} defaultValue={defaultValue} onValueChange={(v: Any) => onValueChange?.(v)} disabled={disabled} name={name}>
        <SelectTrigger className="h-12 w-full rounded-full px-4">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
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
      value={value}
      onValueChange={(v: Any) => onChange?.(Array.isArray(v) ? v[0] : v)}
    />
  )
}

export function Switch({ checked, onChange, label, disabled, name }: Any) {
  return <ShadcnSwitch aria-label={label || undefined} checked={checked} onCheckedChange={(v: boolean) => onChange?.(v)} disabled={disabled} name={name} />
}

// ---- Menus (GlassMenu and GlassDropdownMenu: both shadcn's DropdownMenu)
const TRIGGER = 'inline-flex h-12 min-w-12 items-center justify-center gap-2 rounded-full border border-border bg-background px-4 text-sm font-medium dark:border-input dark:bg-input/30 [&_svg]:size-[18px] disabled:opacity-50'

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
  return <PopoverPrimitive.Close render={<Button variant={variant === 'solid' ? 'default' : 'outline'} className={cn('h-10 rounded-full', className)} />} {...rest} />
}

// ---- Dialogs. Held sideways a phone is short: the dialog keeps to the screen, closer to its edges, and scrolls.
const DIALOG = 'max-h-[calc(100dvh-1rem)] overflow-y-auto landscape-phone:gap-4 landscape-phone:p-4'
export function GlassDialog({ alert, ...props }: Any) {
  return <Dialog {...props} />
}
export function GlassDialogContent({ children, className = '', dim, tint, blur, optics, inline, ...rest }: Any) {
  return (
    <DialogContent showCloseButton={false} className={cn(DIALOG, className)} {...rest}>
      {children}
    </DialogContent>
  )
}
export const GlassDialogTitle = (props: Any) => <DialogTitle {...props} />
export const GlassDialogDescription = (props: Any) => <DialogDescription {...props} />
export function GlassDialogFooter({ stack, className = '', ...rest }: Any) {
  return <DialogFooter className={cn('sm:flex-row', className)} {...rest} />
}
export function GlassDialogClose({ variant = 'quiet', className = '', type, action, ...rest }: Any) {
  const v = variant === 'solid' ? 'default' : variant === 'destructive' ? 'destructive' : 'outline'
  const look = cn('h-10 rounded-full px-5', className)
  if (type === 'submit') return <Button type="submit" variant={v} className={look} {...rest} />
  return <DialogClose render={<Button variant={v} className={look} />} {...rest} />
}

// ---- Toasts: sonner, as shadcn's docs set it up. A toaster of its own (`toasterId`) shows only its own toasts.
type ToastOptions = { duration?: number; description?: ReactNode; action?: { label: ReactNode; onAction: () => void } }
const sonnerOptions = (o: ToastOptions, toasterId?: string) => ({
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
  return <Toaster id={toasterId} theme="dark" position={`${side}-${align}` as Any} offset={offset} visibleToasts={maxVisible} className={className} />
}
export const GlassToast = (_: Any) => null
export const GlassToastTitle = (_: Any) => null
