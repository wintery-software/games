import { useId } from 'react'
import type { AnyFieldApi } from '@tanstack/react-form'

import { GlassInput } from '@/components/kit'
import { Field, FieldDescription, FieldError, FieldLabel } from '@/components/ui/field'

/**
 * A field of a form (TanStack Form) that takes a line of text, laid out as shadcn/ui's docs write one, in both looks (the
 * glass kit has nothing to lay a form out with): its label, its input, what is told of it (`warning`), and what is wrong with it;
 * all of it closer together than two fields are.
 */
export default function TextEntry({ field, label, warning, ...rest }: { field: AnyFieldApi; label: string; warning?: string; maxLength: number; autoComplete: string; autoFocus?: boolean }) {
  const id = useId()
  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
  return (
    <Field data-invalid={isInvalid} className="gap-2">
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <GlassInput
        id={id}
        name={field.name}
        size="lg"
        className="w-full"
        clearable={false}
        value={field.state.value}
        onBlur={field.handleBlur}
        onValueChange={(v) => field.handleChange(String(v ?? ''))}
        aria-invalid={isInvalid}
        aria-describedby={warning && `${id}-warning`}
        {...rest}
      />
      {warning && (
        <FieldDescription id={`${id}-warning`} className="!mt-0 text-amber-700 dark:text-amber-400">
          {warning}
        </FieldDescription>
      )}
      {isInvalid && <FieldError errors={field.state.meta.errors} />}
    </Field>
  )
}
