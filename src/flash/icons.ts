import type { IconSvgElement } from '@hugeicons/react'
import {
  ArrowDataTransferHorizontalIcon,
  ArrowUpDoubleIcon,
  Backpack03Icon,
  BombIcon,
  Cancel01Icon,
  Fire03Icon,
  PauseIcon,
  RepeatIcon,
  Tick02Icon,
} from '@hugeicons/core-free-icons'

// What a Flash game's button does, as games.json names it, and the icon each wears. The names are the
// buttons' own, not an icon library's: another library changes only this file.

export const BUTTON_ICONS = ['fire', 'item', 'switch', 'restart', 'jump', 'bomb', 'pause', 'confirm', 'cancel'] as const

export type ButtonIcon = (typeof BUTTON_ICONS)[number]

export const ICONS: Record<ButtonIcon, IconSvgElement> = {
  fire: Fire03Icon,
  item: Backpack03Icon,
  switch: ArrowDataTransferHorizontalIcon,
  restart: RepeatIcon,
  jump: ArrowUpDoubleIcon,
  bomb: BombIcon,
  pause: PauseIcon,
  confirm: Tick02Icon,
  cancel: Cancel01Icon,
}
