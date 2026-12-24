import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react'

import { sendAdmin } from '@/components/AuditReason'
import { askToSignIn, signOut } from '@/components/account'
import { Button } from '@/components/ui/button'
import { FieldError } from '@/components/ui/field'

// What the sections of Weat's admin page (WeatAdmin.tsx) share: each edits one value the server keeps whole
// (worker/weatEdits.ts), in one form, kept all at once.

type What = 'tips' | 'guns' | 'functions' | 'checks' | 'cars'
/** What came between an edit and its being kept. */
export type Trouble = 'stale' | 'failed' | null
/** The value as the server has it; null while it was never edited. */
export type Kept<T> = { value: T | null; version: number }

/** What is there in place of a section that did not come, and of one this account may not edit. */
export const NotLoaded = ({ onAgain }: { onAgain: () => void }) => (
  <div className="flex flex-col items-start gap-3 py-3">
    <p className="text-muted-foreground">加载失败</p>
    <Button variant="outline" onClick={onAgain}>
      重试
    </Button>
  </div>
)
export const NotAdmin = () => (
  <div className="flex flex-col items-start gap-3 py-3">
    <p className="text-muted-foreground">此账号不是管理员</p>
    <Button variant="outline" onClick={() => void signOut().then(() => askToSignIn('/weat/admin/', () => {}))}>
      更换账号
    </Button>
  </div>
)

/** A section, once what it edits has come. `children`: made anew each time that is loaded (`onStale`: again). */
export function Section<T>({ what, children }: { what: What; children: (kept: Kept<T>, onStale: () => void) => ReactNode }) {
  const [kept, setKept] = useState<(Kept<T> & { canEdit: boolean }) | 'failed' | null>(null)
  // (Loaded again, the form is made anew.)
  const [loads, setLoads] = useState(0)
  const load = useCallback(async () => {
    const res = await fetch(`/api/weat/${what}`, { cache: 'no-store' }).catch(() => null)
    const got = res?.ok ? ((await res.json()) as Record<What, T | null> & { version: number; canEdit: boolean }) : null
    setKept(got ? { value: got[what], version: got.version, canEdit: got.canEdit } : 'failed')
    setLoads((n) => n + 1)
  }, [what])
  useEffect(() => void load(), [load])
  if (!kept) return null
  if (kept === 'failed') return <NotLoaded onAgain={() => void load()} />
  if (!kept.canEdit) return <NotAdmin />
  return <div key={loads}>{children(kept, () => void load())}</div>
}

/** Keeps an edit made from the version there was; `trouble`: what came between. */
export function useKeeping(what: What, from: number) {
  const version = useRef(from)
  const [trouble, setTrouble] = useState<Trouble>(null)
  /** Whether it is kept. */
  const keep = async (value: unknown) => {
    setTrouble(null)
    const res = await sendAdmin(`/api/weat/${what}`, { [what]: value, version: version.current }, { method: 'PUT' })
    if (res === undefined) return false
    if (!res?.ok) return setTrouble(res?.status === 409 ? 'stale' : 'failed'), false
    version.current = ((await res.json()) as { version: number }).version
    return true
  }
  return { keep, trouble, isEverKept: () => version.current > 0 }
}

/** Closing the page asks first while something is not kept yet: in a form, or as it says (`isLeft`). */
export function useAskBeforeLeaving(form: { state: { isDefaultValue: boolean } } | { isLeft: boolean }) {
  const isLeft = 'isLeft' in form ? form.isLeft : null
  const own = 'state' in form ? form : null
  useEffect(() => {
    const ask = (e: BeforeUnloadEvent) => {
      if (isLeft ?? !own!.state.isDefaultValue) e.preventDefault()
    }
    addEventListener('beforeunload', ask)
    return () => removeEventListener('beforeunload', ask)
  }, [own, isLeft])
}

export const TroubleNote = ({ trouble, onStale }: { trouble: Trouble; onStale: () => void }) =>
  trouble === 'failed' ? (
    <FieldError>保存失败</FieldError>
  ) : trouble === 'stale' ? (
    <FieldError className="flex items-center gap-2">
      内容已在其他页面修改
      <Button type="button" variant="outline" size="sm" onClick={onStale}>
        重新加载
      </Button>
    </FieldError>
  ) : null

/** The row over a section, which stays as the rest is scrolled: its name, how many there are, and its buttons; and what went wrong. */
export function SectionHead({ name, count, trouble, onStale, error, children }: { name: string; count: number; trouble: Trouble; onStale: () => void; error?: ReactNode; children: ReactNode }) {
  return (
    <div className="sticky top-0 z-10 -mx-1 flex flex-col gap-2 bg-background px-1 py-3">
      <div className="flex items-center gap-2">
        <h2 className="mr-auto font-medium">
          {name} <span className="font-mono font-normal text-muted-foreground">{count}</span>
        </h2>
        {children}
      </div>
      {error}
      <TroubleNote {...{ trouble, onStale }} />
    </div>
  )
}
