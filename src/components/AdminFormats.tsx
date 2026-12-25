import type { ReactElement } from 'react'

import { changeFormats } from '@/components/account'
import { OptionName } from '@/components/Flag'
import { chosenIn, useFormatRows } from '@/components/formatRows'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

// The admins' own way to write dates, numbers and money (地区格式): the one the games' settings have (formatRows.ts), kept
// with the account. The rows are the settings screen's too, in its plain look (Settings.tsx).

export function FormatFields() {
  return useFormatRows().map(({ key, name, value, options }) => {
    const items = options.map(({ key, name, country }) => ({ value: key, label: <OptionName {...{ name, country }} /> }))
    return (
      <Field key={key} orientation="horizontal">
        <FieldLabel htmlFor={`format-${key}`}>{name}</FieldLabel>
        <Select items={items} value={value} onValueChange={(v) => v && changeFormats(chosenIn(key, v))}>
          <SelectTrigger id={`format-${key}`} className="w-56 tabular-nums">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {items.map((o) => (
              <SelectItem key={o.value} value={o.value} className="tabular-nums">
                {o.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    )
  })
}

/** `trigger`: what opens it. */
export function AdminFormats({ trigger }: { trigger: ReactElement }) {
  return (
    <Dialog>
      <DialogTrigger render={trigger} />
      <DialogContent className="shadcn dark text-foreground">
        <DialogHeader>
          <DialogTitle>地区格式</DialogTitle>
        </DialogHeader>
        <FieldGroup>
          <FormatFields />
        </FieldGroup>
      </DialogContent>
    </Dialog>
  )
}
