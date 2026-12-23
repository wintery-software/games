import { useEffect, useState } from 'react'

import { ACCENT } from '@/components/accent'
import { rename } from '@/components/account'
import { GlassButton, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle, GlassInput } from '@/components/kit'

const BAD = '用户名需以字母开头，3 至 16 位，仅含字母、数字和下划线'
const TAKEN = '此用户名已被使用'
const SOON = '用户名每 30 天只能修改一次'

/** A new username for the account (worker/auth.ts says what will do). */
export default function Rename({ open, username, onClose }: { open: boolean; username: string; onClose: () => void }) {
  const [value, setValue] = useState(username)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setValue(username)
    setFailed(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const save = async () => {
    setBusy(true)
    const r = await rename(value)
    setBusy(false)
    if (r === 'ok') onClose()
    else setFailed(r === 'taken' ? TAKEN : r === 'soon' ? SOON : BAD)
  }
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <GlassDialogContent className="w-[min(92vw,380px)]">
        <GlassDialogTitle>修改用户名</GlassDialogTitle>
        {failed && <GlassDialogDescription className="text-red-600 dark:text-red-400">{failed}</GlassDialogDescription>}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <GlassInput size="lg" className="w-full" placeholder="用户名" maxLength={16} autoComplete="username" value={value} onValueChange={(v) => setValue(String(v ?? ''))} clearLabel="清除" />
        </form>
        <GlassDialogFooter>
          <GlassDialogClose disabled={busy}>取消</GlassDialogClose>
          <GlassButton
            size="md"
            material="tinted"
            className={ACCENT}
            disabled={busy || !value.trim() || value.trim() === username}
            onClick={() => void save()}
          >
            保存
          </GlassButton>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
