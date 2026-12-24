import { useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import { Plus, X } from 'lucide-react'
import * as z from 'zod'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLegend, FieldSet } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { Item, ItemContent, ItemDescription, ItemGroup, ItemTitle } from '@/components/ui/item'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { type Kept, SectionHead, type Trouble, useAskBeforeLeaving, useKeeping } from '@/components/WeatAdminSection'
import { type Translating, WeatAdminTranslation } from '@/components/WeatAdminTranslation'
import { ALL_LOCALES, type Locale, LOCALES, SOURCE_LOCALE } from '@/i18n/locales'
import { type EditedTips, type OtherLocale, PAGE_TIPS, type SourceTip, TIP_MAX, TIPS_MAX } from '@/weat/tips'

const schemaOf = (locale: Locale) =>
  z.object({
    tips: z
      .array(z.object({ text: z.string().trim().min(1, '请输入文案').max(TIP_MAX[locale], `最多 ${TIP_MAX[locale]} 个字符`), isSynced: z.boolean() }))
      .min(locale === SOURCE_LOCALE ? 1 : 0, '至少保留一条')
      .max(TIPS_MAX, `最多 ${TIPS_MAX} 条`)
      .superRefine((tips, ctx) => {
        const first = new Map<string, number>()
        tips.forEach((tip, i) => {
          const text = tip.text.trim()
          if (text && first.has(text)) ctx.addIssue({ code: 'custom', path: [i, 'text'], message: `与第 ${first.get(text)! + 1} 条重复` })
          else first.set(text, i)
        })
      }),
  })

/** The survival guide's lines: the Chinese ones, each synced to the other languages or not, and those another language has of its own. `onStale`: loads them again. */
export function WeatAdminTips({ kept, onStale, translating }: { kept: Kept<EditedTips>; onStale: () => void; translating: Translating }) {
  const { keep, trouble } = useKeeping('tips', kept.version)
  /** All there are as they are kept now: each list is kept with the others as they were. */
  const [all, setAll] = useState(kept.value ?? PAGE_TIPS)
  const keepAll = async (now: EditedTips) => {
    if (!(await keep(now))) return false
    setAll(now)
    void translating.ask()
    return true
  }
  const common = { trouble, onStale }
  return (
    <div className="flex flex-col gap-4">
      <WeatAdminTranslation {...translating} />
      <Tabs defaultValue={SOURCE_LOCALE as Locale}>
        <TabsList aria-label="语言" className="max-w-full justify-start overflow-x-auto overflow-y-hidden [scrollbar-width:none]">
          {ALL_LOCALES.map((locale) => (
            <TabsTrigger key={locale} value={locale} className="px-3">
              {LOCALES[locale]}
            </TabsTrigger>
          ))}
        </TabsList>
        {/* (Each stays as it is while the other is seen.) */}
        {ALL_LOCALES.map((locale) => (
          <TabsContent key={locale} value={locale} keepMounted>
            {locale === SOURCE_LOCALE ? (
              <Tips {...common} locale={locale} kept={all.source} keep={(source) => keepAll({ ...all, source })} />
            ) : (
              <>
                <Tips {...common} locale={locale} kept={(all.own[locale] ?? []).map((text) => ({ text, isSynced: false }))} keep={(tips) => keepAll({ ...all, own: { ...all.own, [locale]: tips.map((tip) => tip.text) } })} />
                <Synced locale={locale} source={all.source} translating={translating} />
              </>
            )}
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}

/** The lines another language has from the Chinese, which are changed there alone. */
function Synced({ locale, source, translating: { now } }: { locale: OtherLocale; source: readonly SourceTip[]; translating: Translating }) {
  if (!now) return null
  const troubles = new Map(now.waiting.map((w) => [w.text, w.trouble]))
  return (
    <ItemGroup aria-label="同步自中文" className="mt-2 gap-2">
      {source
        .filter((tip) => tip.isSynced)
        .map(({ text }) => (
          <Item key={text} variant="muted" size="xs" role="listitem">
            <ItemContent>
              <ItemTitle lang={locale} className="line-clamp-none">
                {now.said[text]?.[locale] ?? <Badge variant={troubles.get(text) ? 'destructive' : 'secondary'}>{troubles.get(text) ? '翻译失败' : '待翻译'}</Badge>}
              </ItemTitle>
              <ItemDescription className="line-clamp-none">同步自中文：{text}</ItemDescription>
            </ItemContent>
          </Item>
        ))}
    </ItemGroup>
  )
}

/** Those written in one language, all in one form: edited in place, added at the top, taken out, and kept together. */
function Tips({ locale, kept, keep, trouble, onStale }: { locale: Locale; kept: readonly SourceTip[]; keep: (tips: SourceTip[]) => Promise<boolean>; trouble: Trouble; onStale: () => void }) {
  const list = useRef<HTMLDivElement>(null)
  const canSync = locale === SOURCE_LOCALE
  const form = useForm({
    defaultValues: { tips: [...kept] },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schemaOf(locale) },
    onSubmitInvalid: () => requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()),
    onSubmit: async ({ value, formApi }) => {
      const tips = value.tips.map((tip) => ({ ...tip, text: tip.text.trim() }))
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
            <SectionHead name={canSync ? '提示文案' : '仅此语言'} count={field.state.value.length} trouble={trouble} onStale={onStale} error={!field.state.value.length && <FieldError errors={field.state.meta.errors} />}>
              <Button
                type="button"
                variant="outline"
                disabled={field.state.value.length >= TIPS_MAX}
                onClick={() => {
                  flushSync(() => void field.insertValue(0, { text: '', isSynced: canSync }))
                  list.current?.querySelector('input')?.focus()
                }}
              >
                <Plus data-icon="inline-start" />
                添加
              </Button>
              <form.Subscribe selector={(s) => [s.isSubmitting, s.isDefaultValue] as const}>
                {([isBusy, isKept]) => (
                  <Button type="submit" disabled={isBusy || isKept}>
                    {isKept ? '已保存' : '保存'}
                  </Button>
                )}
              </form.Subscribe>
            </SectionHead>
            <FieldGroup ref={list} className="gap-2 empty:hidden">
              {canSync && !!field.state.value.length && (
                <p aria-hidden="true" className="text-right text-sm text-muted-foreground">
                  同步至其他语言
                </p>
              )}
              {field.state.value.map((_, i) => (
                <div key={i} className="flex items-start gap-3">
                  <form.Field name={`tips[${i}].text`}>
                    {(tip) => {
                      const isInvalid = tip.state.meta.isTouched && !tip.state.meta.isValid
                      return (
                        <Field data-invalid={isInvalid} className="gap-1">
                          <InputGroup>
                            <InputGroupInput
                              name={tip.name}
                              lang={locale}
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
                  {canSync && (
                    <form.Field name={`tips[${i}].isSynced`}>
                      {(synced) => (
                        <div className="flex h-8 shrink-0 items-center">
                          <Switch aria-label={`第 ${i + 1} 条同步至其他语言`} checked={synced.state.value ?? false} onCheckedChange={(isOn) => synced.handleChange(isOn)} />
                        </div>
                      )}
                    </form.Field>
                  )}
                </div>
              ))}
            </FieldGroup>
          </FieldSet>
        )}
      </form.Field>
    </form>
  )
}
