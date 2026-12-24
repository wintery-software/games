// What Weat's things are called in the log of what admins have done (adminLog.ts), which is in Chinese as its screen is.

import names from '../src/i18n/zh-CN/weat/names'
import { gearOf, type GearKind } from '../src/weat/gear'
import type { Gift } from '../src/weat/gifts'
import { placeOfId } from '../src/weat/rooms/all'
import type { ShopNames } from '../src/weat/shopNames'

export const gearTold = (kind: GearKind) => names.gear[kind]
/** `given`: what admins have named the shops (weatShops.ts). */
export const placeTold = (id: string, given: ShopNames = {}) => given[id]?.zh ?? (names.place as Record<string, string>)[id] ?? placeOfId(id)?.name ?? id
const wordOf = ({ kind, q }: Gift) => (q ? names[gearOf(kind).is === 'food' ? 'foodQuality' : 'quality'][q] : '')
export const giftsTold = (gifts: readonly Gift[]) => gifts.map((g) => `${wordOf(g)}${gearTold(g.kind)} × ${g.n}`).join('、')
