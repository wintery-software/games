import { useState, useSyncExternalStore } from 'react'
import { useForm } from '@tanstack/react-form'
import * as z from 'zod'

import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { AUDIT_REASON_MOST, REASON_HEADER } from '@/shared/audit'

// Whatever an admin changes is asked of the server by `sendAdmin`, which has them say why first: the server changes nothing
// without a reason (worker/audit.ts). The admin screens have `ReasonAsked` on them, once.

export const REASON = z.string().trim().min(1, '请填写原因').max(AUDIT_REASON_MOST, `不超过 ${AUDIT_REASON_MOST} 个字符`)

type Send = (reason: string) => Promise<Response | null>
type Asked = { send: Send; done: (res: Response | null | undefined) => void }
let asked: Asked | null = null
let heard = () => {}
const ask = (to: Asked | null) => ((asked = to), heard())
const subscribe = (l: () => void) => ((heard = l), () => void (heard = () => {}))

/** The answer: null, none came; undefined, it was not sent after all. `reason`: why, if it has been said already. */
export function sendAdmin(path: string, body?: unknown, { method = 'POST', reason }: { method?: 'POST' | 'PUT' | 'DELETE'; reason?: string } = {}): Promise<Response | null | undefined> {
  const send: Send = (why) =>
    fetch(path, { method, headers: { [REASON_HEADER]: encodeURIComponent(why.trim().slice(0, AUDIT_REASON_MOST)), ...(body !== undefined && { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) }).catch(() => null)
  return reason ? send(reason) : new Promise((done) => ask({ send, done }))
}

/** For a popover whose form asks: it is not put away by the dialog over it, and what was written in it is there still if nothing comes of it. */
export const unlessAsked = (set: (isOpen: boolean) => void) => (isOpen: boolean) => void (asked || set(isOpen))

export function ReasonAsked() {
  const now = useSyncExternalStore(subscribe, () => asked, () => null)
  return now && <ReasonForm {...now} />
}
/** It stays until the change is made, or is no longer to be: what is said is not lost with it. */
function ReasonForm({ send, done }: Asked) {
  const end = (res: Response | null | undefined) => (ask(null), done(res))
  const [hasFailed, setHasFailed] = useState(false)
  const form = useForm({
    defaultValues: { reason: '' },
    validators: { onSubmit: z.object({ reason: REASON }) },
    onSubmit: async ({ value }) => {
      setHasFailed(false)
      const res = await send(value.reason)
      // (Refused, it is told where it was asked for.)
      if (res) end(res)
      else setHasFailed(true)
    },
  })
  return (
    <Dialog open onOpenChange={(isOpen) => !isOpen && end(undefined)}>
      <DialogContent className="shadcn gap-4" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>修改原因</DialogTitle>
        </DialogHeader>
        <form
          noValidate
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            // (A form it was asked from is not sent again with this one.)
            e.stopPropagation()
            void form.handleSubmit()
          }}
        >
          <form.Field name="reason">
            {(field) => <ReasonField value={field.state.value} errors={field.state.meta.errors} onValue={field.handleChange} />}
          </form.Field>
          {hasFailed && <FieldError>保存失败，请重试</FieldError>}
          <form.Subscribe selector={(s) => s.isSubmitting}>
            {(isBusy) => (
              <DialogFooter>
                <Button type="button" variant="outline" disabled={isBusy} onClick={() => end(undefined)}>
                  取消
                </Button>
                <Button type="submit" disabled={isBusy}>
                  确定
                </Button>
              </DialogFooter>
            )}
          </form.Subscribe>
        </form>
      </DialogContent>
    </Dialog>
  )
}
export const ReasonField = ({ value, errors, onValue }: { value: string; errors: readonly ({ message?: string } | undefined)[]; onValue: (to: string) => void }) => (
  <Field data-invalid={errors.length > 0} className="gap-1.5">
    <FieldLabel htmlFor="audit-reason">原因</FieldLabel>
    <Input id="audit-reason" autoComplete="off" aria-invalid={errors.length > 0} value={value} onChange={(e) => onValue(e.target.value)} />
    {errors.length > 0 && <FieldError errors={[...errors]} />}
  </Field>
)
