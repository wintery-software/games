import { useEffect, useState } from 'react'

import { ACCENT } from '@/components/accent'
import { rename } from '@/components/account'
import { GlassButton, GlassDialog, GlassDialogClose, GlassDialogContent, GlassDialogDescription, GlassDialogFooter, GlassDialogTitle, GlassInput } from '@/components/kit'

const FORM = {
  name: { title: '修改昵称', placeholder: '昵称', maxLength: 12, autoComplete: 'nickname', bad: '昵称需为 1 至 12 个字' },
  username: { title: '修改用户名', placeholder: '用户名', maxLength: 16, autoComplete: 'username', bad: '用户名需以字母开头，3 至 16 位，仅含字母、数字和下划线' },
}
const TAKEN = '此用户名已被使用'
const ONCE = '用户名只能修改一次'

/** A new name or username for the account (worker/auth.ts says what will do). */
export default function Rename({ field = 'name', open, name, onOpen, onClose }: { field?: 'name' | 'username'; open: boolean; name: string; onOpen: () => void; onClose: () => void }) {
  const form = FORM[field]
  const [value, setValue] = useState(name)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<string | null>(null)
  useEffect(() => {
    if (!open) return
    setValue(name)
    setFailed(null)
    onOpen()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])
  const save = async () => {
    setBusy(true)
    const r = await rename(field, value)
    setBusy(false)
    if (r === 'ok') onClose()
    else setFailed(r === 'taken' ? TAKEN : r === 'fixed' ? ONCE : form.bad)
  }
  return (
    <GlassDialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <GlassDialogContent className="w-[min(92vw,380px)]">
        <GlassDialogTitle>{form.title}</GlassDialogTitle>
        {failed && <GlassDialogDescription className="text-red-600 dark:text-red-400">{failed}</GlassDialogDescription>}
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
        >
          <GlassInput size="lg" className="w-full" placeholder={form.placeholder} maxLength={form.maxLength} autoComplete={form.autoComplete} value={value} onValueChange={(v) => setValue(String(v ?? ''))} clearLabel="清除" />
          {field === 'username' && <p className="px-4 text-[15px] text-amber-700 dark:text-amber-400">{ONCE}</p>}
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
