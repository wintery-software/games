import { useEffect } from 'react'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import * as z from 'zod'

import { ACCENT } from '@/components/accent'
import { rename } from '@/components/account'
import { NAME_SCHEMA } from '@/components/accountForm'
import { GlassButton, GlassDialog, GlassDialogContent, GlassDialogTitle } from '@/components/kit'
import TextEntry from '@/components/TextEntry'
import { Field, FieldGroup } from '@/components/ui/field'
import { t } from '@/i18n'
import { NAME_MAX } from '@/shared/account'

const SCHEMA = z.object({ name: NAME_SCHEMA })

/** A new name for the account (worker/auth.ts says what will do). */
export default function Rename({ open, name, onOpen, onClose }: { open: boolean; name: string; onOpen: () => void; onClose: () => void }) {
  const form = useForm({
    defaultValues: { name },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: SCHEMA },
    onSubmit: async ({ value, formApi }) => {
      if (value.name.trim() === name || (await rename(value.name))) onClose()
      else formApi.setErrorMap({ onDynamic: { fields: { name: { message: t('shared.account.renameFailed') } } } })
    },
  })
  useEffect(() => {
    if (!open) return
    form.reset()
    onOpen()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && !form.state.isSubmitting && onClose()}>
      <GlassDialogContent className="w-[min(92vw,380px)] !gap-6 !p-6 landscape-phone:!gap-4 landscape-phone:!p-4">
        <GlassDialogTitle>{t('shared.account.rename')}</GlassDialogTitle>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault()
            void form.handleSubmit()
          }}
        >
          <FieldGroup className="landscape-phone:gap-4">
            <form.Field name="name">{(field) => <TextEntry field={field} label={t('shared.account.name')} maxLength={NAME_MAX} autoComplete="nickname" />}</form.Field>
            <form.Subscribe selector={(s) => s.isSubmitting}>
              {(busy) => (
                <Field className="landscape-phone:grid landscape-phone:auto-cols-fr landscape-phone:grid-flow-col">
                  <GlassButton size="lg" material="tinted" type="submit" className={ACCENT} disabled={busy}>
                    {t('shared.do.save')}
                  </GlassButton>
                  <GlassButton size="lg" material="clear" type="button" onClick={onClose} disabled={busy}>
                    {t('shared.do.cancel')}
                  </GlassButton>
                </Field>
              )}
            </form.Subscribe>
          </FieldGroup>
        </form>
      </GlassDialogContent>
    </GlassDialog>
  )
}
