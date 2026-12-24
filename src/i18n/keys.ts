// The messages' keys and what each takes (index.ts), as types; and a message told by its key, for the server, which
// speaks no language: the page puts it into words. (Nothing of the page is imported here.)

import type { ReactNode } from 'react'
import type { ICUArgs, ICUTags, MessageKeys, NestedKeyOf, NestedValueOf } from 'use-intl/core'

import type zhCN from './zh-CN'

export type Messages = typeof zhCN
/** Every message's key. */
export type Key = MessageKeys<Messages, NestedKeyOf<Messages>>
export type At<K extends string> = Extract<NestedValueOf<Messages, K>, string>
/** (Of a key that may be one of several, what any of them takes.) */
type All<T> = (T extends unknown ? (v: T) => void : never) extends (v: infer A) => void ? A : never
type ArgsOf<V> = Partial<V> extends V ? [values?: V] : [values: { [K in keyof V]: V[K] }]
/** What the message of a key is given, where a value may be a `V`. */
export type Values<M extends string, V> = ICUArgs<M, { ICUArgument: V; ICUNumberArgument: number; ICUDateArgument: Date }>
export type Args<K extends Key, V> = ArgsOf<All<Values<At<K>, V>>>
/** The same where it is drawn, its tags too. */
export type ArgsRich<K extends Key> = ArgsOf<All<Values<At<K>, ReactNode> & Omit<ICUTags<At<K>, (inside: ReactNode) => ReactNode>, 'v'>>>

/** A message told by its key, and what it is given: a name that is a message itself is told so too (`['weat.gear.knife']`). */
export type Said = readonly [key: Key, values?: Readonly<Record<string, string | number | Said>>]
export type SaidArgs<K extends Key> = Args<K, string | number | Said>
export const said = <K extends Key>(key: K, ...values: SaidArgs<K>): Said => [key, ...values] as unknown as Said
/** Says a message, by its key. */
export type Say = <K extends Key>(key: K, ...values: SaidArgs<K>) => void
