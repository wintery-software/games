import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import { Plus, X } from 'lucide-react'
import * as z from 'zod'

import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLegend, FieldSet } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { type Kept, SectionHead, type Trouble, useAskBeforeLeaving, useKeeping } from '@/components/WeatAdminSection'
import { type Locale, LOCALES } from '@/i18n/locales'
import { type EditedTips, TIP_MAX, TIPS, TIPS_MAX } from '@/weat/tips'

const LOCALE_IDS = Object.keys(LOCALES) as Locale[]

const schemaOf = (most: number) => z.object({
  tips: z
    .array(z.string().trim().min(1, '请输入文案').max(most, `最多 ${most} 个字符`))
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

/** The survival guide's lines, a list in each language. `onStale`: loads them again. */
export function WeatAdminTips({ kept, onStale }: { kept: Kept<EditedTips>; onStale: () => void }) {
  const { keep, trouble } = useKeeping('tips', kept.version)
  /** All there are as they are kept now: each list is kept with the others as they were. */
  const [all, setAll] = useState(kept.value)
  const keepOne = async (locale: Locale, tips: string[]) => {
    const now = { ...all, [locale]: tips }
    if (!(await keep(now))) return false
    setAll(now)
    return true
  }
  return (
    <Tabs defaultValue={LOCALE_IDS[0]}>
      <TabsList aria-label="语言">
        {LOCALE_IDS.map((locale) => (
          <TabsTrigger key={locale} value={locale} className="px-3">
            {LOCALES[locale]}
          </TabsTrigger>
        ))}
      </TabsList>
      {/* (Each stays as it is while the other is seen.) */}
      {LOCALE_IDS.map((locale) => (
        <TabsContent key={locale} value={locale} keepMounted>
          <Tips {...{ locale, trouble, onStale }} kept={all?.[locale]} keep={(tips) => keepOne(locale, tips)} />
        </TabsContent>
      ))}
    </Tabs>
  )
}

/** Those in one language, all in one form: edited in place, added at the top, taken out, and kept together. `kept`: as last edited, if they ever were. */
function Tips({ locale, kept, keep, trouble, onStale }: { locale: Locale; kept?: readonly string[]; keep: (tips: string[]) => Promise<boolean>; trouble: Trouble; onStale: () => void }) {
  const list = useRef<HTMLDivElement>(null)
  const form = useForm({
    defaultValues: { tips: [...(kept ?? TIPS[locale])] },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schemaOf(TIP_MAX[locale]) },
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
                    {isKept && kept ? '已保存' : '保存'}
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
                            maxLength={TIP_MAX[locale]}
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
