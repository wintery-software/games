import { useRef } from 'react'
import { flushSync } from 'react-dom'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import { Plus, X } from 'lucide-react'
import * as z from 'zod'

import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLegend, FieldSet } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { type Kept, SectionHead, useAskBeforeLeaving, useKeeping } from '@/components/WeatAdminSection'
import { TIP_MAX, TIPS, TIPS_MAX } from '@/weat/tips'

const SCHEMA = z.object({
  tips: z
    .array(z.string().trim().min(1, '请输入文案').max(TIP_MAX, `最多 ${TIP_MAX} 个字`))
    .min(1, '至少保留一条')
    .max(TIPS_MAX, `最多 ${TIPS_MAX} 条`)
    .superRefine((tips, ctx) => {
      const first = new Map<string, number>()
      tips.forEach((tip, i) => {
        const text = tip.trim()
        if (text && first.has(text)) ctx.addIssue({ code: 'custom', path: [i], message: `与第 ${first.get(text)! + 1} 条重复` })
        else first.set(text, i)
      })
    }),
})

/** The survival guide's lines, all in one form: edited in place, added at the top, taken out, and kept together. `onStale`: loads them again. */
export function WeatAdminTips({ kept, onStale }: { kept: Kept<string[]>; onStale: () => void }) {
  const list = useRef<HTMLDivElement>(null)
  const { keep, trouble, isEverKept } = useKeeping('tips', kept.version)
  const form = useForm({
    defaultValues: { tips: [...(kept.value ?? TIPS)] },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: SCHEMA },
    onSubmitInvalid: () => requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()),
    onSubmit: async ({ value, formApi }) => {
      const tips = value.tips.map((tip) => tip.trim())
      if (await keep(tips)) formApi.reset({ tips })
    },
  })
  useAskBeforeLeaving(form)
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Field name="tips" mode="array">
        {(field) => (
          <FieldSet className="gap-4">
            <FieldLegend className="sr-only">提示文案</FieldLegend>
            <SectionHead name="提示文案" count={field.state.value.length} trouble={trouble} onStale={onStale} error={!field.state.value.length && <FieldError errors={field.state.meta.errors} />}>
              <Button
                type="button"
                variant="outline"
                disabled={field.state.value.length >= TIPS_MAX}
                onClick={() => {
                  flushSync(() => void field.insertValue(0, ''))
                  list.current?.querySelector('input')?.focus()
                }}
              >
                <Plus data-icon="inline-start" />
                添加
              </Button>
              <form.Subscribe selector={(s) => [s.isSubmitting, s.isDefaultValue] as const}>
                {([isBusy, isKept]) => (
                  <Button type="submit" disabled={isBusy || isKept}>
                    {isKept && isEverKept() ? '已保存' : '保存'}
                  </Button>
                )}
              </form.Subscribe>
            </SectionHead>
            <FieldGroup ref={list} className="gap-2">
              {field.state.value.map((_, i) => (
                <form.Field key={i} name={`tips[${i}]`}>
                  {(tip) => {
                    const isInvalid = tip.state.meta.isTouched && !tip.state.meta.isValid
                    return (
                      <Field data-invalid={isInvalid} className="gap-1">
                        <InputGroup>
                          <InputGroupInput
                            name={tip.name}
                            aria-label={`第 ${i + 1} 条`}
                            aria-invalid={isInvalid}
                            autoComplete="off"
                            maxLength={TIP_MAX}
                            value={tip.state.value ?? ''}
                            onBlur={tip.handleBlur}
                            onChange={(e) => tip.handleChange(e.target.value)}
                          />
                          <InputGroupAddon align="inline-end">
                            <InputGroupButton size="icon-xs" aria-label={`删除第 ${i + 1} 条`} onClick={() => void field.removeValue(i)}>
                              <X />
                            </InputGroupButton>
                          </InputGroupAddon>
                        </InputGroup>
                        {isInvalid && <FieldError errors={tip.state.meta.errors} />}
                      </Field>
                    )
                  }}
                </form.Field>
              ))}
            </FieldGroup>
          </FieldSet>
        )}
      </form.Field>
    </form>
  )
}
