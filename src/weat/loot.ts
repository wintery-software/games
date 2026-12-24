// What is found where it is searched: the boxes an abandoned place has in it (sites.ts), what each kind of box may hold,
// and how long it takes. A box is the same for everyone: emptied by one, it is empty for all until it fills again.

import { gearOf, newStack, type GearKind, type Stack } from './gear'
import { type Gun, gunDefaults } from './guns'
import { numbers, numbersAt, presetOf } from './numbers'
import { rollQuality } from './quality'
import { pick } from './robots'

/** `s`: how long it is searched. `finds`: from so many things to so many. `shares`: how often each thing is among them. `luck`: how good they are (quality.ts). */
type Box = { s: number; finds: [number, number]; shares: Partial<Record<GearKind, number>>; luck: number }

/** `guns`: how often each is among them. (All else is of the numbers of the box's function.) */
function box<K extends string>(kind: `box-${K}` extends Parameters<typeof presetOf>[0] ? K : never, guns: Partial<Record<GearKind, number>> = {}): Box {
  const { s, least, most, luck, ...shares } = presetOf(`box-${kind}` as 'box-till')
  return { s, finds: [least, most], luck, shares: { ...shares, ...guns } }
}
export const BOXES = {
  till: box('till'),
  shelf: box('shelf'),
  coldRoom: box('coldRoom'),
  kitchen: box('kitchen'),
  crate: box('crate'),
  tools: box('tools'),
  desk: box('desk'),
  medicine: box('medicine'),
  locker: box('locker', gunDefaults('locker')),
  evidence: box('evidence', gunDefaults('evidence')),
  // (A bank's: what was put away there for good, an heirloom now and then; and what its guards had. Never coins.)
  deposit: box('deposit'),
  safe: box('safe'),
  equipment: box('equipment', gunDefaults('equipment')),
  // (A car's, by the way: gone through by others before, more often than not. In a few there is an old gun, off the wall or out of the closet of a home.)
  trunk: box('trunk', gunDefaults('trunk')),
  // (That of one still driven until just now: packed to flee.)
  carTrunk: box('carTrunk', gunDefaults('carTrunk')),
} satisfies Record<string, Box>
export type BoxKind = keyof typeof BOXES
export const boxOf = (kind: BoxKind): Box => BOXES[kind]
export const BOX_KINDS = Object.keys(BOXES) as BoxKind[]
for (const kind of BOX_KINDS) {
  const box = boxOf(kind)
  numbersAt(`box-${kind}`, {
    s: [box, 's', 0.2, 60],
    least: [box.finds, 0, 0, 10, 'whole'],
    most: [box.finds, 1, 0, 10, 'whole'],
    luck: [box, 'luck', 0, 10],
    // (How often there is a gun in most is with all else of the guns: gunEdits.ts.)
    ...Object.fromEntries(Object.keys(box.shares).flatMap((what) => (!(what in presetOf(`box-${kind}`)) ? [] : [[what, [box.shares, what, 0, 100] as const]]))),
  })
}

/** Emptied, a box has something in it again after so long: from so much to so much (ms). */
const REFILL = numbers('refill', { leastMin: [0.5, 1440], mostMin: [0.5, 1440] })
export const refillMs = (rnd: () => number) => (REFILL.leastMin + rnd() * (REFILL.mostMin - REFILL.leastMin)) * 60_000
const FOUND = presetOf('found')
/** A weapon left behind has been used, food has lain there for a while: so much of what it lasts is left, from and to. */
const LEFT = [FOUND.least, FOUND.most]
/** An old gun has been through a war, and many hands since: so much of it is left. */
const OLD_LEFT = [FOUND.oldLeast, FOUND.oldMost]
/** Of what is found by the piece, up to so many at once. */
const PIECES: [number, number] = [1, FOUND.many]
const MANY: ReadonlySet<GearKind> = new Set<GearKind>(['bandage', 'painkiller', 'energyBar', 'jerky', 'water', 'soda'])
/** Rounds, so many at once. */
const ROUNDS: [number, number] = [FOUND.roundsLeast, FOUND.roundsMost]
numbersAt('found', { many: [PIECES, 1, 1, 100, 'whole'], least: [LEFT, 0, 0.01, 1], most: [LEFT, 1, 0.01, 1], oldLeast: [OLD_LEFT, 0, 0.01, 1], oldMost: [OLD_LEFT, 1, 0.01, 1], roundsLeast: [ROUNDS, 0, 1, 200, 'whole'], roundsMost: [ROUNDS, 1, 1, 200, 'whole'] })

const between = ([a, b]: readonly [number, number], rnd: () => number) => Math.min(a, b) + Math.floor(rnd() * (Math.abs(b - a) + 1))

/** What is in a box as it is opened. */
export function lootOf(kind: BoxKind, now: number, rnd: () => number): Stack[] {
  const { finds, shares, luck } = boxOf(kind)
  const stacks: Stack[] = []
  for (let n = between(finds, rnd); n > 0; n--) {
    const what = pick(shares, rnd)
    const stack = newStack(what, now, gearOf(what).is === 'ammo' ? between(ROUNDS, rnd) : MANY.has(what) ? between(PIECES, rnd) : 1, rollQuality(luck, rnd))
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
