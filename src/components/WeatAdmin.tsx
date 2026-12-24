import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import { Plus, X } from 'lucide-react'
import * as z from 'zod'

import { askToSignIn, useAccount } from '@/components/account'
import { go } from '@/components/nav'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLegend, FieldSet } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from '@/components/ui/input-group'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { type Locale, LOCALES } from '@/i18n/locales'
import { DEV_PANEL_ENABLED } from '@/shared/devTools'
import { type EditedTips, TIP_MAX, TIPS, TIPS_MAX } from '@/weat/tips'

// Weat's own admin page (/weat/admin/), on a test server only, for its admins (worker/admin.ts): what the game tells and
// holds is edited here, while the dev panel in the game (WeatDev.tsx) has only what is set in passing. So far the
// survival guide's lines (worker/weatTips.ts); more to edit is another section under it.

/** The lists as the server has them; `tips` null while none was ever edited. */
type Kept = { tips: EditedTips | null; version: number; canEdit: boolean }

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

/** The survival guide's lines in one language, all in one form: edited in place, added at the top, taken out, and kept together. `onKept`: the lists as they are then; `onStale`: loads them again. */
function Tips({ locale, kept, onKept, onStale }: { locale: Locale; kept: Kept; onKept: (kept: Kept) => void; onStale: () => void }) {
  const list = useRef<HTMLDivElement>(null)
  const [trouble, setTrouble] = useState<'stale' | 'failed' | null>(null)
  const form = useForm({
    defaultValues: { tips: [...(kept.tips?.[locale] ?? TIPS[locale])] },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schemaOf(TIP_MAX[locale]) },
    onSubmitInvalid: () => requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()),
    onSubmit: async ({ value, formApi }) => {
      setTrouble(null)
      const tips = value.tips.map((tip) => tip.trim())
      const all = { ...kept.tips, [locale]: tips }
      const res = await fetch('/api/weat/tips', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tips: all, version: kept.version }) }).catch(() => null)
      if (!res?.ok) return setTrouble(res?.status === 409 ? 'stale' : 'failed')
      formApi.reset({ tips })
      onKept({ ...kept, tips: all, version: ((await res.json()) as { version: number }).version })
    },
  })
  // Closing the page asks first while something is not kept yet.
  useEffect(() => {
    const ask = (e: BeforeUnloadEvent) => {
      if (!form.state.isDefaultValue) e.preventDefault()
    }
    addEventListener('beforeunload', ask)
    return () => removeEventListener('beforeunload', ask)
  }, [form])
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
            <div className="sticky top-0 z-10 -mx-1 flex flex-col gap-2 bg-background px-1 py-3">
              <div className="flex items-center gap-2">
                <h2 aria-hidden="true" className="mr-auto font-medium">
                  提示文案 <span className="font-mono font-normal text-muted-foreground">{field.state.value.length}</span>
                </h2>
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
                      {isKept && kept.tips?.[locale] ? '已保存' : '保存'}
                    </Button>
                  )}
                </form.Subscribe>
              </div>
              {!field.state.value.length && <FieldError errors={field.state.meta.errors} />}
              {trouble === 'failed' && <FieldError>保存失败</FieldError>}
              {trouble === 'stale' && (
                <FieldError className="flex items-center gap-2">
                  文案已在其他页面修改
                  <Button type="button" variant="outline" size="sm" className="text-foreground" onClick={onStale}>
                    重新加载
                  </Button>
                </FieldError>
              )}
            </div>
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

export default function WeatAdmin() {
  const { user } = useAccount()
  const [kept, setKept] = useState<Kept | 'failed' | null>(null)
  // (Loaded again, the form is made anew.)
  const [loads, setLoads] = useState(0)
  const load = useCallback(async () => {
    const res = await fetch('/api/weat/tips', { cache: 'no-store' }).catch(() => null)
    setKept(res?.ok ? ((await res.json()) as Kept) : 'failed')
    setLoads((n) => n + 1)
  }, [])
  const id = user?.id
  useEffect(() => {
    if (id) void load()
  }, [id, load])
  useEffect(() => {
    if (!DEV_PANEL_ENABLED) go('/')
  }, [])
  if (!DEV_PANEL_ENABLED) return null

  return (
    <div className="shadcn dark absolute inset-x-0 top-(--bar) bottom-0 overflow-y-auto overscroll-contain bg-background text-foreground">
      <div className="mx-auto flex max-w-3xl flex-col gap-4 px-[max(3vw,16px)] pt-3 pb-[max(24px,env(safe-area-inset-bottom))] landscape-phone:pl-[max(3vw,16px,env(safe-area-inset-left))]">
        {user === null && (
          <div className="flex flex-col items-start gap-3">
            <p className="text-muted-foreground">请先登录</p>
            <Button onClick={() => askToSignIn('/weat/admin/', () => {})}>登录</Button>
          </div>
        )}
        {user && kept === 'failed' && (
          <div className="flex flex-col items-start gap-3">
            <p className="text-muted-foreground">加载失败</p>
            <Button variant="outline" onClick={() => void load()}>
              重试
            </Button>
          </div>
        )}
        {user && kept && kept !== 'failed' && (kept.canEdit ? (
          <Tabs key={loads} defaultValue={LOCALE_IDS[0]}>
            <TabsList aria-label="语言">
              {LOCALE_IDS.map((locale) => (
                <TabsTrigger key={locale} value={locale}>
                  {LOCALES[locale]}
                </TabsTrigger>
              ))}
            </TabsList>
            {/* (Each stays as it is while the other is seen.) */}
            {LOCALE_IDS.map((locale) => (
              <TabsContent key={locale} value={locale} keepMounted>
                <Tips locale={locale} kept={kept} onKept={setKept} onStale={() => void load()} />
              </TabsContent>
            ))}
          </Tabs>
        ) : (
          <p className="text-muted-foreground">此账号不是管理员</p>
        ))}
      </div>
    </div>
  )
}
