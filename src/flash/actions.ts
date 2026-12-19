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

// What a key does in a Flash game, as games.json names it: one of the stick's four ways, or a button's
// action, whose name and icon are here. games.json never names an icon: another icon library changes only
// this file.

export const WAYS = ['up', 'right', 'down', 'left'] as const
export type Way = (typeof WAYS)[number]

export const BUTTON_ACTIONS = ['fire', 'item', 'select', 'restart', 'jump', 'bomb', 'pause', 'confirm', 'cancel'] as const
export type ButtonAction = (typeof BUTTON_ACTIONS)[number]

export type Action = Way | ButtonAction

/** Each button's name (its accessible label) and icon. */
export const BUTTONS: Record<ButtonAction, { label: string; icon: IconSvgElement }> = {
  fire: { label: '射击', icon: Fire03Icon },
  item: { label: '道具', icon: Backpack03Icon },
  select: { label: '选择', icon: ArrowDataTransferHorizontalIcon },
  restart: { label: '重新开始', icon: RepeatIcon },
  jump: { label: '跳', icon: ArrowUpDoubleIcon },
  bomb: { label: '炸弹', icon: BombIcon },
  pause: { label: '暂停', icon: PauseIcon },
  confirm: { label: '确定', icon: Tick02Icon },
  cancel: { label: '取消', icon: Cancel01Icon },
}

export const isWay = (a: Action): a is Way => (WAYS as readonly string[]).includes(a)
