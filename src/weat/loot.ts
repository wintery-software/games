// What is found where it is searched: the boxes an abandoned place has in it (sites.ts), what each kind of box may hold,
// and how long it takes. A box is the same for everyone: emptied by one, it is empty for all until it fills again.

import { gearOf, newStack, type GearKind, type Stack } from './gear'
import { type Gun, GUNS } from './guns'
import { numbers, numbersAt } from './numbers'
import { rollQuality } from './quality'
import { pick } from './robots'

/** `s`: how long it is searched. `finds`: from so many things to so many. `shares`: how often each thing is among them. `luck`: how good they are (quality.ts); 1 without it. */
type Box = { s: number; finds: [number, number]; shares: Partial<Record<GearKind, number>>; luck?: number }

export const BOXES = {
  till: { s: 3, finds: [1, 1], shares: { energyBar: 4, painkiller: 2, chips: 3, chocolate: 3, cap: 1 } },
  shelf: { s: 3, finds: [1, 2], shares: { chips: 7, soda: 6, water: 6, jerky: 4, energyBar: 4, cannedBeans: 5, sportsDrink: 3, tunaCan: 4, soupCan: 4, peanutButter: 3, cookies: 3, duckNeck: 2, cereal: 3, pasta: 2, rice: 2 } },
  coldRoom: { s: 4, finds: [1, 3], shares: { water: 8, soda: 8, coldBrew: 5, orangeJuice: 4, cheese: 4, apple: 4, duckNeck: 3, sportsDrink: 4 } },
  kitchen: { s: 4, finds: [1, 2], shares: { kitchenKnife: 6, fryingPan: 6, cannedBeans: 6, rice: 4, pasta: 4, potato: 4, onion: 4, water: 5 } },
  crate: { s: 5, finds: [1, 3], shares: { water: 9, soda: 9, sportsDrink: 5, cannedBeans: 5, soupCan: 4, tunaCan: 4, coldBrew: 4, crowbar: 3, workBoots: 1.5, hikingPack: 0.8, cable: 3, battery: 2, circuitBoard: 2, gpu: 1 } },
  tools: { s: 5, finds: [1, 2], shares: { wrench: 10, crowbar: 7, sledgehammer: 2.5, shovel: 3, machete: 1.5, fireAxe: 1, workPants: 2.5, workBoots: 2.5, motorHelmet: 1, cable: 7, battery: 3, circuitBoard: 2 } },
  desk: { s: 3, finds: [0, 1], shares: { energyBar: 6, painkiller: 5, chips: 4, chocolate: 4, coldBrew: 4, golfClub: 1.5, daypack: 1, circuitBoard: 3, gpu: 1.2 } },
  medicine: { s: 5, finds: [1, 3], shares: { bandage: 12, painkiller: 9, splint: 5, antibiotics: 5, firstAidKit: 3 } },
  locker: { s: 4, finds: [0, 2], shares: { baton: 5, bandage: 6, water: 5, energyBar: 6, bat: 3, sportsDrink: 3, painkiller: 3, pistolRounds: 3, hoodie: 3, jeans: 2, sneakers: 2, daypack: 2, leatherJacket: 1, cable: 1.5, battery: 1.5, circuitBoard: 1.5, gpu: 0.5 } },
  evidence: { luck: 1.6, s: 7, finds: [1, 2], shares: { machete: 6, katana: 2.5, bat: 6, crowbar: 5, kitchenKnife: 5, sledgehammer: 2, painkiller: 4, revolver: 2, magnumRounds: 3, ak47: 0.7, shortRifleRounds: 1.5, staccato: 0.3, glock18: 0.08, vector: 0.35, svd: 0.15, heavyPistolRounds: 1, longRifleRounds: 0.8, garand: 0.3, springfieldRounds: 0.6 } },
  // (A bank's: what was put away there for good, an heirloom now and then; and what its guards had. Never coins.)
  deposit: { luck: 1.6, s: 7, finds: [0, 2], shares: { painkiller: 5, antibiotics: 2, chocolate: 5, energyBar: 5, battery: 2, kitchenKnife: 2, katana: 2, golfClub: 2, leatherJacket: 2, revolver: 1.5, magnumRounds: 2, heavyPistolRounds: 1, garand: 0.3, springfieldRounds: 0.6 } },
  safe: { luck: 1.4, s: 8, finds: [1, 2], shares: { firstAidKit: 4, bandage: 5, baton: 4, pistolRounds: 6, pistol: 1.2, stabVest: 1.5, daypack: 3, water: 4, energyBar: 5 } },
  equipment: { luck: 1.9, s: 9, finds: [2, 3], shares: { baton: 10, stunBaton: 7, ram: 2.5, firstAidKit: 7, stabVest: 7, bandage: 5, fireAxe: 2, splint: 3, pistol: 3, shotgun: 1.5, ar15: 0.8, mp5: 0.6, p320: 1.5, pdp: 0.7, glock18: 0.05, m14: 0.4, sr25: 0.2, axmc: 0.08, m82: 0.06, pistolRounds: 8, shells: 5, carbineRounds: 3, rifleRounds: 1.5, sniperRounds: 0.3, heavyRounds: 0.3 } },
  // (A car's, by the way: gone through by others before, more often than not. In a few there is an old gun, off the wall or out of the closet of a home.)
  trunk: { s: 3, finds: [0, 1], shares: { water: 8, soda: 4, chips: 4, energyBar: 4, cannedBeans: 3, bandage: 5, painkiller: 2, firstAidKit: 0.6, wrench: 5, crowbar: 3, bat: 2, golfClub: 1.5, shovel: 1.5, sneakers: 1.5, hoodie: 2, daypack: 1.5, hikingPack: 0.4, pistolRounds: 1, garand: 0.05, cable: 1.5, battery: 2 } },
  // (That of one still driven until just now: packed to flee.)
  carTrunk: { s: 4, finds: [1, 3], shares: { water: 9, cannedBeans: 6, jerky: 5, energyBar: 5, soupCan: 4, bandage: 4, painkiller: 3, wrench: 5, crowbar: 4, bat: 3, hoodie: 3, jeans: 2, sneakers: 2, daypack: 2.5, hikingPack: 0.8, firstAidKit: 1.5, garand: 0.15, springfieldRounds: 0.3, cable: 1.5, battery: 2, circuitBoard: 0.8, gpu: 0.5 } },
} satisfies Record<string, Box>
export type BoxKind = keyof typeof BOXES
export const boxOf = (kind: BoxKind): Box => BOXES[kind]
export const BOX_KINDS = Object.keys(BOXES) as BoxKind[]
for (const kind of BOX_KINDS) {
  const box = boxOf(kind)
  box.luck ??= 1
  numbersAt(`box-${kind}`, {
    s: [box, 's', 0.2, 60],
    least: [box.finds, 0, 0, 10, 'whole'],
    most: [box.finds, 1, 0, 10, 'whole'],
    luck: [box, 'luck', 0, 10],
    // (How often there is a gun in it is with all else of the guns: gunEdits.ts.)
    ...Object.fromEntries(Object.keys(box.shares).flatMap((what) => (what in GUNS ? [] : [[what, [box.shares, what, 0, 100] as const]]))),
  })
}

