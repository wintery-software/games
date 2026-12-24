import { useCallback, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import { Plus, X } from 'lucide-react'
import * as z from 'zod'

import { askToSignIn, useAccount } from '@/components/account'
import { go } from '@/components/nav'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput, InputGroupText } from '@/components/ui/input-group'
import { Switch } from '@/components/ui/switch'
import { DEV_PANEL_ENABLED } from '@/shared/devTools'
import { LUCK_SET_MOST, type LuckSet } from '@/weat/luck'
import { TIP_MAX, TIPS, TIPS_MAX } from '@/weat/tips'

// Weat's own admin page (/weat/admin/), on a test server only, for its admins (worker/admin.ts): what the game tells and
// holds is edited here, while the dev panel in the game (WeatDev.tsx) has only what is set in passing. So far the
// luck there is (worker/weatLuck.ts) and the survival guide's lines (worker/weatTips.ts); more to edit is another section.

/** The list as the server has it; `tips` null while it was never edited. */
type Kept = { tips: string[] | null; version: number; canEdit: boolean }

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
function Tips({ kept, onStale }: { kept: Kept; onStale: () => void }) {
  const list = useRef<HTMLDivElement>(null)
  const version = useRef(kept.version)
  const [trouble, setTrouble] = useState<'stale' | 'failed' | null>(null)
  const form = useForm({
    defaultValues: { tips: [...(kept.tips ?? TIPS)] },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: SCHEMA },
    onSubmitInvalid: () => requestAnimationFrame(() => list.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus()),
    onSubmit: async ({ value, formApi }) => {
      setTrouble(null)
      const tips = value.tips.map((tip) => tip.trim())
      const res = await fetch('/api/weat/tips', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tips, version: version.current }) }).catch(() => null)
      if (!res?.ok) return setTrouble(res?.status === 409 ? 'stale' : 'failed')
      version.current = ((await res.json()) as { version: number }).version
      formApi.reset({ tips })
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
                      {isKept && version.current > 0 ? '已保存' : '保存'}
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

type LuckNow = { set: LuckSet; now: number }
const LUCK_MOST = LUCK_SET_MOST * 100
const LUCK_SCHEMA = z.object({
  isAuto: z.boolean(),
  percent: z.string().trim().regex(/^[+-]?\d+$/, '请输入整数').refine((v) => Math.abs(Number(v)) <= LUCK_MOST, `范围为 −${LUCK_MOST} 至 ${LUCK_MOST}`),
})
const luckValues = ({ set, now }: LuckNow) => ({ isAuto: set === null, percent: `${Math.round(now * 100)}` })
const askLuck = async (init?: RequestInit) => {
  const res = await fetch('/api/weat/luck', { cache: 'no-store', ...init }).catch(() => null)
  return res?.ok ? ((await res.json()) as LuckNow) : null
}

/** The luck there is at every workbench (weat/luck.ts): by itself, or as it is set here. */
function Luck() {
  const [luck, setLuck] = useState<LuckNow | 'failed' | null>(null)
  const load = useCallback(async () => setLuck((await askLuck()) ?? 'failed'), [])
  useEffect(() => void load(), [load])
  if (!luck) return null
  if (luck === 'failed')
    return (
      <div className="flex items-center gap-3">
        <FieldError>运气加载失败</FieldError>
        <Button variant="outline" onClick={() => void load()}>
          重试
        </Button>
      </div>
    )
  return <LuckForm luck={luck} />
}

function LuckForm({ luck }: { luck: LuckNow }) {
  const [hasFailed, setHasFailed] = useState(false)
  const form = useForm({
    defaultValues: luckValues(luck),
    validationLogic: revalidateLogic(),
    validators: { onDynamic: LUCK_SCHEMA },
    onSubmit: async ({ value, formApi }) => {
      setHasFailed(false)
      const set: LuckSet = value.isAuto ? null : Number(value.percent) / 100
      const now = await askLuck({ method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ set }) })
      if (!now) return setHasFailed(true)
      formApi.reset(luckValues(now))
    },
  })
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        void form.handleSubmit()
      }}
    >
      <FieldSet className="gap-4">
        <FieldLegend className="sr-only">运气</FieldLegend>
        <div className="flex items-center gap-2">
          <h2 aria-hidden="true" className="mr-auto font-medium">
            运气
          </h2>
          <form.Subscribe selector={(s) => [s.isSubmitting, s.isDefaultValue] as const}>
            {([isBusy, isKept]) => (
              <Button type="submit" disabled={isBusy || isKept}>
                保存
              </Button>
            )}
          </form.Subscribe>
        </div>
        <FieldGroup className="gap-4">
          <form.Field name="isAuto">
            {(field) => (
              <Field orientation="horizontal">
                <FieldLabel htmlFor="luck-auto">自动变化</FieldLabel>
                <Switch id="luck-auto" checked={field.state.value} onCheckedChange={field.handleChange} />
              </Field>
            )}
          </form.Field>
          <form.Subscribe selector={(s) => s.values.isAuto}>
            {(isAuto) => (
              <form.Field name="percent">
                {(field) => {
                  const isInvalid = field.state.meta.isTouched && !field.state.meta.isValid
                  return (
                    <Field data-invalid={isInvalid} data-disabled={isAuto}>
                      <FieldLabel htmlFor="luck-percent">强化成功率加成</FieldLabel>
                      <InputGroup>
                        <InputGroupInput id="luck-percent" name={field.name} inputMode="text" autoComplete="off" disabled={isAuto} aria-invalid={isInvalid} value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} />
                        <InputGroupAddon align="inline-end">
                          <InputGroupText>%</InputGroupText>
                        </InputGroupAddon>
                      </InputGroup>
                      {isInvalid && <FieldError errors={field.state.meta.errors} />}
                    </Field>
                  )
                }}
              </form.Field>
            )}
          </form.Subscribe>
          {hasFailed && <FieldError>保存失败</FieldError>}
        </FieldGroup>
      </FieldSet>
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
        {user && kept && kept !== 'failed' && (kept.canEdit ? <><Luck /><Tips key={loads} kept={kept} onStale={() => void load()} /></> : <p className="text-muted-foreground">此账号不是管理员</p>)}
      </div>
    </div>
  )
}
