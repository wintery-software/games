// The numbers the game's functions go by: how much a fall takes, how a car pulls away, how often a thing is found. Each
// is by default as numbers.json has it (a thing's own, and a zone's: things.json), and has the bounds it may be set within where the function is; on the admin page
// (components/WeatAdminFunctions.tsx) it may be set otherwise, for the server and every page alike. What each is called,
// and how a function is drawn and tried there, is in functions/: that page has no copy of any function, but calls the
// game's own. Only what is not as by default is kept (worker/weatFunctions.ts).
//
// (It reads nothing else of the game: all of it may read this.)

import RULES from './numbers.json'
import THINGS from './things.json'

const DEFAULTS = { ...RULES, ...THINGS }

type FunctionId = keyof typeof DEFAULTS
/** What the numbers of a function are by default, by name: what the game's own tables are made of. */
export const presetOf = <Id extends FunctionId>(id: Id): (typeof DEFAULTS)[Id] => DEFAULTS[id]
/** Those of them that are a list, `name1`, `name2` and so on, in order. */
export const presetsOf = (id: FunctionId, name: string) => Object.entries<number>(DEFAULTS[id]).flatMap(([key, v]) => (key.replace(/\d+$/, '') === name && key !== name ? [v] : []))

/** The kinds that have numbers of their own under such a name: `food-water` is one of `food`. */
export type KindOf<Of extends string> = FunctionId extends infer Id ? (Id extends `${Of}-${infer Kind}` ? Kind : never) : never
/** The same of one thing of several, each with its own. */
export const presetFor = <Of extends string>(of: Of, kind: KindOf<Of>): Readonly<Record<string, number>> => DEFAULTS[`${of}-${kind}` as FunctionId]

/** `whole`: only whole ones. */
export type Bounds = readonly [min: number, max: number, whole?: 'whole']
/** Where a number is, in whatever the game reads it from: a table, or a list. */
export type At = readonly [holder: object, key: string | number, ...Bounds]
type Kept = { at: At; first: number }

/** What is not as by default: by function, and by the name of the number. */
export type NumberEdits = Record<string, Record<string, number>>

const all = new Map<string, Map<string, Kept>>()
const listeners = new Set<() => void>()
let edits: NumberEdits = {}

const holderOf = ({ at: [holder] }: Kept) => holder as Record<string | number, number>
const write = (id: string, key: string, k: Kept) => void (holderOf(k)[k.at[1]] = edits[id]?.[key] ?? k.first)

/** The numbers of a function, where they are in the game's own tables. */
export function numbersAt(id: string, fields: Record<string, At>) {
  if (all.has(id)) throw new Error(`numbers: ${id} is there already`)
  const preset: Readonly<Record<string, number>> = DEFAULTS[id as FunctionId] ?? {}
  const kept = new Map(Object.entries(fields).map(([key, at]) => [key, { at, first: preset[key] }]))
  for (const [key, { at: [, , min, max], first }] of kept) if (!(first >= min && first <= max)) throw new Error(`numbers: ${id} ${key} is not within its bounds`)
  all.set(id, kept)
  // (Told of before this was loaded.)
  for (const [key, k] of kept) write(id, key, k)
}
/** The numbers of a function, by name, each with its bounds; what is given back holds them as they are now. */
export function numbers<Id extends FunctionId>(id: Id, bounds: Record<keyof (typeof DEFAULTS)[Id], Bounds>): Readonly<Record<keyof (typeof DEFAULTS)[Id], number>> {
  const values = { ...DEFAULTS[id] } as Record<keyof (typeof DEFAULTS)[Id], number>
  numbersAt(id, Object.fromEntries(Object.entries<Bounds>(bounds).map(([key, b]) => [key, [values, key, ...b] as const])))
  return values
}
/** Calls it whenever some number is another: what was reckoned from them is reckoned anew. */
export const onNumbers = (fn: () => void) => void listeners.add(fn)

/** From now on the numbers are as edited, and as by default in all else. */
export function setNumbers(to: NumberEdits) {
  edits = to
  for (const [id, kept] of all) for (const [key, k] of kept) write(id, key, k)
  for (const fn of listeners) fn()
}
/** What comes of `fn` with the numbers as those edits have them; after it they are as they were. (It may wait for nothing.) */
export function withNumbers<T>(to: NumberEdits, fn: () => T): T {
  const was = edits
  if (to === was) return fn()
  setNumbers(to)
  try {
    return fn()
  } finally {
    setNumbers(was)
  }
}

/** Whether a number where it is may be set. */
export const isNumbered = (holder: object, key: string | number) => [...all.values()].some((kept) => [...kept.values()].some(({ at }) => at[0] === holder && at[1] === key))
export const functionIds = () => [...all.keys()]
export const numberKeys = (id: string) => [...(all.get(id)?.keys() ?? [])]
const keptOf = (id: string, key: string) => all.get(id)?.get(key)
/** As by default; and within what it may be set. */
export const firstOf = (id: string, key: string) => keptOf(id, key)!.first
export function boundsOf(id: string, key: string): { min: number; max: number; isWhole: boolean } {
  const [, , min, max, whole] = keptOf(id, key)!.at
  return { min, max, isWhole: !!whole }
}
export function mayBe(id: string, key: string, v: unknown): v is number {
  if (!keptOf(id, key)) return false
  const { min, max, isWhole } = boundsOf(id, key)
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max && (!isWhole || Number.isInteger(v))
}

const isPlain = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
/** Edits as they are kept: what is as by default left out; or null if they are none. `isKept`: kept before, by a version that may have known others: what is not known, or no longer may be, is left out too. */
export function numberEditsOf(v: unknown, isKept = false): NumberEdits | null {
  if (!isPlain(v)) return null
  const to: NumberEdits = {}
  for (const [id, sent] of Object.entries(v)) {
    if (!isPlain(sent) || !all.has(id)) {
      if (isKept) continue
      return null
    }
    const own: Record<string, number> = {}
    for (const [key, n] of Object.entries(sent)) {
      if (mayBe(id, key, n)) {
        if (n !== firstOf(id, key)) own[key] = n
      } else if (!isKept) return null
    }
    if (Object.keys(own).length) to[id] = own
  }
  return to
}