/** Emptied, a box has something in it again after so long: from so much to so much (ms). */
const REFILL = numbers('refill', { leastMin: 25, mostMin: 45 }, { leastMin: [0.5, 1440], mostMin: [0.5, 1440] })
export const refillMs = (rnd: () => number) => (REFILL.leastMin + rnd() * (REFILL.mostMin - REFILL.leastMin)) * 60_000
/** A weapon left behind has been used, food has lain there for a while: so much of what it lasts is left, from and to. */
const LEFT = [0.45, 1]
/** An old gun has been through a war, and many hands since: so much of it is left. */
const OLD_LEFT = [0.2, 0.65]
/** Of what is found by the piece, up to so many at once. */
const MANY_MAX = 3
const MANY: ReadonlySet<GearKind> = new Set<GearKind>(['bandage', 'painkiller', 'energyBar', 'jerky', 'water', 'soda'])
/** Rounds, so many at once. */
const ROUNDS: [number, number] = [4, 12]
numbersAt('found', { least: [LEFT, 0, 0.01, 1], most: [LEFT, 1, 0.01, 1], oldLeast: [OLD_LEFT, 0, 0.01, 1], oldMost: [OLD_LEFT, 1, 0.01, 1], roundsLeast: [ROUNDS, 0, 1, 200, 'whole'], roundsMost: [ROUNDS, 1, 1, 200, 'whole'] })

const between = ([a, b]: readonly [number, number], rnd: () => number) => Math.min(a, b) + Math.floor(rnd() * (Math.abs(b - a) + 1))

/** What is in a box as it is opened. */
export function lootOf(kind: BoxKind, now: number, rnd: () => number): Stack[] {
  const { finds, shares, luck = 1 } = boxOf(kind)
  const stacks: Stack[] = []
  for (let n = between(finds, rnd); n > 0; n--) {
    const what = pick(shares, rnd)
    const stack = newStack(what, now, gearOf(what).is === 'ammo' ? between(ROUNDS, rnd) : MANY.has(what) ? between([1, MANY_MAX], rnd) : 1, rollQuality(luck, rnd))
    const gear = gearOf(what)
    const isOldGun = gear.is === 'gun' && !!(gear as Gun).isOld
    const [least, most] = isOldGun ? OLD_LEFT : LEFT
    const left = least + rnd() * (most - least)
    if ((gear.is === 'weapon' || isOldGun) && stack.left) stack.left = Math.ceil(stack.left * left)
    else if (stack.until !== undefined) stack.until = Math.round(now + (stack.until - now) * left)
    stacks.push(stack)
  }
  return stacks
}
