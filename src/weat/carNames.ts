// What each kind of car (cars.ts) is called, the same in every language: its brand and its model, by default those of
// carNames.json, which also tells the real one it is drawn after (real trade marks are told a little altered:
// brands.json). An admin may name one otherwise (worker/weatCars.ts, WeatAdminCars.tsx): only that is kept.

import DEFAULTS from './carNames.json'
import { CAR_KINDS, type CarKind, carKindOf } from './cars'

export type CarName = { brand: string; model: string }
export const CAR_NAME_PARTS = ['brand', 'model'] as const satisfies readonly (keyof CarName)[]
/** What is not as by default, of the cars that are not. */
export type CarNameEdits = Partial<Record<CarKind, Partial<CarName>>>
export const CAR_NAME_MOST = 24

/** (A kind without a name is told of here, as this is compiled.) */
const GIVEN: Readonly<Record<CarKind, CarName & { real: string }>> = DEFAULTS
export const CAR_NAME_DEFAULTS = Object.fromEntries(CAR_KINDS.map((kind) => [kind, { brand: GIVEN[kind].brand, model: GIVEN[kind].model }])) as Readonly<Record<CarKind, CarName>>
/** The car a kind is drawn after. */
export const realCar = (kind: CarKind) => GIVEN[kind].real

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
export const isCarKind = (k: string): k is CarKind => (CAR_KINDS as readonly string[]).includes(k)
/** As a part of a name is kept; null: it may not be that. */
const partOf = (v: unknown) => {
  const text = typeof v === 'string' ? v.trim().replace(/\s+/g, ' ') : ''
  return text && text.length <= CAR_NAME_MOST ? text : null
}
/** Edits as they are kept: what is as by default left out; or null if they are none. `isKept`: kept before, by a version that may have known others: what is not known is left out too. */
export function carNameEditsOf(v: unknown, isKept = false): CarNameEdits | null {
  if (!isPlain(v)) return null
  const edits: CarNameEdits = {}
  for (const [kind, name] of Object.entries(v)) {
    if (!isCarKind(kind) || !isPlain(name)) {
      if (isKept) continue
      return null
    }
    const car: Partial<CarName> = {}
    for (const [part, text] of Object.entries(name)) {
      const kept = part === 'brand' || part === 'model' ? partOf(text) : null
      if (!kept && !isKept) return null
      if (kept && kept !== CAR_NAME_DEFAULTS[kind][part as keyof CarName]) car[part as keyof CarName] = kept
    }
    if (Object.keys(car).length) edits[kind] = car
  }
  return edits
}

let edited: CarNameEdits = {}
/** From now on the cars are called as edited, and as by default in all else. */
export const setCarNames = (edits: CarNameEdits) => void (edited = edits)
export const nameOfKind = (kind: CarKind, edits = edited): CarName => ({ ...CAR_NAME_DEFAULTS[kind], ...edits[kind] })
/** What a car is called, by its look; null: it has no name. */
export function carName(look: number): string | null {
  const kind = carKindOf(look)
  if (!kind) return null
  const { brand, model } = nameOfKind(kind)
  return `${brand} ${model}`
}
