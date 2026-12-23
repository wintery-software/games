import { useEffect, useId, useState } from 'react'

import { GlassButton, GlassDialog, GlassDialogContent, GlassDialogTitle, GlassInput } from '@/components/kit'
import { askToSignIn, createPasskey, createWithGoogle, signInAsDev, signInWithGoogle, signInWithPasskey, type Failure } from '@/components/account'
import { ACCENT } from '@/components/accent'

// Signing in, asked for as a game opens (every game is played as an account: its chips, its name at
// a table); the menus are open to anyone. With a passkey this device has for the site, or with
// Google; or a new account, with a passkey made for it (or, back from Google with none yet, with Google). `back` is where Google comes back to. A game
// played signed out too (the Flash games) may skip it (`onSkip`).

const SAY: Record<Exclude<Failure, null>, string> = {
  unknown: '此通行密钥未注册',
  failed: '登录失败',
  name: '昵称需为 1 至 12 个字',
  username: '用户名需以字母开头，3 至 16 位，仅含字母、数字和下划线',
  taken: '此用户名已被使用',
}

/** One thing asked for: its name, its field, and a warning under it. All its text keeps to the dialog's size and left edge. */
function Entry({ name, warning, value, onChange, ...rest }: { name: string; warning?: string; value: string; onChange: (value: string) => void; maxLength: number; autoComplete: string; autoFocus?: boolean }) {
  const id = useId()
  return (
    <div className="flex min-w-0 flex-col gap-2 leading-5 landscape-phone:flex-1">
      <label htmlFor={id} className="font-medium">
        {name}
      </label>
      <GlassInput id={id} size="lg" className="w-full" clearable={false} aria-describedby={warning && `${id}-warning`} value={value} onValueChange={(v) => onChange(String(v ?? ''))} {...rest} />
      {warning && (
        <p id={`${id}-warning`} className="text-amber-700 dark:text-amber-400">
          {warning}
        </p>
      )}
    </div>
  )
}

/** The buttons, all of one size, one under another. */
const BUTTONS = 'flex flex-col gap-3'

export default function SignIn({ open, google, dev, back, onSkip, onCancel }: { open: boolean; google: boolean; dev: boolean; back: string; onSkip?: () => void; onCancel: () => void }) {
  // The main choices, a new account (with a passkey, or with Google), or (a local server) by username alone.
  const [mode, setMode] = useState<'main' | 'make' | 'google' | 'dev'>('main')
  const [username, setUsername] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<string | null>(null)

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

  const turnTo = (m: typeof mode) => {
    setMode(m)
    setSaid(null)
  }
  const run = async (f: () => Promise<Failure | 'ok'>) => {
    setBusy(true)
    setSaid(null)
    const r = await f()
    setBusy(false)
    if (r && r !== 'ok') setSaid(SAY[r])
  }

  const isMaking = mode === 'make' || mode === 'google'
  const cancel = (
    <GlassButton size="lg" material="clear" type="button" className="w-full shrink" onClick={onCancel} disabled={busy}>
      取消
    </GlassButton>
  )
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && !busy && onCancel()}>
      <GlassDialogContent className={`w-[min(92vw,380px)] gap-4 !p-6 ${isMaking ? 'landscape-phone:w-[min(92vw,600px)]' : ''}`}>
        <GlassDialogTitle>{isMaking ? '创建账号' : mode === 'dev' ? 'dev' : '登录'}</GlassDialogTitle>
        {said && (
          <p role="alert" className="leading-5 text-red-600 dark:text-red-400">
            {said}
          </p>
        )}
        {mode === 'main' ? (
          <div className={BUTTONS}>
            <GlassButton size="lg" material="tinted" className={`w-full ${ACCENT}`} onClick={() => void run(signInWithPasskey)} disabled={busy}>
              使用通行密钥登录
            </GlassButton>
            {/* Only where the server has Google set up (its keys are the Worker's secrets: /api/me says). */}
            {google && (
              <GlassButton size="lg" material="clear" className="w-full" onClick={() => signInWithGoogle(back)} disabled={busy}>
                使用 Google 登录
              </GlassButton>
            )}
            <GlassButton size="lg" material="clear" className="w-full" onClick={() => turnTo('make')} disabled={busy}>
              创建账号
            </GlassButton>
            {onSkip && (
              <GlassButton size="lg" material="clear" className="w-full" onClick={onSkip} disabled={busy}>
                跳过登录
              </GlassButton>
            )}
            {/* A local server's own way in. */}
            {dev && (
              <GlassButton size="lg" material="clear" className="w-full" onClick={() => turnTo('dev')} disabled={busy}>
                dev
              </GlassButton>
            )}
            {cancel}
          </div>
        ) : (
          <form
            className="flex flex-col gap-4"
            onSubmit={(e) => {
              e.preventDefault()
              // (A local server: by username alone; worker/auth.ts.)
              void run(() => (mode === 'dev' ? signInAsDev(username) : (mode === 'google' ? createWithGoogle : createPasskey)(username, name)))
            }}
          >
            <div className="flex flex-col gap-4 landscape-phone:flex-row">
              <Entry name="用户名" warning={isMaking ? '用户名注册后不能修改' : undefined} maxLength={16} autoComplete="username" autoFocus={mode === 'dev'} value={username} onChange={setUsername} />
              {isMaking && <Entry name="昵称" maxLength={12} autoComplete="nickname" value={name} onChange={setName} />}
            </div>
            <div className={`${BUTTONS} landscape-phone:flex-row`}>
              <GlassButton size="lg" material="tinted" type="submit" className={`w-full shrink ${ACCENT}`} disabled={busy || !username.trim() || (isMaking && !name.trim())}>
                {mode === 'make' ? '创建通行密钥' : mode === 'google' ? '创建账号' : '登录'}
              </GlassButton>
              <GlassButton size="lg" material="clear" type="button" className="w-full shrink" onClick={() => turnTo('main')} disabled={busy}>
                {isMaking ? '已有账号' : '返回'}
              </GlassButton>
              {cancel}
            </div>
          </form>
        )}
      </GlassDialogContent>
    </GlassDialog>
  )
}
