import { useEffect, useState } from 'react'

import { GlassButton, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle, GlassInput } from '@/components/kit'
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

/** The accent, as the site's action buttons. */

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

  const run = async (f: () => Promise<Failure | 'ok'>) => {
    setBusy(true)
    setSaid(null)
    const r = await f()
    setBusy(false)
    if (r && r !== 'ok') setSaid(SAY[r])
  }

  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && !busy && onCancel()}>
      <GlassDialogContent className="w-[min(92vw,380px)]">
        <GlassDialogTitle>{mode === 'make' || mode === 'google' ? '创建账号' : mode === 'dev' ? 'dev' : '登录'}</GlassDialogTitle>
        {said && <GlassDialogDescription className="text-red-600 dark:text-red-400">{said}</GlassDialogDescription>}
        {mode === 'make' || mode === 'google' ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              void run(() => (mode === 'google' ? createWithGoogle : createPasskey)(username, name))
            }}
          >
            <GlassInput size="lg" className="w-full" placeholder="用户名" maxLength={16} autoComplete="username" value={username} onValueChange={(v) => setUsername(String(v ?? ''))} clearLabel="清除" />
            <p className="px-4 text-[15px] text-amber-700 dark:text-amber-400">用户名注册后不能修改</p>
            <GlassInput size="lg" className="w-full" placeholder="昵称" maxLength={12} autoComplete="nickname" value={name} onValueChange={(v) => setName(String(v ?? ''))} clearLabel="清除" />
            <GlassButton size="lg" material="tinted" type="submit" className={`w-full ${ACCENT}`} disabled={busy || !username.trim() || !name.trim()}>
              {mode === 'google' ? '创建账号' : '创建通行密钥'}
            </GlassButton>
            <GlassButton size="lg" material="clear" type="button" className="w-full" onClick={() => setMode('main')} disabled={busy}>
              已有账号
            </GlassButton>
          </form>
        ) : mode === 'dev' ? (
          // A local server: by username alone (worker/auth.ts).
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              void run(() => signInAsDev(username))
            }}
          >
            <GlassInput size="lg" className="w-full" placeholder="用户名" maxLength={16} autoComplete="username" autoFocus value={username} onValueChange={(v) => setUsername(String(v ?? ''))} clearLabel="清除" />
            <GlassButton size="lg" material="tinted" type="submit" className={`w-full ${ACCENT}`} disabled={busy || !username.trim()}>
              登录
            </GlassButton>
            <GlassButton size="lg" material="clear" type="button" className="w-full" onClick={() => setMode('main')} disabled={busy}>
              返回
            </GlassButton>
          </form>
        ) : (
          <div className="flex flex-col gap-3">
            <GlassButton size="lg" material="tinted" className={`w-full ${ACCENT}`} onClick={() => void run(signInWithPasskey)} disabled={busy}>
              使用通行密钥登录
            </GlassButton>
            {/* Only where the server has Google set up (its keys are the Worker's secrets: /api/me says). */}
            {google && (
              <GlassButton size="lg" material="clear" className="w-full" onClick={() => signInWithGoogle(back)} disabled={busy}>
                使用 Google 登录
              </GlassButton>
            )}
            <GlassButton size="lg" material="clear" className="w-full" onClick={() => setMode('make')} disabled={busy}>
              创建账号
            </GlassButton>
            {onSkip && (
              <GlassButton size="lg" material="clear" className="w-full" onClick={onSkip} disabled={busy}>
                跳过登录
              </GlassButton>
            )}
            {/* A local server's own way in, set apart from the player's (a line as the kit's menus draw one). */}
            {dev && (
              <>
                <div role="separator" className="my-1 h-px shrink-0 bg-current/15" />
                <GlassButton size="lg" material="clear" className="w-full" onClick={() => setMode('dev')} disabled={busy}>
                  dev
                </GlassButton>
              </>
            )}
          </div>
        )}
        {/* As wide as the buttons above it (the footer reaches past the pane's padding). */}
        <GlassDialogFooter className="!mx-0">
          <GlassDialogClose disabled={busy}>取消</GlassDialogClose>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
