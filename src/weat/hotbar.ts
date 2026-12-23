// The hotbar: nine things at hand, on the keys 1 to 9. The one in hand is what a tap on the world uses: the pickaxe
// digs, a bomb is thrown, anything else is put down. What is in it is the player's own, kept in the browser.

import { isMaterial, isPart, isShape, type Material, nameOf, type Part, type Shape, SHAPES } from './kinds'

export type Item = { what: 'pickaxe' } | { what: 'bomb' } | Block
/** A thing to put down: a material cut to a shape, or a part (always whole). */
export type Block = { what: 'block'; kind: Material | Part; shape: Shape }

const block = (kind: Material | Part, shape: Shape = 'block'): Block => ({ what: 'block', kind, shape })

export const HOTBAR_SLOTS = 9
export const HOTBAR_DEFAULT: readonly Item[] = [{ what: 'pickaxe' }, block('wood'), block('stone'), block('brick'), block('glass'), block('straw', 'roof'), block('lamp'), block('tablet'), { what: 'bomb' }]

/** An item's own key: two of one key are the same thing. */
export const keyOf = (item: Item) => (item.what === 'block' ? `${item.kind}/${item.shape}` : item.what)
export const itemName = (item: Item) => (item.what === 'pickaxe' ? '镐' : item.what === 'bomb' ? '炸弹' : item.shape === 'block' ? nameOf(item.kind) : `${nameOf(item.kind)}${SHAPES[item.shape].name}`)

/** `item` in slot `at`. In another slot already, the two change places: nothing is there twice, and nothing is lost. */
export function placeItem(slots: readonly Item[], at: number, item: Item): Item[] {
  const was = slots.findIndex((s) => keyOf(s) === keyOf(item))
  const next = [...slots]
  if (was >= 0) next[was] = slots[at]
  next[at] = item
  return next
}

const HOTBAR_KEY = 'games:weat-hotbar'

const isItem = (i: unknown): i is Item => {
  if (!i || typeof i !== 'object') return false
  const { what, kind, shape } = i as Record<string, unknown>
  return what === 'pickaxe' || what === 'bomb' || (what === 'block' && isShape(shape) && (isMaterial(kind) || (isPart(kind) && shape === 'block')))
}
/** A hotbar as it was kept, or the first one, if none was or it no longer holds. */
export function readHotbar(kept: string | null): Item[] {
  try {
    const slots: unknown = JSON.parse(kept ?? 'null')
    if (Array.isArray(slots) && slots.length === HOTBAR_SLOTS && slots.every(isItem) && new Set(slots.map(keyOf)).size === HOTBAR_SLOTS) return slots
  } catch {
    // (Not ours: the first one.)
  }
  return [...HOTBAR_DEFAULT]
}
export const loadHotbar = () => readHotbar(localStorage.getItem(HOTBAR_KEY))
export const keepHotbar = (slots: readonly Item[]) => localStorage.setItem(HOTBAR_KEY, JSON.stringify(slots))
