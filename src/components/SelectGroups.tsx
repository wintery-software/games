import type { ReactNode } from 'react'

import { SelectGroup, SelectItem, SelectLabel } from '@/components/ui/select'

export type SelectGroupOf<T> = { /** None: what stands before all groups. */ name?: string; items: readonly { value: T; label: string }[] }

/** What a select of shadcn's offers, each group under its name. `mark`: what stands after one. */
export const SelectGroups = <T extends string | number>({ groups, mark }: { groups: readonly SelectGroupOf<T>[]; mark?: (value: T) => ReactNode }) =>
  groups.map(({ name, items }) => (
    <SelectGroup key={name ?? ''}>
      {name && <SelectLabel>{name}</SelectLabel>}
      {items.map(({ value, label }) => (
        <SelectItem key={value} value={value}>
          {label}
          {mark?.(value)}
        </SelectItem>
      ))}
    </SelectGroup>
  ))
