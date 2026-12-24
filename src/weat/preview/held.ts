// A gun as it is held on the lane: with its own sights, or with a scope as good as any the workbench makes, put on it as
// the game does (affixes.ts), so that it shoots as far as it would there.

import { affixAt, withAffixes } from '../affixes'
import { newStack, type Stack } from '../gear'
import { GUN_DEFAULTS, type GunEdits } from '../gunEdits'
import { type Gun, type GunKind, GUNS } from '../guns'
import type { Quality } from '../quality'
import { partOf } from '../weaponAffixes'

/** How good the scope on it is; null: none, its own sights. */
export type Scope = Quality | null
/** Which gun, with which numbers, and what on it. */
export type Of = { gun: GunKind; edits: GunEdits; scope: Scope }

const bareOf = ({ gun, edits }: Omit<Of, 'scope'>): Gun => {
  const numbers = { ...GUN_DEFAULTS[gun], ...edits[gun] }
  return { ...GUNS[gun], ...numbers, isAutomatic: !!numbers.isAutomatic }
}
/** (Anew each time: what a thing comes to is remembered by its affixes, gear.ts gearIn.) */
const affixesOf = (scope: Scope) => (scope === null ? [] : [affixAt('scope', scope)])

/** Whether a scope is of any use on it, with those numbers. */
export const takesScope = (of: Omit<Of, 'scope'>) => partOf('scope').fits(of.gun, bareOf(of))
/** Its numbers as it is held, whatever the guns' own are now. */
export const numbersOf = (of: Of) => withAffixes(bareOf(of), affixesOf(of.scope)) as Gun
/** It, full, by the guns' numbers as they are now. */
export function heldStack(gun: GunKind, scope: Scope): Stack {
  const stack = newStack(gun, 0, 1, 0, affixesOf(scope))
  return { ...stack, loaded: GUNS[gun].holds }
}
