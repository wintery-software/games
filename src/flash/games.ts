import type { IconSvgElement } from '@hugeicons/react'
import { ArrowDataTransferHorizontalIcon, Backpack03Icon, Fire03Icon, RepeatIcon } from '@hugeicons/core-free-icons'

// The Flash games: the original SWF files (public/flash), each played in Ruffle (ruffle.ts), and how a
// phone plays them without a keyboard: a stick for the arrow keys and a button for each other key the
// game uses (Pad.tsx).

/** A key on the keyboard, as the browser names it (KeyboardEvent `key`, `code` and the old `keyCode`). */
export type Key = { key: string; code: string; keyCode: number }

export const KEYS = {
  left: { key: 'ArrowLeft', code: 'ArrowLeft', keyCode: 37 },
  up: { key: 'ArrowUp', code: 'ArrowUp', keyCode: 38 },
  right: { key: 'ArrowRight', code: 'ArrowRight', keyCode: 39 },
  down: { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40 },
  space: { key: ' ', code: 'Space', keyCode: 32 },
  z: { key: 'z', code: 'KeyZ', keyCode: 90 },
  x: { key: 'x', code: 'KeyX', keyCode: 88 },
  c: { key: 'c', code: 'KeyC', keyCode: 67 },
} satisfies Record<string, Key>

/** A button on the phone's pad: the key it holds down while pressed, its name and its icon. */
export type PadButton = { key: Key; label: string; icon: IconSvgElement }

export type Game = {
  /** Its address under /flash/, and its tile's picture (public/icons/games). */
  id: string
  name: string
  /** The SWF, and the size of its stage (px). */
  swf: string
  width: number
  height: number
  /** The stick: the arrow keys, four ways (one at a time) or eight (two together). */
  stick: 4 | 8
  buttons: PadButton[]
}

export const GAMES: Game[] = [
  {
    id: 'orbox-b',
    name: 'Orbox B',
    swf: '/flash/orbox-b.swf',
    width: 500,
    height: 600,
    stick: 4,
    buttons: [{ key: KEYS.space, label: '重新开始', icon: RepeatIcon }],
  },
  {
    id: 'super-metal-armor',
    name: 'Super Metal Armor',
    swf: '/flash/super-metal-armor.swf',
    width: 512,
    height: 384,
    stick: 8,
    buttons: [
      { key: KEYS.c, label: '选择道具', icon: ArrowDataTransferHorizontalIcon },
      { key: KEYS.x, label: '使用道具', icon: Backpack03Icon },
      { key: KEYS.z, label: '射击', icon: Fire03Icon },
    ],
  },
]

export const gameOf = (id: string) => GAMES.find((g) => g.id === id)!
