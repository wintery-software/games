import { useCallback, useEffect, useState } from 'react'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import * as z from 'zod'

import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel, FieldLegend, FieldSet } from '@/components/ui/field'
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from '@/components/ui/input-group'
import { Switch } from '@/components/ui/switch'
import { NotAdmin, NotLoaded, useAskBeforeLeaving } from '@/components/WeatAdminSection'
import { LUCK_SET_MOST, type LuckSet } from '@/weat/luck'

// Weat's luck on its admin page (WeatAdmin.tsx): the world itself keeps it (worker/weatLuck.ts).

type LuckNow = { set: LuckSet; now: number }
type Kept = LuckNow & { canEdit: boolean }
const LUCK_MOST = LUCK_SET_MOST * 100
const LUCK_SCHEMA = z.object({
  isAuto: z.boolean(),
  percent: z.string().trim().regex(/^[+-]?\d+$/, '请输入整数').refine((v) => Math.abs(Number(v)) <= LUCK_MOST, `范围为 −${LUCK_MOST} 至 ${LUCK_MOST}`),
})
const luckValues = ({ set, now }: LuckNow) => ({ isAuto: set === null, percent: `${Math.round(now * 100)}` })
const askLuck = async <T extends LuckNow>(init?: RequestInit) => {
  const res = await fetch('/api/weat/luck', { cache: 'no-store', ...init }).catch(() => null)
  return res?.ok ? ((await res.json()) as T) : null
}

/** The luck there is at every workbench (weat/luck.ts): by itself, or as it is set here. */
export function WeatAdminLuck() {
  const [luck, setLuck] = useState<Kept | 'failed' | null>(null)
  const load = useCallback(async () => setLuck((await askLuck<Kept>()) ?? 'failed'), [])
  useEffect(() => void load(), [load])
  if (!luck) return null
  if (luck === 'failed') return <NotLoaded onAgain={() => void load()} />
  return luck.canEdit ? <LuckForm luck={luck} /> : <NotAdmin />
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
  useAskBeforeLeaving(form)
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
        <div className="flex items-center gap-2 pt-3">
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
