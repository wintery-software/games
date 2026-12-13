import { useEffect, useState } from 'react'

import { FingerPrintIcon, GoogleIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { GlassButton } from '@/components/liquid-glass'
import { GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle } from '@/components/liquid-glass/glass-dialog'
import { GlassInput } from '@/components/liquid-glass/glass-input'
import { createPasskey, signInAsDev, signInWithGoogle, signInWithPasskey, type Failure } from '@/components/account'

// Signing in, asked for as a game opens (every game is played as an account: its chips, its name at
// a table); the menus are open to anyone. With a passkey this device has for the site, or with
// Google; or a new account, with a passkey made for it. `back` is where Google comes back to. On a
// local server set up for it (`dev`), also by a name alone: the same name, the same account.

const SAY: Record<Exclude<Failure, null>, string> = {
  unknown: '此通行密钥未注册',
  failed: '登录失败',
  name: '昵称需为 1 至 12 个字',
}

/** The accent, as the site's action buttons. */
const ACCENT = 'bg-sky-700 text-white dark:bg-sky-400 dark:text-sky-950'

export default function SignIn({ open, google, dev = false, back, onCancel }: { open: boolean; google: boolean; dev?: boolean; back: string; onCancel: () => void }) {
  /** What the dialog shows: the ways to sign in, a new account, or a developer's name (`dev`). */
  const [page, setPage] = useState<'sign-in' | 'new' | 'dev'>('sign-in')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [said, setSaid] = useState<string | null>(null)

  // Back from Google without an account.
  useEffect(() => {
    const q = new URLSearchParams(location.search)
    if (!q.has('signin')) return
    setSaid('Google 登录失败')
    q.delete('signin')
    history.replaceState(history.state, '', `${location.pathname}${q.size ? `?${q}` : ''}`)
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
        <GlassDialogTitle>{page === 'dev' ? '开发者登录' : page === 'new' ? '创建账号' : '登录'}</GlassDialogTitle>
        {said && <GlassDialogDescription className="text-red-600 dark:text-red-400">{said}</GlassDialogDescription>}
        {page === 'dev' ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              void run(() => signInAsDev(name))
            }}
          >
            <GlassInput size="lg" className="w-full" placeholder="昵称" maxLength={12} autoComplete="nickname" value={name} onValueChange={(v) => setName(String(v ?? ''))} clearLabel="清除" />
            <GlassButton size="lg" material="tinted" type="submit" className={`w-full ${ACCENT}`} disabled={busy || !name.trim()}>
              登录
            </GlassButton>
            <GlassButton size="lg" material="clear" type="button" className="w-full" onClick={() => setPage('sign-in')} disabled={busy}>
              返回
            </GlassButton>
          </form>
        ) : page === 'new' ? (
          <form
            className="flex flex-col gap-3"
            onSubmit={(e) => {
              e.preventDefault()
              void run(() => createPasskey(name))
            }}
          >
            <GlassInput size="lg" className="w-full" placeholder="昵称" maxLength={12} autoComplete="nickname" value={name} onValueChange={(v) => setName(String(v ?? ''))} clearLabel="清除" />
            <GlassButton size="lg" material="tinted" type="submit" className={`w-full ${ACCENT}`} icon={<HugeiconsIcon icon={FingerPrintIcon} />} disabled={busy || !name.trim()}>
              创建通行密钥
            </GlassButton>
            <GlassButton size="lg" material="clear" type="button" className="w-full" onClick={() => setPage('sign-in')} disabled={busy}>
              已有账号
            </GlassButton>
          </form>
        ) : (
          <div className="flex flex-col gap-3">
            <GlassButton size="lg" material="tinted" className={`w-full ${ACCENT}`} icon={<HugeiconsIcon icon={FingerPrintIcon} />} onClick={() => void run(signInWithPasskey)} disabled={busy}>
              使用通行密钥登录
            </GlassButton>
            {/* Only where the server has Google set up (its keys are the Worker's secrets: /api/me says). */}
            {google && (
              <GlassButton size="lg" material="clear" className="w-full" icon={<HugeiconsIcon icon={GoogleIcon} />} onClick={() => signInWithGoogle(back)} disabled={busy}>
                使用 Google 登录
              </GlassButton>
            )}
            <GlassButton size="lg" material="clear" className="w-full" onClick={() => setPage('new')} disabled={busy}>
              创建账号
            </GlassButton>
            {/* A local server's, set up for it (/api/me says). */}
            {dev && (
              <GlassButton size="lg" material="clear" className="w-full" onClick={() => setPage('dev')} disabled={busy}>
                dev
              </GlassButton>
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
