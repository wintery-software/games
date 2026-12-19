import { useEffect, useState } from 'react'

import { ACCENT } from '@/components/accent'
import { rename } from '@/components/account'
import { GlassButton, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle, GlassInput } from '@/components/kit'

/** A new name for the account, as the sign-in asks for one (1 to 12 characters; the server says). */
export default function Rename({ open, name, onOpen, onClose }: { open: boolean; name: string; onOpen: () => void; onClose: () => void }) {
  const [value, setValue] = useState(name)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (!open) return
    setValue(name)
    setFailed(false)
    onOpen()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const save = async () => {
    setBusy(true)
    const ok = await rename(value).catch(() => false)
    setBusy(false)
    if (ok) onClose()
    else setFailed(true)
  }
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <GlassDialogContent className="w-[min(92vw,380px)]">
        <GlassDialogTitle>修改昵称</GlassDialogTitle>
        {failed && <GlassDialogDescription className="text-red-600 dark:text-red-400">昵称需为 1 至 12 个字</GlassDialogDescription>}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <GlassInput size="lg" className="w-full" placeholder="昵称" maxLength={12} autoComplete="nickname" value={value} onValueChange={(v) => setValue(String(v ?? ''))} clearLabel="清除" />
        </form>
        <GlassDialogFooter>
          <GlassDialogClose disabled={busy}>取消</GlassDialogClose>
          <GlassButton
            size="md"
            material="tinted"
            className={ACCENT}
            disabled={busy || !value.trim() || value.trim() === name}
            onClick={() => void save()}
          >
            保存
          </GlassButton>
        </GlassDialogFooter>
      </GlassDialogContent>
    </GlassDialog>
  )
}
