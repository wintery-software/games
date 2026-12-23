// What is found where it is searched: the boxes an abandoned place has in it (sites.ts), what each kind of box may hold,
// and how long it takes. A box is the same for everyone: emptied by one, it is empty for all until it fills again.

import { gearOf, newStack, type GearKind, type Stack } from './gear'
import { pick } from './zombies'

/** `s`: how long it is searched. `finds`: from so many things to so many. `coins`: the same of coins. `shares`: how often each thing is among them. */
type Box = { name: string; s: number; finds: readonly [number, number]; coins?: readonly [number, number]; shares: Partial<Record<GearKind, number>> }

export const BOXES = {
  till: { name: '收银台', s: 3, finds: [0, 1], coins: [8, 35], shares: { energyBar: 4, painkiller: 2, chips: 3, soda: 3 } },
  shelf: { name: '货架', s: 3, finds: [1, 2], shares: { chips: 8, soda: 7, water: 6, jerky: 4, energyBar: 5, cannedBeans: 5, sportsDrink: 3 } },
  coldRoom: { name: '冷柜', s: 4, finds: [1, 3], shares: { water: 8, soda: 8, sandwich: 5, apple: 5, sportsDrink: 4, bread: 3 } },
  kitchen: { name: '厨台', s: 4, finds: [1, 2], shares: { kitchenKnife: 6, fryingPan: 6, bread: 6, cannedBeans: 6, apple: 4, water: 5 } },
  crate: { name: '货箱', s: 5, finds: [1, 3], shares: { water: 9, soda: 9, sportsDrink: 5, cannedBeans: 5, crowbar: 3, jerky: 4 } },
  tools: { name: '工具柜', s: 5, finds: [1, 2], shares: { wrench: 10, crowbar: 7, sledgehammer: 2.5, shovel: 3, machete: 1.5, fireAxe: 1 } },
  desk: { name: '办公桌', s: 3, finds: [0, 1], coins: [0, 12], shares: { energyBar: 6, painkiller: 5, chips: 5, water: 5, golfClub: 1.5 } },
  medicine: { name: '药柜', s: 5, finds: [1, 3], shares: { bandage: 12, painkiller: 9, splint: 5, antibiotics: 5, firstAidKit: 3 } },
  locker: { name: '储物柜', s: 4, finds: [0, 2], coins: [0, 15], shares: { baton: 5, bandage: 6, water: 5, energyBar: 6, bat: 3, sportsDrink: 3, painkiller: 3 } },
  evidence: { name: '证物柜', s: 7, finds: [1, 2], coins: [10, 60], shares: { machete: 6, katana: 2.5, bat: 6, crowbar: 5, kitchenKnife: 5, sledgehammer: 2, painkiller: 4 } },
  equipment: { name: '警用装备柜', s: 9, finds: [2, 3], shares: { baton: 10, stunBaton: 7, ram: 2.5, firstAidKit: 7, bandage: 5, fireAxe: 2, splint: 3 } },
} satisfies Record<string, Box>
export type BoxKind = keyof typeof BOXES
export const boxOf = (kind: BoxKind): Box => BOXES[kind]

/** Emptied, a box has something in it again after so long: from so much to so much (ms). */
export const REFILL_MS = [25 * 60_000, 45 * 60_000] as const
/** A weapon left behind has been used, food has lain there for a while: so much of what it lasts is left, from and to. */
const LEFT = [0.45, 1] as const
/** Of what is found by the piece, up to so many at once. */
const MANY_MAX = 3
const MANY: ReadonlySet<GearKind> = new Set<GearKind>(['bandage', 'painkiller', 'energyBar', 'jerky', 'water', 'soda'])

const between = ([a, b]: readonly [number, number], rnd: () => number) => a + Math.floor(rnd() * (b - a + 1))

/** What is in a box as it is opened. */
export function lootOf(kind: BoxKind, now: number, rnd: () => number): { stacks: Stack[]; coins: number } {
  const { finds, coins, shares } = boxOf(kind)
  const stacks: Stack[] = []
  for (let n = between(finds, rnd); n > 0; n--) {
    const what = pick(shares, rnd)
    const stack = newStack(what, now, MANY.has(what) ? between([1, MANY_MAX], rnd) : 1)
    const left = LEFT[0] + rnd() * (LEFT[1] - LEFT[0])
    if (gearOf(what).is === 'weapon') stack.left = Math.ceil(stack.left! * left)
    else if (stack.until !== undefined) stack.until = Math.round(now + (stack.until - now) * left)
    stacks.push(stack)
  }
  return { stacks, coins: coins ? between(coins, rnd) : 0 }
}
