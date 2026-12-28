import { useEffect, useState } from 'react'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import * as z from 'zod'

import { GlassButton, GlassDialog, GlassDialogContent, GlassDialogTitle } from '@/components/kit'
import { askToSignIn, createPasskey, createWithGoogle, signInAsDev, signInWithGoogle, signInWithPasskey, type Failure } from '@/components/account'
import { NAME_SCHEMA, USERNAME_SCHEMA } from '@/components/accountForm'
import { ACCENT } from '@/components/accent'
import TextEntry from '@/components/TextEntry'
import { Field, FieldError, FieldGroup } from '@/components/ui/field'
import { NAME_MAX, USERNAME_MAX } from '@/shared/account'

// Signing in, asked for as a game opens (every game is played as an account: its chips, its name at
// a table); the menus are open to anyone. With a passkey this device has for the site, or with
// Google; or a new account, with a passkey made for it (or, back from Google with none yet, with Google). `back` is where Google comes back to. A game
// played signed out too (the Flash games) may skip it (`onSkip`).

/** What the server may find wrong with a username or a name: which of the two, and what is said under it. */
const WRONG = {
  username: { field: 'username', message: '此用户名不可用' },
  taken: { field: 'username', message: '此用户名已被使用' },
  name: { field: 'name', message: '此昵称不可用' },
} as const
const SAY = { unknown: '此通行密钥未注册', failed: '登录失败', limit: '此网络创建的账号过多，请于明日重试' }

/** The main choices, a new account (with a passkey, or with Google), or (a local server) by username alone. */
type Mode = 'main' | 'make' | 'google' | 'dev'

const NEW_ACCOUNT = z.object({ username: USERNAME_SCHEMA, name: NAME_SCHEMA })
const FORMS = {
  make: { schema: NEW_ACCOUNT, submit: '创建通行密钥', back: '已有账号', send: createPasskey },
  google: { schema: NEW_ACCOUNT, submit: '创建账号', back: '已有账号', send: createWithGoogle },
  dev: { schema: z.object({ username: USERNAME_SCHEMA, name: z.string() }), submit: '登录', back: '返回', send: signInAsDev },
}

/** The username, and for a new account the name: checked as they are sent, then at every change until they will do. */
function AccountForm({ mode, busy, run, onBack, onCancel }: { mode: keyof typeof FORMS; busy: boolean; run: (f: () => Promise<Failure | 'ok'>) => Promise<Failure | 'ok'>; onBack: () => void; onCancel: () => void }) {
  const { schema, submit, back, send } = FORMS[mode]
  const form = useForm({
    defaultValues: { username: '', name: '' },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: async ({ value, formApi }) => {
      const r = await run(() => send(value.username, value.name))
      if (r === 'username' || r === 'taken' || r === 'name') formApi.setErrorMap({ onDynamic: { fields: { [WRONG[r].field]: { message: WRONG[r].message } } } })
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
      <FieldGroup className="landscape-phone:gap-4">
        <div className="flex flex-col gap-6 landscape-phone:flex-row landscape-phone:gap-4">
          <form.Field name="username">
            {(field) => <TextEntry field={field} label="用户名" warning={mode === 'dev' ? undefined : '用户名注册后不能修改'} maxLength={USERNAME_MAX} autoComplete="username" autoFocus={mode === 'dev'} />}
          </form.Field>
          {mode !== 'dev' && <form.Field name="name">{(field) => <TextEntry field={field} label="昵称" maxLength={NAME_MAX} autoComplete="nickname" />}</form.Field>}
        </div>
        <Field className="landscape-phone:grid landscape-phone:auto-cols-fr landscape-phone:grid-flow-col">
          <GlassButton size="lg" material="tinted" type="submit" className={ACCENT} disabled={busy}>
            {submit}
          </GlassButton>
          <GlassButton size="lg" material="clear" type="button" onClick={onBack} disabled={busy}>
            {back}
          </GlassButton>
          <GlassButton size="lg" material="clear" type="button" onClick={onCancel} disabled={busy}>
            取消
          </GlassButton>
        </Field>
      </FieldGroup>
    </form>
  )
}

export default function SignIn({ open, google, dev, back, onSkip, onCancel }: { open: boolean; google: boolean; dev: boolean; back: string; onSkip?: () => void; onCancel: () => void }) {
  const [mode, setMode] = useState<Mode>('main')
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<string | null>(null)
  const turnTo = (m: Mode) => {
    setMode(m)
    setSaid(null)
  }

  // Back from Google without an account.
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    if (!q.has('signin')) return
    const isNew = q.get('signin') === 'new'
    q.delete('signin')
    history.replaceState(history.state, '', `${location.pathname}${q.size ? `?${q}` : ''}`)
    if (!isNew) return setSaid('Google 登录失败')
    setMode('google')
    // (Asked for on a menu too, where no game in front asks.)
    askToSignIn(location.pathname + location.search, () => {})
  }, [])

  const run = async (f: () => Promise<Failure | 'ok'>) => {
    setBusy(true)
    setSaid(null)
    const r = await f()
    setBusy(false)
    if (r === 'unknown' || r === 'failed' || r === 'limit') setSaid(SAY[r])
    return r
  }

  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && !busy && onCancel()}>
      <GlassDialogContent className={`w-[min(92vw,380px)] !gap-6 !p-6 landscape-phone:!gap-4 landscape-phone:!p-4 ${mode === 'make' || mode === 'google' ? 'landscape-phone:w-[min(92vw,600px)]' : ''}`}>
        <GlassDialogTitle>{mode === 'main' ? '登录' : mode === 'dev' ? 'dev' : '创建账号'}</GlassDialogTitle>
        <FieldError>{said}</FieldError>
        {mode !== 'main' ? (
          <AccountForm key={mode} mode={mode} busy={busy} run={run} onBack={() => turnTo('main')} onCancel={onCancel} />
        ) : (
          <Field>
            <GlassButton size="lg" material="tinted" className={ACCENT} onClick={() => void run(signInWithPasskey)} disabled={busy}>
              使用通行密钥登录
            </GlassButton>
            {/* Only where the server has Google set up (its keys are the Worker's secrets: /api/me says). */}
            {google && (
              <GlassButton size="lg" material="clear" onClick={() => signInWithGoogle(back)} disabled={busy}>
                使用 Google 登录
              </GlassButton>
            )}
            <GlassButton size="lg" material="clear" onClick={() => turnTo('make')} disabled={busy}>
              创建账号
            </GlassButton>
            {onSkip && (
              <GlassButton size="lg" material="clear" onClick={onSkip} disabled={busy}>
                跳过登录
              </GlassButton>
            )}
            {/* A local server's own way in. */}
            {dev && (
              <GlassButton size="lg" material="clear" onClick={() => turnTo('dev')} disabled={busy}>
                dev
              </GlassButton>
            )}
            <GlassButton size="lg" material="clear" onClick={onCancel} disabled={busy}>
              取消
            </GlassButton>
          </Field>
        )}
      </GlassDialogContent>
    </GlassDialog>
  )
}
