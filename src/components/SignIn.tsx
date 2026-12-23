import { useEffect, useState } from 'react'
import { revalidateLogic, useForm } from '@tanstack/react-form'
import * as z from 'zod'

import { GlassButton, GlassDialog, GlassDialogContent, GlassDialogTitle } from '@/components/kit'
import { askToSignIn, createPasskey, createWithGoogle, signInAsDev, signInWithGoogle, signInWithPasskey, type Failure } from '@/components/account'
import { NAME_SCHEMA, USERNAME_SCHEMA } from '@/components/accountForm'
import { ACCENT } from '@/components/accent'
import TextEntry from '@/components/TextEntry'
import { Field, FieldError, FieldGroup } from '@/components/ui/field'
import { t } from '@/i18n'
import { NAME_MAX, USERNAME_MAX } from '@/shared/account'

// Signing in, asked for as a game opens (every game is played as an account: its chips, its name at
// a table); the menus are open to anyone. With a passkey this device has for the site, or with
// Google; or a new account, with a passkey made for it (or, back from Google with none yet, with Google). `back` is where Google comes back to. A game
// played signed out too (the Flash games) may skip it (`onSkip`).

/** What the server may find wrong with a username or a name: which of the two, and what is said under it. */
const WRONG = {
  username: { field: 'username', message: 'usernameBanned' },
  taken: { field: 'username', message: 'usernameTaken' },
  name: { field: 'name', message: 'nameBanned' },
} as const
const SAY = { unknown: 'unknownPasskey', failed: 'failed' } as const

/** The main choices, a new account (with a passkey, or with Google), or (a local server) by username alone. */
type Mode = 'main' | 'make' | 'google' | 'dev'

const NEW_ACCOUNT = z.object({ username: USERNAME_SCHEMA, name: NAME_SCHEMA })
const FORMS = {
  make: { schema: NEW_ACCOUNT, submit: 'shared.account.createPasskey', back: 'shared.account.hasAccount', send: createPasskey },
  google: { schema: NEW_ACCOUNT, submit: 'shared.account.create', back: 'shared.account.hasAccount', send: createWithGoogle },
  dev: { schema: z.object({ username: USERNAME_SCHEMA, name: z.string() }), submit: 'shared.account.signIn', back: 'shared.do.back', send: signInAsDev },
} as const

/** The username, and for a new account the name: checked as they are sent, then at every change until they will do. */
function AccountForm({ mode, busy, run, onBack, onCancel }: { mode: keyof typeof FORMS; busy: boolean; run: (f: () => Promise<Failure | 'ok'>) => Promise<Failure | 'ok'>; onBack: () => void; onCancel: () => void }) {
  const { schema, submit, back, send } = FORMS[mode]
  const form = useForm({
    defaultValues: { username: '', name: '' },
    validationLogic: revalidateLogic(),
    validators: { onDynamic: schema },
    onSubmit: async ({ value, formApi }) => {
      const r = await run(() => send(value.username, value.name))
      if (r === 'username' || r === 'taken' || r === 'name') formApi.setErrorMap({ onDynamic: { fields: { [WRONG[r].field]: { message: t(`shared.account.${WRONG[r].message}`) } } } })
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
            {(field) => <TextEntry field={field} label={t('shared.account.username')} warning={mode === 'dev' ? undefined : t('shared.account.isForGood')} maxLength={USERNAME_MAX} autoComplete="username" autoFocus={mode === 'dev'} />}
          </form.Field>
          {mode !== 'dev' && <form.Field name="name">{(field) => <TextEntry field={field} label={t('shared.account.name')} maxLength={NAME_MAX} autoComplete="nickname" />}</form.Field>}
        </div>
        <Field className="landscape-phone:grid landscape-phone:auto-cols-fr landscape-phone:grid-flow-col">
          <GlassButton size="lg" material="tinted" type="submit" className={ACCENT} disabled={busy}>
            {t(submit)}
          </GlassButton>
          <GlassButton size="lg" material="clear" type="button" onClick={onBack} disabled={busy}>
            {t(back)}
          </GlassButton>
          <GlassButton size="lg" material="clear" type="button" onClick={onCancel} disabled={busy}>
            {t('shared.do.cancel')}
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
    if (!isNew) return setSaid(t('shared.account.googleFailed'))
    setMode('google')
    // (Asked for on a menu too, where no game in front asks.)
    askToSignIn(location.pathname + location.search, () => {})
  }, [])

  const run = async (f: () => Promise<Failure | 'ok'>) => {
    setBusy(true)
    setSaid(null)
    const r = await f()
    setBusy(false)
    if (r === 'unknown' || r === 'failed') setSaid(t(`shared.account.${SAY[r]}`))
    return r
  }

  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && !busy && onCancel()}>
      <GlassDialogContent className={`w-[min(92vw,380px)] !gap-6 !p-6 landscape-phone:!gap-4 landscape-phone:!p-4 ${mode === 'make' || mode === 'google' ? 'landscape-phone:w-[min(92vw,600px)]' : ''}`}>
        <GlassDialogTitle>{mode === 'main' ? t('shared.account.signIn') : mode === 'dev' ? 'dev' : t('shared.account.create')}</GlassDialogTitle>
        <FieldError>{said}</FieldError>
        {mode !== 'main' ? (
          <AccountForm key={mode} mode={mode} busy={busy} run={run} onBack={() => turnTo('main')} onCancel={onCancel} />
        ) : (
          <Field>
            <GlassButton size="lg" material="tinted" className={ACCENT} onClick={() => void run(signInWithPasskey)} disabled={busy}>
              {t('shared.account.withPasskey')}
            </GlassButton>
            {/* Only where the server has Google set up (its keys are the Worker's secrets: /api/me says). */}
            {google && (
              <GlassButton size="lg" material="clear" onClick={() => signInWithGoogle(back)} disabled={busy}>
                {t('shared.account.withGoogle')}
              </GlassButton>
            )}
            <GlassButton size="lg" material="clear" onClick={() => turnTo('make')} disabled={busy}>
              {t('shared.account.create')}
            </GlassButton>
            {onSkip && (
              <GlassButton size="lg" material="clear" onClick={onSkip} disabled={busy}>
                {t('shared.account.skip')}
              </GlassButton>
            )}
            {/* A local server's own way in. */}
            {dev && (
              <GlassButton size="lg" material="clear" onClick={() => turnTo('dev')} disabled={busy}>
                dev
              </GlassButton>
            )}
            <GlassButton size="lg" material="clear" onClick={onCancel} disabled={busy}>
              {t('shared.do.cancel')}
            </GlassButton>
          </Field>
        )}
      </GlassDialogContent>
    </GlassDialog>
  )
}
